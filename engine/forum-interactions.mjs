import {fail,stableId} from './common.mjs';
import {storyAvatar} from './identity.mjs';
import {characterDossierId} from './character-identity.mjs';
import {readWorldlineConfig} from './worldline-config.mjs';
import {compilePresentation,forumRows} from '../extension-presentation.mjs';

export const FORUM_TABLE='X_FORUM_INTERACTIONS';
const field=(key,label,type='TEXT')=>({key,label,type});
const schema={id:FORUM_TABLE,label:'论坛互动',program_owned:true,fields:[
 field('row_uuid','稳定记录ID','ID'),field('thread','所属论坛快照'),field('target','原楼引用'),
 field('kind','操作'),field('destination','转发目标组'),field('following','追帖','BOOLEAN'),field('body','正文','LONG_TEXT'),field('anonymous','匿名','BOOLEAN'),
 field('signature','发出时署名'),field('sequence','顺序','INTEGER'),field('vote','投票','INTEGER'),field('deleted','已撤回','BOOLEAN')
]};
const clean=value=>typeof value==='string'?value.trim():'';
const stale=()=>fail('FORUM_CHANGED','世界、身份或原楼已变化，请重新打开论坛。');
const invalid=()=>fail('FORUM_INPUT','请检查发布身份和发言内容。');
const anonymous='匿名观众';

// Never substitute the host's personal name for a missing story binding.
export function forumIdentity(db,{config,nativeName}){
 const {binding,mode}=storyAvatar(config),world=readWorldlineConfig(db);
 if(mode==='ensemble')return '';
 if(mode==='bound'&&!binding)return '';
 if(binding?.sourceMode==='prose')return clean(binding.name);
 const entityId=binding?.entityId||world.user_ref;
 if(!entityId)return binding?'':clean(nativeName);
 const state=db.state,entity=state.tables.T_SYS_ENTITIES?.[entityId];
 if(!entity)return '';
 const dossierId=characterDossierId(state,entityId);
 if(binding?.database&&(!dossierId||binding.dossierId!==dossierId))return '';
 const known=(row,k)=>['known','derived'].includes(row?.states?.[k])?clean(row.values[k]):'';
 const name=known(state.tables.T_CHAR_DOSSIER?.[dossierId],'name');
 return binding?.database?name:known(entity,'instance_name')||name||known(entity,'name');
}

function projectThread(db,projection,world,byThread){
 const {value,reference,limit}=projection;
 const key=stableId(['forum',db.contextKey,world,db.state.runtime?.scope?.branch_ref,reference]);
 const entries=byThread.get(key)??[];
 const routes=reference.tableId==='T_DYN_EXTENSION_BLOCKS'?value.forumRoutes??[]:[];
 const labels=new Map(routes.filter(r=>r.allowed===true).map(r=>[r.key,r.name]));
 const source=clean(value.sourceName)||'原论坛';
 const lines=new Map(),floors=new Map(),votes=new Map();
 const root={key:'root',author:clean(value.author),text:clean(value.text),label:'主帖'};
 lines.set(root.key,root);
 const {shown:current}=forumRows(value,limit);
 for(const item of current){
  const line={key:'source:'+item.id,label:item.floor+' 楼',author:item.deleted?'':clean(item.author),
   text:item.deleted?'':clean(item.text),deleted:!!item.deleted};
  lines.set(line.key,line);floors.set(item.floor,line);
 }
 for(const item of current)if(item.quote&&!item.deleted)floors.get(item.floor).quote=floors.get(item.quote.floor)?.key;
 let sequence=0;
 const followed=new Set();
 for(const [id,{values:v}] of entries.sort((a,b)=>a[1].values.sequence-b[1].values.sequence)){
  if(v.kind==='follow'){
   if(v.following===true)followed.add(v.target);
   continue;
  }
  if(v.kind==='vote'){votes.set(v.target,v.vote);continue;}
  if(!Number.isSafeInteger(v.sequence)||v.sequence<=0)continue;
  sequence=Math.max(sequence,v.sequence);
  const original=lines.get(v.target);
  if(!original||!['reply','forward'].includes(v.kind))continue;
  const forward=v.kind==='forward';
  if(forward&&(v.deleted||original.deleted))continue;
  const destination=v.destination||original.destination;
  if(destination&&(!labels.has(destination)||original.destination&&destination!==original.destination))continue;
  const author=v.anonymous===false&&clean(v.signature)||anonymous;
  lines.set(id,{key:id,label:(forward?'转发 ':'评论 ')+v.sequence,author:v.deleted?'':author,
   text:v.deleted?'':clean(v.body),own:true,deleted:!!v.deleted,forward,quote:v.target,destination,source:labels.get(destination)||source});
 }
 for(const row of lines.values()){
  row.vote=votes.get(row.key)??0;
  if(row.forward)row.following=followed.has(row.key);
 }
 const following=followed.has('root');
 return {key,following,routes,source,headline:clean(value.title)||'论坛',title:(value.sourceName?value.sourceName+' · ':'')+(clean(value.title)||'论坛'),lines,sequence};
}

// A chapter shelf can share the interaction index across all floors of one revision.
export function createForumProjector(db){
   const scope=db.state.runtime?.scope;
   const world=readWorldlineConfig(db).worldline_ref||scope?.world_ref||'';
   const byThread=new Map();
   for(const entry of Object.entries(db.state.tables[FORUM_TABLE]??{})){
    const key=entry[1].values.thread;
    if(!byThread.has(key))byThread.set(key,[]);
    byThread.get(key).push(entry);
   }
   return packet=>{
   if(packet&&packet.contextKey!==db.contextKey)stale();
    const threads=[];
   for(const p of packet?.projections??[]){
    if(p.kind!=='forum'||!p.allowed||p.contextKey!==db.contextKey||!p.reference?.snapshotId)continue;
    const view=compilePresentation({kind:'forum',reference:p.reference},packet);
    if(!view.hidden)threads.push(projectThread(db,view,world,byThread));
   }
    return threads;
   };
}
export function forumTopics(threads){
  const topics=[];
  for(const thread of threads){
   const parents=new Map();
   for(const row of thread.lines.values()){
    let topic=parents.get(row.quote);
    if(row.key==='root'||row.forward){
     topic={thread,row,lines:[],following:row.forward?row.following:thread.following,
      title:row.forward?row.author+' 转发了《'+thread.headline+'》':thread.headline,
      source:row.source||thread.source};
     topics.push(topic);
    }
    topic??=parents.get('root');
    parents.set(row.key,topic);topic.lines.push(row);
   }
  }
  return topics;
}
export function createForumInteractions({database,readPresentation,getIdentity,assertCurrent}){
 let opened;
 function guard(){
  assertCurrent();
  if(opened&&opened.identity!==getIdentity().stamp)stale();
 }
 async function snapshot(){
  guard();
  const identity=getIdentity(),db=await database.read();
  guard();
  if(!db?.contextKey||!db.state)fail('FORUM_UNBOUND','请先接入当前聊天。');
  const packet=await readPresentation();
  let threads;
  try{
   guard();
   threads=createForumProjector(db)(packet);
  }finally{await packet?.dispose?.();}
  guard();
  const name=forumIdentity(db,identity);
  const signature=stableId([db.contextKey,threads.map(t=>[t.key,t.title,t.routes,t.following,[...t.lines.values()]]),name]);
  if(getIdentity().stamp!==identity.stamp||opened&&opened.signature!==signature)stale();
  opened={identity:identity.stamp,signature};
  return {db,view:{threads,name}};
 }
 async function write({thread,target,kind,actor,text,destination}){
  if(!opened)stale();
  const {db,view}=await snapshot();
  const board=view.threads.find(t=>t.key===thread),line=board?.lines.get(target);
  if(!line||line.deleted)stale();
  let id,values;
  if(kind==='follow'){
   if(target!=='root'&&!line.forward)invalid();
   id=stableId(target==='root'?['follow',thread]:['follow',thread,target]);
   values={kind,thread,target,following:!(target==='root'?board.following:line.following)};
  }else if(kind==='up'||kind==='down'){
   id=stableId(['vote',thread,target]);
   const choice=kind==='up'?1:-1;
   values={thread,target,kind:'vote',vote:line.vote===choice?0:choice};
  }else if(kind==='delete'){
   if(!line.own)invalid();
   id=line.key;values={deleted:true,body:'',signature:''};
  }else{
   if(!['forward','reply'].includes(kind)||!['role','anonymous'].includes(actor))invalid();
   if(destination&&(kind!=='forward'||line.destination||!board.routes.some(r=>r.key===destination&&r.allowed===true)))invalid();
   const body=clean(text);
   if(kind==='reply'&&!body)invalid();
   if(actor==='role'&&!view.name)invalid();
   // Identity is selected by the host. Anonymous writes have no persona or avatar field.
   id=crypto.randomUUID();
   values={thread,target,kind,body,...(destination?{destination}:{}),sequence:board.sequence+1,anonymous:actor==='anonymous',
    ...(actor==='role'?{signature:view.name}:{})};
  }
  guard();
  await database.commit({operationId:'forum:'+crypto.randomUUID(),expectedRevision:db.revision,contextKey:db.contextKey,
   schema:[schema],changes:[{tableId:FORUM_TABLE,recordId:id,values}],source:{kind:'forum-interaction'}},{assertCurrent:guard});
  guard();
  opened=null;
  return id;
 }
 return {read:async()=>(await snapshot()).view,write};
}
