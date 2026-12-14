import {replyFormOwner} from './reply-form-ownership.mjs';
import {renderBlocks} from './material-render.mjs';
import {Runtime} from './runtime.mjs';
import {clone,digest,fail,decode,stableId} from './common.mjs';
import {modelTableAllowed,modelWriteFieldAllowed,creationFieldAllowed,matrixRecordIndex,matrixRecordVisible} from './prompt-boundary.mjs';
import {prepareBackfill,fillBackfillFloor,confirmBackfillFloor} from './history-backfill.mjs';
import {sourceVersion} from './history-layers.mjs';
import {prepareMatrixSheets,acceptMatrixSheets} from '../tables/foundation/engine.js';
import {reviewBlocks} from './turn-review.mjs';
const check=(ok,message)=>{if(!ok)fail('REVIEW_WORKFLOW',message);};
export const requirementKey=r=>[r.channel,r.table,r.recordId??'*',r.key].join('|');
const automaticDetail=s=>s?.fields.some(f=>f.key==='owner_row_uuid')&&s.fields.some(f=>['owner_table','owner_form'].includes(f.key));
// Bound to one read only. Owner checks still run per row. A chat, branch,
// revision or policy change must never inherit another read's visibility.
export function reviewRows(state,stats){
 const scope={...state.runtime.scope,audience:'author'},tables=new Map();
 let meta;
 return id=>{
  if(!tables.has(id)){
   const records=Object.entries(state.tables[id]??{});
   if(records.length&&!meta){meta=matrixRecordIndex(state);if(stats)stats.indexBuilds++;}
   tables.set(id,records.filter(([rid])=>matrixRecordVisible(state,id,rid,scope,meta)));
  }
  return tables.get(id);
 };
}
export function reviewCatalog(state,rows=reviewRows(state)){
 return Object.entries(state.schema).map(([id,s])=>{
  const program=!modelTableAllowed(id,s);
  return {id,label:s.label??id,channel:replyFormOwner(state,id),automatic:automaticDetail(s),program,
   fields:s.fields.map(f=>({...clone(f),readonly:program||!creationFieldAllowed(f)||!modelWriteFieldAllowed(f,s)})),
   records:rows(id).map(([id,r])=>({id,name:r.values.name??r.values.title??r.values.label??'已有记录',values:clone(r.values),states:clone(r.states)}))};
 });
}
export function projectReviewSchema(state,settings={}){
 state.runtime.review_policy=clone(settings.policy??{});
 for(const {table,field}of settings.custom??[]){const s=state.schema[table];check(s,'自定义字段所属表已不存在');const old=s.fields.find(f=>f.key===field.key);if(old)check(old.type===field.type,'自定义字段类型与已有定义冲突');else s.fields.push(clone(field));}
 for(const [address,label]of Object.entries(settings.labels??{})){const [table,key]=address.split('|'),f=state.schema[table]?.fields.find(f=>f.key===key);if(f)f.label=label;}
 return state;
}
export function validateReviewSettings(state,input={}){
 const settings=clone(input);settings.policy??={};settings.custom??=[];settings.labels??={};const projected=clone(state);check(new Set(settings.custom.map(c=>c.table+'|'+c.field?.key)).size===settings.custom.length,'新字段登记重复');
 for(const item of settings.custom){const s=projected.schema[item.table],f=item.field;check(s&&modelTableAllowed(item.table,s)&&f&&typeof f.key==='string'&&/^[\p{L}_][\p{L}\p{N}_-]{0,63}$/u.test(f.key)&&!['__proto__','constructor','prototype'].includes(f.key),'请选择业务表及合法的新键名');check(['TEXT','LONG_TEXT','NUMBER','INTEGER','BOOLEAN','ENUM','TEXT_LIST'].includes(f.type),'新增字段类型无效');check(typeof f.label==='string'&&f.label.trim()&&!/[\n|【】]/.test(f.label),'字段需要合法显示名');check(modelWriteFieldAllowed(f,s),'不能新增程序专用字段');check(Object.keys(f).every(k=>['key','label','type','description','minimum','maximum','enum'].includes(k)),'字段定义包含程序属性');if(f.minimum!=null||f.maximum!=null)check((f.minimum==null||Number.isFinite(f.minimum))&&(f.maximum==null||Number.isFinite(f.maximum))&&(f.minimum==null||f.maximum==null||f.minimum<=f.maximum),'字段范围无效');if(f.type==='ENUM')check(Array.isArray(f.enum)&&f.enum.length&&f.enum.every(x=>typeof x==='string'&&x.trim())&&new Set(f.enum).size===f.enum.length,'请填写不重复的选项');const old=s.fields.find(x=>x.key===f.key);if(old)check(old.type===f.type&&digest(Object.fromEntries(Object.keys(f).map(k=>[k,k==='label'&&settings.labels[item.table+'|'+f.key]===old[k]?f.label:old[k]])))===digest(f),'已有字段定义不能由新注册覆盖');else{check(!s.fields.some(x=>x.label===f.label),'已有同名字段，请复用');s.fields.push(clone(f));}}
 for(const [address,label]of Object.entries(settings.labels)){const [table,key]=address.split('|'),s=projected.schema[table],f=s?.fields.find(f=>f.key===key);check(f&&modelTableAllowed(table,s)&&creationFieldAllowed(f)&&typeof label==='string'&&label.trim()&&!/[\n|【】]/.test(label),'显示名无效或字段不可编辑');check(!s.fields.some(x=>x.key!==key&&(settings.labels[table+'|'+x.key]??x.label)===label),'同一表内显示名不能重复');}
 const catalog=reviewCatalog(projected);
 const validatePolicy=policy=>{check(policy&&typeof policy==='object'&&!Array.isArray(policy),'核对方案需要表单选择');for(const [table,channels]of Object.entries(policy)){check(channels&&Object.keys(channels).every(k=>['cells','archive'].includes(k)),'必填渠道无效');for(const channel of ['cells','archive']){const keys=channels[channel]??[];check(Array.isArray(keys)&&new Set(keys).size===keys.length,'必填字段重复');for(const key of keys){const t=catalog.find(t=>t.id===table),f=t?.fields.find(f=>f.key===key);check(f&&!f.readonly&&!t.program,'程序字段不能列为模型必填');}}}};
 validatePolicy(settings.policy);
 if(settings.plans!==undefined){check(Array.isArray(settings.plans),'已保存方案格式无效');const names=new Set();for(const plan of settings.plans){check(plan&&typeof plan.name==='string'&&plan.name.trim()&&plan.name.length<=80&&!names.has(plan.name),'方案名称为空、过长或重复');names.add(plan.name);validatePolicy(plan.policy);}}

 return settings;
}
export function reviewRequirements(state,settings,after=state,responses={},visible=reviewRows(after)){
 const result=[];for(const [table,channels]of Object.entries(settings.policy??{}))for(const channel of ['cells','archive'])for(const key of channels[channel]??[]){const schema=state.schema[table],field=schema?.fields.find(f=>f.key===key);if(!field||automaticDetail(schema))continue;const rows=visible(table);for(const [recordId,row]of rows.length?rows:[['*',{values:{},states:{}}]]){const old=state.tables[table]?.[recordId],changed=recordId!=='*'&&digest([old?.values[key],old?.states[key]])!==digest([row.values[key],row.states[key]]),item={table,channel,key,recordId,tableName:schema.label,label:field.label,recordName:row.values.name??row.values.title??(recordId==='*'?'本表未涉及':'已有记录'),value:row.values[key],state:row.states[key]??'unset',changed};item.response=responses[requirementKey(item)]??'';item.done=changed||['沿用','仍未知','明确无','未涉及'].includes(item.response);if(item.response==='沿用')check(['known','derived'].includes(item.state),'未知字段不能勾选沿用已知值');if(item.response==='仍未知')check(!['known','derived'].includes(item.state),'已有已知值不能标成仍未知');if(item.response==='未涉及')check(recordId==='*'||!changed,'本轮已更新的字段不能标成未涉及');if(item.response==='明确无')check(item.state==='none'||item.value==null,'已有有效值不能标成明确无而不修改');result.push(item);}}
 return result;
}
export function requiredMaterial(state,settings){const rows=reviewRequirements(state,settings);if(!rows.length)return '';const items=[...new Set(rows.map(r=>r.tableName+'／'+r.recordName+'：'+r.label))];return '本轮核对字段：'+items.join('；')+'。有新信息填一次；未变化、仍未知或未涉及留待确认窗逐项核对。';}
export function historyMessages(messages,scope){return messages.map((m,i)=>({id:m.uid,role:m.role==='assistant_pending'?'assistant':m.role,text:m.text??'',floor:i+1,scope,revision:1,hidden:!!m.hidden})).filter(m=>['user','assistant'].includes(m.role));}
export function planReviewBackfill(state,messages,scope,settings,args={},receipts=[]){return prepareBackfill({messages:historyMessages(messages,scope),scope,catalog:reviewCatalog(state),world:{custom:[],labels:settings.labels??{}},policy:args.policy??settings.policy,from:args.from??1,to:args.to??messages.length,receipts});}
export function backfillForm(state,floor){const ids=[...new Set(floor.selection.map(x=>x.table))],forms=prepareMatrixSheets({state},{operationId:'backfill:'+floor.version,task:'main',mode:'revise',tableIds:ids,expandReferences:'children'});const selected=new Set(floor.selection.map(x=>x.table+'|'+x.key));return {...forms,form:[forms.vocabularyText,forms.instructions].filter(Boolean).join('\n\n')+'\n已有记录的标题直接使用：'+forms.references.filter(r=>ids.includes(r.tableId)).filter(r=>r.formCode).map(r=>'【'+r.formCode+'】 '+r.name).join('、')+'\n'+forms.formSections.map(section=>{const t=forms.catalog.templates.find(t=>t.id===section.tableId);return section.text.split('\n').filter((line,i)=>!i||t.fields.some(f=>(selected.has(t.id+'|'+f.key)||['name','title'].includes(f.key))&&line.startsWith(f.row+'：'))).join('\n');}).join('\n\n')};}
export function backfillValuesFromReply(state,batch,id,raw){const floor=batch.floors.find(f=>f.id===id);check(floor?.status==='pending','此楼层不再等待提炼');const blocks=reviewBlocks(raw),forms=backfillForm(state,floor),parsed=acceptMatrixSheets(forms,{state},{blocks:{cells:[blocks.cells,blocks.archive].filter(Boolean).join('\n'),body:blocks.body}});const changes=parsed.proposal.matrix.changes,values=[];for(const selection of floor.selection){const found=changes.filter(c=>c.tableId===selection.table&&Object.hasOwn(c.values,selection.key));if(!found.length){values.push({...selection,state:'not_involved',response:'本层未提供该字段',value:null});continue;}for(const change of found){const original=state.tables[change.tableId]?.[change.recordId];values.push({...selection,recordId:change.recordId,recordName:change.values.name??change.values.title??original?.values.name??original?.values.title??state.schema[change.tableId].label,state:change.states?.[selection.key]==='unknown'?'unknown':'known',value:change.values[selection.key],response:'已提炼，待核对',evidence:floor.body});}}return fillBackfillFloor(batch,id,values);}
function historyValueText(state,item,field){if(!['REF','REF_LIST','ROW_REF','CHILD_REF'].includes(field.type))return typeof item.value==='string'?item.value:JSON.stringify(item.value);const copy=clone(state),id=item.recordId??'history-view';copy.tables[item.table][id]??={values:{name:item.recordName},states:{name:'known'},metadata:{}};copy.tables[item.table][id].values[field.key]=item.value;copy.tables[item.table][id].states[field.key]='known';const rendered=renderBlocks(new Runtime(copy),{value:[{table_id:item.table,record_id:id,values:{[field.key]:item.value}}]},copy.runtime.scope).value?.[0]??'';const prefix=field.label+'=';return rendered.includes(prefix)?rendered.slice(rendered.indexOf(prefix)+prefix.length):'未明确对象';}
export function commitReviewBackfill(state,batch,id,messages,receipts=[]){const result=confirmBackfillFloor({batch,id,messages:historyMessages(messages,batch.scope),receipts,catalog:reviewCatalog(state),world:{custom:[],labels:{}},validateValue:(input,field)=>{const [value,status]=decode(input.value,field);check(status==='known','已知字段须填写实际值');return {value,state:status};}}),added=result.receipts.slice(receipts.length),changes=[],seen=new Map();for(const item of added){const identity=digest({scope:item.scope,source:item.source,table:item.table,key:item.fieldKey,record:item.recordId??'*'}),valueHash=digest([item.state,item.value]);check(!seen.has(identity)||seen.get(identity)===valueHash,'同一历史信息点在两个渠道填写不一致');seen.set(identity,valueHash);if(item.state!=='known')continue;const recordId=stableId('history-field:'+identity),field=state.schema[item.table].fields.find(f=>f.key===item.fieldKey),text=historyValueText(state,item,field);const old=state.tables.T_STATIC_FACTS?.[recordId],same=changes.find(c=>c.recordId===recordId);check(!old||old.values.proposition===text,'此历史信息点已有不同的已确认内容');if(!same)changes.push({tableId:'T_STATIC_FACTS',recordId,values:{name:'第'+item.floor+'层 · '+item.recordName+' · '+field.label,proposition:text},metadata:{history_field:{source:clone(item.source),sourceScope:batch.scope,table:item.table,field:item.fieldKey,recordId:item.recordId,channels:[...new Set([...(old?.metadata?.history_field?.channels??[]),item.channel])],evidence:item.evidence,coverageReviewed:item.coverageReviewed===true}}});else same.metadata.history_field.channels.push(item.channel);item.factRecordId=recordId;delete item.value;delete item.evidence;delete item.recordName;}
 return {...result,changes,receipts:result.receipts.map(r=>{const copy=clone(r);delete copy.value;delete copy.evidence;delete copy.recordName;return copy;})};}
export function activeBackfillReceipts(bundle,messages,scope){const rows=new Map(historyMessages(messages,scope).map(m=>[m.id,sourceVersion(m)]));return (bundle.turn_review?.backfillReceipts??[]).filter(r=>r.scope===scope&&rows.get(r.messageId)===r.version&&r.active!==false&&(!r.factRecordId||bundle.state.tables.T_STATIC_FACTS?.[r.factRecordId]));}
