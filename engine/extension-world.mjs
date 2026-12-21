import {stableId,fail} from './common.mjs';
import {matrixRecordVisible} from './prompt-boundary.mjs';
import {readMatrixDefinition} from '../tables/books.js';

const table='T_STATIC_WORLDS';
// A linked character book is a source of *identity*, never permission to
// import its contents. Ordinary prose and other tables stay out.
export async function characterWorld(names,readBook){
 const worlds=new Map();
 for(const name of new Set(names)){
  if(!name)continue;
  const book=await readBook(name);
  for(const entry of Object.values(book?.entries??{})){
   if(!entry||typeof entry.content!=='string'||!entry.content.includes('tisya.matrix-definition/'))continue;
   let definition;
   try{definition=readMatrixDefinition(entry)}catch{continue}
   if(definition?.kind!=='world'||definition.group&&definition.group.tableId!==table)continue;
   // Managed definitions are deliberately disabled for native injection.
   // Only a verified, managed initialization entry may use that exception.
   if((entry.disable||entry.enabled===false)&&
      (!definition.payloadDigest||!/^【初始化】/.test(entry.comment??entry.name??'')))continue;
   for(const change of definition.matrix.changes){
    if(change.tableId!==table)continue;
    const id=change.recordId;
    if(definition.matrix.binding?.worldId&&definition.matrix.binding.worldId!==id)continue;
    if(definition.group&&definition.group.recordId!==id)continue;
    if(!id||id.length>180||id in Object.prototype||/[\x00-\x1f]/.test(id))continue;
    if(change.states?.name&&!['known','derived'].includes(change.states.name))continue;
    const label=change.values.name;
    if(typeof label!=='string'||!label.trim()||label.length>120||/[\r\n]/.test(label))continue;
    if(worlds.has(id)&&worlds.get(id).name!==label)return null;
    worlds.set(id,{id,name:label});
    if(worlds.size>1)return null;
   }
  }
 }
 return worlds.values().next().value??null;
}

export async function extensionWorld(db,scope,lookup){
 const {state,contextKey}=db,worlds=state.tables[table]??{};
 if(scope.worldId&&Object.hasOwn(worlds,scope.worldId)&&
    (!state.schema?.[table]||matrixRecordVisible(state,table,scope.worldId,state.runtime?.scope)))
  return {id:scope.worldId,name:worlds[scope.worldId].values?.name,kind:'current'};
 if(scope.worldId||Object.keys(worlds).length)
  fail('AUDIENCE_WORLD_CHOICE','当前世界不唯一或原选择已失效。请到管理里的身份页确认当前世界。');
 const {session_ref,branch_ref}=state.runtime?.scope??{};
 if(!contextKey||!session_ref||!branch_ref)fail('AUDIENCE_UNBOUND','请先进入一条已保存的聊天。');
 const card=await lookup?.();
 if(card)return {...card,kind:'character'};
 return {id:stableId(['archive-world',session_ref]),name:'',kind:'archive'};
}

// Written in the same CAS transaction as the first change to a source plan.
// No placeholder title or lore is written for a new archive.
export function initialWorldChanges({id,name,kind}){
 if(kind==='current')return [];
 return [{tableId:table,recordId:id,values:{world_id:id,...(name?{name}:{})}},
  {tableId:'X_RECORD_META',recordId:stableId(table+'#'+id),values:{
   table_id:table,record_id:id,scope_world_id:id,scope_session_id:null,scope_branch_id:null,
   record_revision:1,record_status:'生效',default_source_status:'用户确认'}}];
}
