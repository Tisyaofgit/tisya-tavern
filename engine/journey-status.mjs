import {matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs';
import {clone,fail} from './common.mjs';
import {characterAge} from './character-age.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const text=(value,label)=>{check(typeof value==='string'&&value.trim().length>0,'JOURNEY_PROFILE',label+'须为非空文本');return value.trim();};
const id=value=>{const result=text(value,'稳定 ID');check(/^[a-zA-Z0-9_.:-]+$/u.test(result),'JOURNEY_PROFILE','状态栏 ID 只能使用安全字符');return result;};
const fieldTypes=new Set(['text','number','progress','boolean','media','chips']);
const layouts=new Set(['hero','cards','list','chips']);

export const DEFAULT_JOURNEY_PROFILE=Object.freeze({
 id:'journey.default',title:'旅程状态',compact:true,sections:[
  {id:'identity',title:'人物',layout:'hero',fields:[
   {id:'name',label:'名称',source:'user',field:'name',type:'text'},
   {id:'life_stage',label:'生命阶段',source:'user',field:'life_stage',type:'text'},
   {id:'age',label:'年龄',source:'user',field:'age',type:'number'}
  ]},
  {id:'interaction',title:'当前互动',layout:'cards',fields:[
   {id:'name',label:'互动对象',source:'interaction',field:'name',type:'text'},
   {id:'life_stage',label:'当前阶段',source:'interaction',field:'life_stage',type:'text'}
  ]}
 ]
});

export function normalizeJourneyStatusProfile(input=DEFAULT_JOURNEY_PROFILE){
 check(input&&typeof input==='object'&&!Array.isArray(input),'JOURNEY_PROFILE','状态栏方案须为对象');
 check(Object.keys(input).every(key=>['id','title','compact','sections'].includes(key)),'JOURNEY_PROFILE','状态栏方案包含未登记字段');
 const sections=input.sections??[];check(Array.isArray(sections)&&sections.length<=32,'JOURNEY_PROFILE','状态栏分组须为不超过 32 项的数组');
 const sectionIds=new Set(),fieldIds=new Set();
 for(const section of sections){
  check(section&&typeof section==='object'&&!Array.isArray(section),'JOURNEY_PROFILE','状态栏分组无效');
  check(Object.keys(section).every(key=>['id','title','layout','fields','visible_if'].includes(key)),'JOURNEY_PROFILE','分组包含未登记字段');
  const sid=id(section.id);check(!sectionIds.has(sid),'JOURNEY_PROFILE','状态栏分组 ID 重复');sectionIds.add(sid);
  check(layouts.has(section.layout??'cards'),'JOURNEY_PROFILE','状态栏布局未登记');
  check(Array.isArray(section.fields)&&section.fields.length<=64,'JOURNEY_PROFILE','分组字段须为不超过 64 项的数组');
  for(const field of section.fields){
   check(field&&typeof field==='object'&&!Array.isArray(field),'JOURNEY_PROFILE','状态栏字段无效');
   check(Object.keys(field).every(key=>['id','label','source','entity_ref','table','field','type','unit','min','max','visible_if','empty'].includes(key)),'JOURNEY_PROFILE','字段包含未登记属性');
   const fid=id(field.id),coordinate=sid+'#'+fid;check(!fieldIds.has(coordinate),'JOURNEY_PROFILE','状态栏字段 ID 重复');fieldIds.add(coordinate);
   check(['user','interaction','role','world','scene'].includes(field.source),'JOURNEY_PROFILE','字段来源未登记');
   check(field.source!=='role'||typeof field.entity_ref==='string'&&field.entity_ref,'JOURNEY_PROFILE','角色字段缺少稳定实体引用');
   check(fieldTypes.has(field.type??'text'),'JOURNEY_PROFILE','字段显示类型未登记');
   text(field.label,'字段标签');text(field.field,'表单字段');
   if(field.table!==undefined)text(field.table,'表单表名');
   if(field.unit!==undefined)text(field.unit,'字段单位');
   check(field.min===undefined||Number.isFinite(field.min),'JOURNEY_PROFILE','进度下限须为数值');
   check(field.max===undefined||Number.isFinite(field.max),'JOURNEY_PROFILE','进度上限须为数值');
   if(field.type==='progress')check(Number.isFinite(field.min)&&Number.isFinite(field.max)&&field.max>field.min,'JOURNEY_PROFILE','进度条需要有效的 min／max');
  }
 }
 return {id:id(input.id),title:text(input.title??'旅程状态','方案名称'),compact:input.compact!==false,sections:clone(sections)};
}

function originFor(state,entity){
 if(!entity)return null;
 const row=state?.tables?.T_SYS_ENTITIES?.[entity];if(!row)return null;
 const ref=state?.tables?.M_FIELD_REFERENCES?.[row.values?.origin_record_ref]?.values;
 if(ref?.target_table&&ref?.target_row_uuid){const origin=state.tables?.[ref.target_table]?.[ref.target_row_uuid];if(origin)return {table:ref.target_table,row:origin};}
 return {table:'T_SYS_ENTITIES',row};
}
function sourceRow(state,config,field){
 if(field.source==='user')return originFor(state,config.user_ref);
 if(field.source==='interaction')return originFor(state,config.interaction_target_ref);
 if(field.source==='role')return originFor(state,field.entity_ref);
 if(field.source==='world')return {table:'T_PREF_WORLDLINE',row:{values:{worldline_ref:config.worldline_ref,feature_gates:config.feature_gates,role_rules:config.role_rules}}};
 return null;
}
function readField(state,config,field,conditionStates={}){
 if(field.source==='role'){
  const rule=config.role_rules.find(row=>row.entity_ref===field.entity_ref);if(rule?.presence==='absent'||rule?.presence==='conditional'&&conditionStates[rule.condition_ref]!=='matched')return undefined;
 }
 if(field.source==='scene')return state?.scene?.[field.field];
 const found=sourceRow(state,config,field),row=found?.row;if(!row)return undefined;
 return allowedValue(state,found.table,row,field);
}
function allowedValue(state,table,row,field){
 const values=row.values??row,spec=state?.schema?.[table]?.fields?.find(item=>item.key===field.field);
 if(table==='T_CHAR_SECRETS'||spec?.lock_level||['D','E','Access D','Access E'].includes(values.lock_level))return undefined;
 const rules=Object.values(state?.tables?.M_ACCESS_RULES??{}).map(item=>item.values??item).filter(item=>item.owner_table===table&&item.owner_row_uuid===values.row_uuid&&(!item.owner_field||item.owner_field===field.field));
 if(rules.length&&(rules.some(item=>item.audience_kind==='public'&&(item.decision==='deny'||item.value_state!=='known'))||!rules.some(item=>item.audience_kind==='public'&&item.decision==='allow'&&item.value_state==='known')))return undefined;
 if(field.field==='age')return characterAge(state,values);
 if(field.table&&table!==field.table)return undefined;
 return values[field.field];
}
function visible(rule,conditionStates){
 if(!rule)return true;
 const ref=typeof rule==='string'?rule:rule.condition_ref;
 if(typeof ref==='string')return conditionStates?.[ref]==='matched';
 return false;
}
function displayValue(field,value){
 if(value===undefined||value===null||value===''||Array.isArray(value)&&!value.length)return null;
 if(field.type==='boolean')return value===true?'是':value===false?'否':null;
 if(field.type==='chips')return Array.isArray(value)?value.map(String):String(value).split(/[,，、]/u).map(x=>x.trim()).filter(Boolean);
 return value;
}

// Used only when this floor's public title omitted its world. Never infer one from a speaker.
export function journeyWorldName(bundle){
 const state=bundle?.state,scope=state?.runtime?.scope;
 const id=scope?.world_ref,table='T_STATIC_WORLDS',record=state?.tables?.[table]?.[id];
 if(!id||id==='GLOBAL'||!record||!matrixRecordVisible(state,table,id,{...scope,audience:'reader'}))return '';
 const field=state.schema[table].fields.find(f=>f.key==='name');
 if(!field||!matrixFieldVisible(field,record,{...scope,audience:'reader'},table,state,id))return '';
 if(record.states?.name&&!['known','derived'].includes(record.states.name))return '';
 if(['D','E','Access D','Access E'].includes(record.values?.default_disclosure))return '';
 const name=allowedValue(state,table,record,{field:'name'});
 return typeof name==='string'?name.trim():'';
}

export function projectJourneyStatus(state,config,profileInput=DEFAULT_JOURNEY_PROFILE,{conditionStates={}}={}){
 state=state?.state??state;
 const profile=normalizeJourneyStatusProfile(profileInput),sections=[];
 for(const section of profile.sections){
  if(!visible(section.visible_if,conditionStates))continue;
  const fields=[];
  for(const field of section.fields){
   if(!visible(field.visible_if,conditionStates))continue;
   const value=displayValue(field,readField(state,config,field,conditionStates));if(value===null)continue;
   fields.push({...clone(field),value});
  }
  if(fields.length)sections.push({...clone(section),fields});
 }
 return {format:'tisya.journey-status/1',profile:{id:profile.id,title:profile.title,compact:profile.compact},sections,empty:sections.length===0};
}

const escClass=value=>String(value).replace(/[^a-zA-Z0-9_.:-]/gu,'-');
export const JOURNEY_STATUS_CSS=`
.tisya-journey-status{--js-line:#c5b78a55;--js-accent:#e4c88a;display:grid;gap:12px;min-width:0;color:inherit}
.tisya-journey-status .js-section{position:relative;min-width:0;padding:14px;border:1px solid var(--js-line);border-radius:18px;background:linear-gradient(135deg,#fff8e10a,#001d211a);overflow:hidden}
.tisya-journey-status .js-section>h3{margin:0 0 10px;font:500 18px/1.4 var(--tisya-title-font,serif);color:var(--js-accent)}
.tisya-journey-status .js-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:8px}
.tisya-journey-status [data-layout=hero] .js-fields{grid-template-columns:minmax(0,1fr)}
.tisya-journey-status [data-layout=list] .js-fields{grid-template-columns:1fr}
.tisya-journey-status [data-layout=chips] .js-fields{display:flex;flex-wrap:wrap}
.tisya-journey-status .js-field{min-width:0;padding:8px 10px;border-radius:11px;background:#ffffff06;overflow-wrap:anywhere}
.tisya-journey-status .js-label{display:block;margin-bottom:3px;font:12px/1.5 system-ui,sans-serif;opacity:.7}
.tisya-journey-status .js-value{font:500 16px/1.6 var(--tisya-global-font,serif)}
.tisya-journey-status .js-unit{margin-left:4px;font-size:12px;opacity:.7}
.tisya-journey-status .js-chip{display:inline-block;margin:2px 4px 2px 0;padding:3px 8px;border:1px solid var(--js-line);border-radius:999px}
.tisya-journey-status progress{display:block;width:100%;height:8px;margin-top:6px;accent-color:var(--js-accent)}
.tisya-journey-status .js-empty{margin:0;padding:12px;opacity:.72}
@media(max-width:520px){.tisya-journey-status .js-section{padding:12px;border-radius:14px}.tisya-journey-status .js-fields{grid-template-columns:1fr 1fr}}
`;

export function mountJourneyStatus(document,root,{effectRuntime=null,avatar}={}){
 const style=document.createElement('style');style.textContent=JOURNEY_STATUS_CSS;const content=document.createElement('div');content.className='tisya-journey-status';root.append(style,content);let alive=true,signature='';
 function update(view){
  if(!alive)return;const next=JSON.stringify(view);if(next===signature)return;const previous=signature;signature=next;content.replaceChildren();
  if(view.empty){effectRuntime?.cancel?.(content);const empty=document.createElement('p');empty.className='js-empty';empty.textContent='当前世界尚未配置可显示的旅程字段。';content.append(empty);return;}
  for(const section of view.sections){
   const card=document.createElement('section');card.className='js-section';card.dataset.section=section.id;card.dataset.layout=section.layout;const title=document.createElement('h3');title.textContent=section.title;card.append(title);const grid=document.createElement('div');grid.className='js-fields';
   for(const field of section.fields){
    const node=document.createElement('div');node.className='js-field';node.dataset.field=section.id+'.'+field.id;const label=document.createElement('span');label.className='js-label';label.textContent=field.label;const value=document.createElement('span');value.className='js-value';
    if(field.type==='chips'&&Array.isArray(field.value)){for(const item of field.value){const chip=document.createElement('span');chip.className='js-chip';chip.textContent=item;value.append(chip);}}else value.textContent=String(field.value);
    node.append(label,value);if(field.unit){const unit=document.createElement('span');unit.className='js-unit';unit.textContent=field.unit;node.append(unit);}
    if(field.type==='progress'){const progress=document.createElement('progress');progress.max=field.max-field.min;progress.value=Math.max(0,Math.min(progress.max,Number(field.value)-field.min));node.append(progress);}
    grid.append(node);
   }
   if(view.profile?.id===DEFAULT_JOURNEY_PROFILE.id&&['identity','interaction'].includes(section.id)){
    const name=section.fields.find(f=>f.id==='name'&&f.field==='name');
    if(name?.value){
     const url=typeof name.value==='string'?avatar?.(name.value)?.url:null;
     const portrait=document.createElement(url?'img':'span');
     portrait.className='tisya-journey-portrait';portrait.setAttribute('aria-hidden','true');
     if(url){portrait.alt='';portrait.loading='lazy';portrait.onerror=()=>{portrait.onerror=null;portrait.removeAttribute('src');};portrait.src=url;}
     card.setAttribute('data-portrait','');card.append(portrait);
    }
   }
   card.append(grid);content.append(card);
  }
  if(previous&&effectRuntime)effectRuntime.play('journey-emphasis',{node:content,key:next});
 }
 return {update,dispose(){if(!alive)return;alive=false;effectRuntime?.cancel?.(content);style.remove();content.remove();}};
}
