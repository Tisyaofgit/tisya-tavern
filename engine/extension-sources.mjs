import {localChoices,nightScope,normalizeFlavors,columnCounts,columnSeed,normalizeColumns,storyMacros} from './extension-topics.mjs';
import {approvedEvidence} from './material-slots.mjs';
import {extensionWorld,initialWorldChanges} from './extension-world.mjs';
import {clone,fail,stableId} from './common.mjs';
import {EXTENSION_PREFERENCE_SCHEMA as schema,EXTENSION_PREFERENCE_TABLE as table,EXTENSION_VIEWS,normalizeExtensionPreferences,extensionPreferenceRecordId} from '../extension-preferences.mjs';

import {normalizeTheater,DEFAULT_THEATER} from './theater.mjs';
import {readWorldlineConfig,worldlineChanges,WORLDLINE_SCHEMA,EXTRA_PANELS,isExtraKey} from './worldline-config.mjs';
import {EXTENSION_BLOCK_SCHEMA} from '../extension-presentation.mjs';
export const views=['forum','danmaku','theater'];
export const viewLabels={forum:'论坛',danmaku:'弹幕',theater:'小剧场'};
export const sourceFields={identity:'观众身份',style:'来源画风',voice:'口吻',focus:'关注重点',layout:'排版画风'};
export const channels={scene:'公开场景',notice:'已发公告',replay:'已发布回放'};
export const levels=['L1','L2','L3'];
export const realms=Object.freeze(['高维','同世界']);
export const memberKinds=Object.freeze(['玩家','读者','观众','同世界人物']);
export const audienceField=view=>view==='theater'?'direction':'identity';
function audienceName(realm,members){
 if(!realms.includes(realm)||!Array.isArray(members)||!members.length||
    members.length>memberKinds.length||members.some(x=>!memberKinds.includes(x))||new Set(members).size!==members.length)
  fail('AUDIENCE_MEMBERS','请选择高维或同世界，并选择至少一种成员。成员不能重复。');
 return realm+' · '+members.join('、');
}
// Identity/direction remains the ordinary editable string consumed by the
// existing generation and theater services. A perspective never grants access.
export function sourceDetail(s){
 const text=s[audienceField(s.view)];
 if(!Object.hasOwn(s,'realm')&&!Object.hasOwn(s,'members'))return text;
 const prefix=audienceName(s.realm,s.members);
 if(typeof text!=='string')invalid();
 return text===prefix?'':text.startsWith(prefix+'｜')?text.slice(prefix.length+1):text;
}
export function setAudience(s,realm,members,detail=sourceDetail(s)){
 const key=audienceField(s.view);
 if(realm===''){
  delete s.realm;delete s.members;s[key]=detail;return;
 }
 const prefix=audienceName(realm,members);
 if(typeof detail!=='string')invalid();
 s.realm=realm;s.members=[...members];
 s[key]=prefix+(detail?'｜'+detail:'');
}
const seed={
 theater:[
  ['旧日小事','用一件微不足道的旧事写出两个人的默契。','interaction','past'],
  ['镜头之外','写一个离场的人此刻在忙什么，让场上的误会多出一层意思。','followed','offstage'],
  ['另一个视角','从另一位在场者的眼睛里，写刚才最容易看漏的一个动作。','interaction','current']
 ],
 forum:[
  ['路人广场','路过的观众','闲聊盖楼','口语，爱追问','反常小事和现场反应',['scene','notice']],
  ['匿名业内组','匿名同行','举证纠错','先讲具体操作，再争判断','设备与收音',['scene','replay']],
  ['本地茶楼','街坊、行脚商、说书人','茶楼闲谈','各有乡音，转述时交代听闻渠道','街面传闻与告示',['scene','notice']]
 ],
 danmaku:[
  ['直播间','直播观众','短句接梗','脱口而出','镜头边缘',['scene']],
  ['舞台考据组','追演出的老观众','逐帧考据','对照旧场次再判断','走位和声部变化',['scene','replay']],
  ['高维追更团','局外追更读者','追伏笔，接旧梗','半句玩笑半句猜','人物选择与前文照应',['scene']]
 ]
};
export const sourcePresets=view=>seed[view].map(x=>x[0]);
export const emptyPlan=()=>({enabled:false,sources:[],templates:[]});
export function createSource(view,index=-1){
 if(view==='theater'){
  const [name,direction,cast,timeline]=seed[view][index]??['自定义方向',DEFAULT_THEATER.direction,DEFAULT_THEATER.cast,DEFAULT_THEATER.timeline];
  return {id:crypto.randomUUID(),view,version:1,enabled:true,name,about:'',direction,cast,timeline,length:DEFAULT_THEATER.length};
 }
 const [name,identity,style,voice,focus,selected]=seed[view][index]??['自定义来源','','','','',['scene']];
 const output=view==='forum'
  ?{posts:3,replies:6,distribution:index===1?'total':'per_post',postMin:index===1?90:60,postMax:index===1?240:160,replyMin:index===1?10:5,replyMax:index===1?100:60,show:10,showReplies:30}
  :{count:index===1?4:12,min:index===1?6:2,max:index===1?28:18,show:24};
 return {id:crypto.randomUUID(),view,version:1,enabled:true,name,about:'',identity,style,voice,focus,layout:'跟随区块',
  mode:'public',levels:[],channels:[...selected],...output};
}
export function duplicateSource(source){
 const {origin,...s}=localChoices(clone(source));
 return {...s,id:crypto.randomUUID(),version:1,name:s.name.slice(0,35).replace(/[\ud800-\udbff]$/u,'')+' · 副本',
  ...(s.view==='theater'?{enabled:false}:{mode:'public',levels:[],channels:['scene']})};
}
export function selectTheater(plan,ref){
 if(!plan.sources.some(s=>s.id===ref))invalid();
 for(const s of plan.sources)s.enabled=s.id===ref;
}
export function theaterConfig(plan){
 const s=plan.sources.find(x=>x.enabled);
 if(!s)invalid();
 return normalizeTheater({enabled:plan.enabled,direction:s.direction,length:s.length,cast:s.cast,timeline:s.timeline,
  ...(s.count!=null?{count:s.count}:{}),...(s.columns?{columns:s.columns}:{}),
  ...(s.flavors?{flavors:s.flavors}:{}),
  ...(s.columns||s.flavors||s.direction.includes('{{来源}}')?{sourceName:s.name}:{})});
}
function theaterAtRead(plan,config,scope){
 if(plan.sources.length&&stableId(theaterConfig(plan))===stableId(config))return plan;
 // Preserve a setting edited on another surface. Do not replace a registered direction.
 const {enabled,sourceName,...settings}=config;
 const same=plan.sources.find(s=>(!sourceName||sourceName===s.name)&&Object.keys(settings).every(k=>stableId([settings[k]])===stableId([s[k]??null])));
 if(!same)plan.sources.unshift({...createSource('theater'),...settings,name:sourceName||'当前小剧场',id:stableId([scope,'theater',settings,plan.sources.length])});
 selectTheater(plan,same?.id??plan.sources[0].id);plan.enabled=enabled;return plan;
}
const invalid=()=>fail('AUDIENCE_INPUT','请检查来源名称、身份和设置。');
const rangeError=()=>fail('AUDIENCE_RANGE','条数须为非负整数，字数上限须大于零且不小于下限。');
const accessError=()=>fail('AUDIENCE_ACCESS','请选择公开渠道或指定秘密层级，并核对授权。');
const stale=()=>fail('AUDIENCE_CHANGED','聊天、人物、世界或存档已变化，请重新读取后再保存。');
const id=value=>{if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(value))invalid();return value};
const bool=value=>{if(typeof value!=='boolean')invalid();return value};
function integer(value,max=Number.MAX_SAFE_INTEGER){
 if(!Number.isSafeInteger(value)||value<0||value>max)rangeError();
 return value;
}
const label=(text,required=false,limit=2000)=>{
 if(typeof text!=='string'||text.length>limit||required&&!text.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))invalid();
 return text.trim();
};
function setOf(value,options){
 if(!Array.isArray(value)||value.some(k=>!options.includes(k))||new Set(value).size!==value.length)accessError();
 return [...value];
}
export function normalizeSource(view,s){
 if(!s||s.view!==view||!views.includes(view))invalid();
 const data={id:id(s.id),view,version:integer(s.version),enabled:bool(s.enabled),name:label(s.name,true,40),about:label(s.about)};
 if(!data.version)invalid();
 if(s.columns!==undefined)data.columns=normalizeColumns(s.columns);
 if(s.flavors!==undefined)data.flavors=normalizeFlavors(s.flavors);
 if(s.receipt!==undefined){
  if(view==='theater'||s.mode!=='public'||!['旁听','喊话'].includes(s.receipt)||s.flavors?.night)accessError();
  data.receipt=s.receipt;
 }
 if(s.origin)data.origin={id:id(s.origin.id),version:integer(s.origin.version)};
 if(Object.hasOwn(s,'realm')||Object.hasOwn(s,'members')){
  const detail=sourceDetail(s).trim();
  if(!s.realm||view==='theater'&&!detail)invalid();
  setAudience(data,s.realm,s.members,detail);
  s={...s,...data};
 }
 if(view==='theater'){
  const {sourceName,...settings}=theaterConfig({enabled:s.enabled,sources:[{...s,...data,enabled:true}]});
  return {...data,...settings};
 }
 if(!['public','levels','all'].includes(s.mode))accessError();
 for(const k of Object.keys(sourceFields))data[k]=label(s[k]);
 if(!['跟随区块','紧凑','舒展'].includes(data.layout))invalid();
 data.mode=s.mode;data.channels=setOf(s.channels,Object.keys(channels));
 data.levels=s.mode==='levels'?setOf(s.levels,levels):[];
 if(s.mode==='levels'&&!data.levels.length||s.mode==='public'&&!data.channels.length)accessError();
 data.show=integer(s.show);
 if(view==='forum'){
  if(!['per_post','total'].includes(s.distribution))invalid();
  Object.assign(data,{posts:integer(s.posts),replies:integer(s.replies),distribution:s.distribution,showReplies:integer(s.showReplies)});
 }else data.count=integer(s.count);
 for(const [low,high] of view==='forum'?[['postMin','postMax'],['replyMin','replyMax']]:[['min','max']]){
  data[low]=s[low]===null?null:integer(s[low]);data[high]=integer(s[high]);
  if(!data[high]||data[low]>data[high])rangeError();
 }
 return data;
}
export function normalizePlan(view,plan){
 if(!views.includes(view)||!Array.isArray(plan?.sources)||!Array.isArray(plan?.templates??[]))invalid();
 const keys=new Set();
 const check=s=>{
  const row=normalizeSource(view,s);
  if(keys.has(row.id))fail('AUDIENCE_DUPLICATE','来源编号重复，请使用复制来源。');
  keys.add(row.id);return row;
 };
 const out={enabled:bool(plan.enabled),sources:plan.sources.map(check),templates:(plan.templates??[]).map(s=>{
  const row=localChoices(check(s));delete row.origin;if(view==='theater')return {...row,enabled:false};return {...row,mode:'public',channels:['scene'],levels:[]};
 })};
 if(view!=='theater'&&plan.materials!=null){
  if(!Array.isArray(plan.materials))invalid();
  out.materials=[...new Set(plan.materials.map(id))];
 }
 if(view==='theater'){
  if((out.sources.length||out.enabled)&&out.sources.filter(s=>s.enabled).length!==1)invalid();
 }else for(const s of out.sources)measureSource(s);
 return out;
}
const zeros=()=>({posts:0,replies:0,lines:0,min:0,max:0});
export function measureSource(s){
 const x=normalizeSource(s.view,s);
 if(!x.enabled)return zeros();
 const {total}=columnCounts(x);
 if(s.view==='theater'){const size=integer(x.length*total);return {...zeros(),min:size,max:size}}
 const n=s.view==='forum'?total:0,r=n?integer(x.distribution==='total'?x.replies:n*x.replies):0,d=s.view==='danmaku'?total:0;
 const size=(post,reply,line)=>integer(n*(x[post]??0)+r*(x[reply]??0)+d*(x[line]??0));
 return {posts:n,replies:r,lines:d,min:size('postMin','replyMin','min'),max:size('postMax','replyMax','max')};
}
export function measurePlan(value){
 const total=zeros();
 for(const k of views)if(value[k]?.enabled)for(const s of value[k].sources){
  const row=measureSource(s);for(const key in total)total[key]=integer(total[key]+row[key]);
 }
 return total;
}
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
export function visibleLength(text){
 const body=text.replace(/\s+/gu,'');
 return Array.from(graphemes?graphemes.segment(body):body).length;
}
// Only a caller's authorized projections enter this filter. A title, source
// name or audience identity cannot promote an unverified record.
export function selectEvidence(s,rows,scope){
 if(!s.enabled)return []
 return approvedEvidence(rows,scope,m=>{
  if(m.kind==='public')return Object.hasOwn(channels,m.channel)&&(s.mode==='all'||s.channels.includes(m.channel));
  if(m.kind==='secret')return levels.includes(m.level)&&(s.mode==='all'||s.mode==='levels'&&s.levels.includes(m.level));
  return m.kind==='private'&&s.mode==='all';
 });
}

export function sourcePlanOf(row){
 if(!row||row.states?.source_plan&&!['known','derived'].includes(row.states.source_plan))return null;
 return row.values?.source_plan??null;
}
const known=(row,k)=>!row?.states||['known','derived'].includes(row.states[k])?row?.values?.[k]:undefined;
export function audienceScope(state,requested={}){
 const tables=state.tables,base=state.runtime?.scope??{},binding=tables.X_PHONE_BINDINGS?.['tisya-phone-current'];
 const worlds=Object.keys(tables.T_STATIC_WORLDS??{});
 const line=known(tables.T_PREF_WORLDLINE?.['worldline:current'],'worldline_ref');
 const worldId=requested.worldId||known(binding,'world_ref')||base.world_ref||(worlds.includes(line)?line:null)||(worlds.length===1?worlds[0]:null);
 const ownerId=requested.ownerId||known(binding,'owner_ref')||known(tables.T_PREF_WORLDLINE?.['worldline:current'],'user_ref')||null;
 return {worldId,ownerId,outputConfigId:requested.outputConfigId||null};
}
function selectRow(db,scope,view){
 const matches=Object.entries(db.state.tables[table]??{}).filter(([,row])=>
  known(row,'view_id')===view&&['world_ref','owner_ref','output_config_ref'].every((k,i)=>
   (known(row,k)??null)===[scope.worldId,scope.ownerId,scope.outputConfigId][i]));
 if(matches.length>1)fail('AUDIENCE_DUPLICATE','同一区块存在重复偏好，请先核对表单。');
 if(matches.length)return matches[0];
 const rid=scope.ownerId?extensionPreferenceRecordId({...scope,view})+':'+encodeURIComponent(scope.outputConfigId??'default')
  :stableId(['audience',scope.worldId,scope.outputConfigId,view]);
 if(db.state.tables[table]?.[rid])stale();
 return [rid,null];
}
function revisionPlan(view,draft,base){
 const plan=normalizePlan(view,draft);
 const prior=new Map(base.sources.map(x=>[x.id,x]));
 for(const row of plan.sources){
  const old=prior.get(row.id);
  row.version=old?.version??1;
  if(old&&stableId(old)!==stableId(row))row.version++;
 }
 return plan;
}
export function createExtensionSources({database,getScope,lookupWorld,delivery=null,center=null,assertIdle=()=>{},onSaved=()=>{},listMaterials=()=>[]}){
 let opened;
 const stamp=()=>JSON.stringify([getScope(),delivery?.key()]);
 const extraViews=EXTENSION_VIEWS.filter(k=>!views.includes(k));
 const labels=worldline=>{
  const map=new Map(Object.entries(EXTRA_PANELS).map(([tag,row])=>[tag,row.name]));
  for(const {id,name} of center?.panels?.()??[])if(isExtraKey(id)&&!map.has(id))map.set(id,name||id);
  for(const tag of Object.keys(worldline.extra_placement))if(!map.has(tag))map.set(tag,tag);
  return Object.fromEntries(map);
 };
 async function definitions(){
  if(!center?.books)return [];
  return [...await center.books.definitions('extensions'),...await center.books.definitions('beauty')];
 }
 function preferences(db,scope,k){
  const [rid,row]=selectRow(db,scope,k);
  const values=normalizeExtensionPreferences(row??{view_id:k,world_ref:scope.worldId,owner_ref:scope.ownerId,output_config_ref:scope.outputConfigId});
  delete values.row_uuid;
  return {rid,values};
 }
 async function controls(db,worldline,scope,desk){
  if(!delivery)return {};
  const positions=Object.fromEntries((center?Object.keys(labels(worldline)):views).map(k=>[k,worldline.extra_placement[k]??'ball']));
  const c={...delivery.read(db),positions};
  if(center){
   c.other={};
   for(const k of extraViews)c.other[k]=preferences(db,scope,k).values;
   desk.mail=await center.mail(db);c.mail=clone(desk.mail.current);
   desk.info={contacts:desk.mail.contacts,bound:desk.mail.bound,labels:labels(worldline),connections:delivery.routes(),owner:!!scope.ownerId};
  }
  return {controls:c};
 }
 async function read({initialize=false,onlyNew=false}={}){
  opened=null;
  const key=stamp(),db=await database.read();
  if(!db?.state||!db.contextKey)fail('AUDIENCE_UNBOUND','请先进入一条已绑定的聊天。');
  if(key!==stamp())stale();
  const scope=audienceScope(db.state,getScope());
  if(onlyNew&&scope.worldId&&views.some(k=>selectRow(db,scope,k)[1]))return null;
  const world=await extensionWorld(db,scope,lookupWorld);
  if(key!==stamp())stale();
  scope.worldId=world.id;
  const state=world.kind==='current'?db.state:{...db.state,tables:{...db.state.tables,
   T_STATIC_WORLDS:{[world.id]:{values:{world_id:world.id}}}}};
  const plans={},targets={};
  for(const view of views){
   const [rid,row]=selectRow(db,scope,view);
   targets[view]={rid,exists:!!row};
   plans[view]=normalizePlan(view,sourcePlanOf(row)??emptyPlan());
  }
  const fresh=initialize&&center&&delivery&&!EXTENSION_VIEWS.some(k=>selectRow(db,scope,k)[1]);
  if(onlyNew&&!fresh)return null;
  const worldline=readWorldlineConfig(db);
  theaterAtRead(plans.theater,worldline.theater,scope);
  const desk={};
  Object.assign(plans,await controls(db,worldline,scope,desk));
  if(stamp()!==key)stale();
  opened={desk,key,scope,world,targets,plans,worldline,macro:{nightKey:nightScope(state,scope,getScope().storyBinding),names:storyMacros(state,scope,getScope().storyBinding),seed:columnSeed(state,scope)},materials:onlyNew?[]:listMaterials(state,scope,db.contextKey),contextKey:db.contextKey,revision:db.revision,branch:db.state.runtime?.scope?.branch_ref};
  const draft=clone(plans);
  if(!fresh)return draft;
  // A saved off switch is a choice. Only seed a previously unconfigured scope.
  for(const k of views){
   if(k==='theater'&&db.state.tables.T_PREF_WORLDLINE?.['worldline:current']?.values?.theater)continue;
   const source=createSource(k,0);
   if(k==='forum')Object.assign(source,{posts:1,replies:3});
   if(k==='danmaku')source.count=6;
   draft[k]={enabled:true,sources:[source],templates:[]};
  }
  const {other,routes}=draft.controls;
  if(!delivery.configured?.(db))routes.phone='main';
  const entries=await center.books.definitions('extensions');
  for(const [k,p]of Object.entries(other)){
   const entry=entries.find(x=>x.definition.kind==='extension'&&x.definition.view===k&&x.definition.id==='extension.'+k);
   if(!entry)continue;
   p.enabled=true;p.enabled_kinds=[...entry.definition.allowedKinds];
   p.generate_count=1;p.display_limit=Math.max(1,entry.definition.counts.default);
   for(const key of ['book','uid','digest'])p['extension_'+key]=String(entry.source[key]);
  }
  return save(draft);
 }
 async function save(draft){
  const base=opened;
  const guard=()=>{assertIdle();if(!base||base!==opened||stamp()!==base.key)stale()};
  guard();
  const changes=[],plans={};
  for(const view of views){
   const previous=base.plans[view],plan=revisionPlan(view,draft[view]??previous,previous);
   plans[view]=plan;
   if(stableId(plan)===stableId(previous))continue;
   const {rid,exists}=base.targets[view];
   const {worldId,ownerId,outputConfigId}=base.scope;
   const values={source_plan:plan};
   if(!exists)Object.assign(values,{view_id:view,world_ref:worldId,...(ownerId?{owner_ref:ownerId}:{}),...(outputConfigId?{output_config_ref:outputConfigId}:{})});
   changes.push({tableId:table,recordId:rid,values});
  }
  measurePlan(plans);
  const selected=draft.controls??base.plans.controls;
  if(!changes.length&&stableId(selected??null)===stableId(base.plans.controls??null))return clone(base.plans);
  const check=await (database.peek??database.read)();
  guard();
  if(!check||check.contextKey!==base.contextKey||check.revision!==base.revision||check.state.runtime?.scope?.branch_ref!==base.branch)stale();
  const schemas=[schema];
  if(changes.some(c=>c.values.source_plan?.sources.some(s=>s.view!=='theater')))schemas.push(EXTENSION_BLOCK_SCHEMA);
  const before=base.plans.controls;
  if(delivery){
   const phone=delivery.patches(check,selected);
   if(phone.changes.length){schemas.push(phone.schema);changes.push(...phone.changes)}
  }
  const extra_placement={...base.worldline.extra_placement};
  if(delivery)for(const view of Object.keys(before.positions)){
   const location=selected.positions[view];
   if(!isExtraKey(view)||!['floor','ball','off-floor','off-ball'].includes(location))invalid();
   if(location!==before.positions[view])extra_placement[view]=location;
  }
  const changedViews=[];
  if(center){
   if(stableId(before.mail)!==stableId(selected.mail)){
    const current=await center.mail(check);guard();
    if(current.scope!==base.desk.mail.scope)stale();
    const patch=current.patch(selected.mail);schemas.push(patch.schema);changes.push(patch.change);
   }
   let books;
   for(const k of extraViews){
    if(stableId(before.other[k])===stableId(selected.other[k]))continue;
    const {rid,values:original}=preferences(check,base.scope,k);
    const values=normalizeExtensionPreferences({...selected.other[k],view_id:k,owner_ref:original.owner_ref,world_ref:original.world_ref,output_config_ref:original.output_config_ref});
    delete values.row_uuid;
    for(const prefix of ['extension','style'])if(values[prefix+'_book']){
     books??=await definitions();guard();
     if(!books.some(({definition:d,source:s})=>s.book===values[prefix+'_book']&&String(s.uid)===values[prefix+'_uid']&&s.digest===values[prefix+'_digest']&&
      (prefix==='extension'?d.kind==='extension'&&d.view===k:d.kind==='presentation'&&d.views.includes(k))))
       fail('AUDIENCE_SOURCE_CHANGED','内容定义或排版来源有变化，请重新选择。');
    }
    changes.push({tableId:table,recordId:rid,values});changedViews.push(k);
   }
  }
  if(!changes.length&&stableId(extra_placement)===stableId(base.worldline.extra_placement))return clone(base.plans);
  const theater=theaterConfig(plans.theater);
  const updateTheater=stableId(theater)!==stableId(base.worldline.theater);
  const moved=stableId(extra_placement)!==stableId(base.worldline.extra_placement);
  if(updateTheater||moved){
   schemas.push(WORLDLINE_SCHEMA);
   changes.push(...worldlineChanges({...base.worldline,extra_placement,theater,revision:base.worldline.revision+1}));
  }
  if(base.world.kind!=='current'){
   const now=await extensionWorld(check,audienceScope(check.state,getScope()),lookupWorld);
   guard();
   if(stableId(now)!==stableId(base.world))stale();
   changes.unshift(...initialWorldChanges(now));
  }
  const saved=await database.commit({operationId:'extension-sources:'+crypto.randomUUID(),expectedRevision:base.revision,contextKey:base.contextKey,
   schema:schemas,changes,source:{kind:'extension-sources'}},{assertCurrent:guard});
  if(!saved?.state||saved.contextKey!==base.contextKey||!Number.isInteger(saved.revision))fail('AUDIENCE_RECEIPT','保存回执不完整，请重新读取。');
  if(!Object.hasOwn(saved.state.tables.T_STATIC_WORLDS??{},base.scope.worldId))fail('AUDIENCE_RECEIPT','保存后未能核对当前世界，请重新读取。');
  base.world.kind='current';
  if(updateTheater&&stableId(readWorldlineConfig(saved).theater)!==stableId(theater))fail('AUDIENCE_RECEIPT','小剧场保存后核对失败。');
  for(const {recordId,values}of changes)if(values?.source_plan&&stableId(sourcePlanOf(saved.state.tables[table]?.[recordId]))!==stableId(values.source_plan))
   fail('AUDIENCE_RECEIPT','保存后未能核对来源，请重新读取。');
  for(const view of views)if(changes.some(c=>c.recordId===base.targets[view].rid))base.targets[view].exists=true;
  const desk={};
  Object.assign(plans,await controls(saved,readWorldlineConfig(saved),base.scope,desk));guard();
  const got=plans.controls;
  if(delivery&&(stableId(got.routes)!==stableId(selected.routes)||Object.entries(selected.positions).some(([k,v])=>got.positions[k]!==v)||
    got.every!==selected.every||stableId([got.api])!==stableId([selected.api])||
    center&&(stableId(got.mail)!==stableId(selected.mail)||changedViews.some(k=>stableId(got.other[k])!==stableId(selected.other[k])))))
   fail('AUDIENCE_RECEIPT','设置已提交，回读有差异，请重读后核对。');
  base.desk=desk;
  base.plans=plans;base.revision=saved.revision;base.worldline=readWorldlineConfig(saved);onSaved(clone(base.worldline));
  return clone(plans);
 }
 return {read,save,definitions,macro:()=>clone(opened?.macro),info:()=>clone(opened?.desk?.info),world:()=>opened?{...opened.world}:null,materials:()=>clone(opened?.materials??[])};
}
export function extensionSourceInspection(db){
 if(!db?.state?.tables)return {status:'unavailable'};
 const worlds=Object.keys(db.state.tables.T_STATIC_WORLDS??{});
 const session=db.state.runtime?.scope?.session_ref;
 const total={saves:db.sourceSaves?.saves??0,detached:db.sourceSaves?.detached??0,worlds:worlds.length,archiveWorld:!!session&&worlds.includes(stableId(['archive-world',session])),
  hasSession:!!session,hasBranch:!!db.state.runtime?.scope?.branch_ref,status:'empty',sources:0,active:0,templates:0,flavorSources:0,flavorRows:0,flavorPins:0,visibleGroups:0,nightGroups:0,columnSources:0,pinnedUnits:0,weightedTopics:0,macroSources:0,profiled:0,memberKinds:0,materialRefs:0,fullBodyGroups:0,fullBodyBlocks:0,blocks:0,items:0,rejected:0,outOfRange:0,...zeros(),error:null};
 for(const row of Object.values(db.state.tables[table]??{})){
  const plan=sourcePlanOf(row);
  if(plan==null)continue;
  try{
   const v=known(row,'view_id'),p=normalizePlan(v,plan);
   total.materialRefs+=p.materials?.length??0;total.sources+=p.sources.length;total.templates+=p.templates.length;
   for(const s of p.sources){
    if(s.receipt)total.visibleGroups++;
    if(s.flavors?.night)total.nightGroups++;
    if(s.flavors?.rows.length){
     total.flavorSources++;total.flavorRows+=s.flavors.rows.length;
     total.flavorPins+=s.flavors.rows.filter(t=>t.mode==='pin').length;
    }
    if(s.columns){const n=columnCounts(s);total.columnSources++;total.pinnedUnits+=n.required;total.weightedTopics+=n.weighted}
    if([s.name,s.direction,s.focus,s.voice,s.style,s.identity,...(s.columns?.rows.flatMap(r=>[r.name,r.text])??[])].some(x=>x&&/user|\{\{(?:主控|故事主控|世界|来源|互动对象)\}\}/u.test(x)))total.macroSources++;
   }
   for(const s of p.sources)if(s.realm){total.profiled++;total.memberKinds+=s.members.length}
   total.active+=p.enabled?p.sources.filter(g=>g.enabled).length:0;
   if(p.enabled&&v!=='theater')total.fullBodyGroups+=p.sources.filter(g=>g.enabled&&(g.posts||g.count)).length;
   const count=measurePlan({[v]:p});
   for(const k in count)total[k]=integer(total[k]+count[k]);
  }catch(error){total.error=['AUDIENCE_MEMBERS','EXTENSION_TOPICS_INVALID','EXTENSION_FLAVOR_INVALID'].includes(error.code)?error.code:'AUDIENCE_PLAN_INVALID'}
 }
 for(const row of Object.values(db.state.tables.T_DYN_EXTENSION_BLOCKS??{})){
  const mark=row.metadata?.extension_group;
  if(!mark)continue;
  if(mark.rejected){total.rejected++;continue}
  if(mark.bodyRef)total.fullBodyBlocks++;
  total.blocks++;total.items+=mark.count??0;total.outOfRange+=mark.outOfRange??0;
 }
 if(total.detached&&!total.error)total.error='AUDIENCE_SAVE_DETACHED';
 if(total.rejected&&!total.error)total.error='SOURCE_GROUP_REJECTED';
 total.status=total.error?'error':total.sources||total.templates?'available':'empty';return total;
}
