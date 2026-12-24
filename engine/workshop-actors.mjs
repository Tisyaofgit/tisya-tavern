import {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs'

// A selector needs labels only. Read a single public profile on a separate
// click. Keep the live identity service's editable (author) rows out of the iframe.
const table='T_CHAR_DOSSIER'
const basics=['name','gender','life_stage','age_raw','public_identity','body_build','facial_features',
 'hair_color','hairstyle','skin_tone','eye_color','habitual_attire','presence_impression','habitual_bearing']
export function workshopActors(state,id=null){
 const scope={...state.runtime?.scope,audience:'reader'},index=matrixRecordIndex(state)
 const source=state.tables?.[table]||{},fields=new Map((state.schema?.[table]?.fields||[]).map(f=>[f.key,f]))
 const labels=[]
 for(const key of id===null?Object.keys(source):[id]){
  if(!Object.hasOwn(source,key)||!matrixRecordVisible(state,table,key,scope,index))continue
  const row=source[key],values={}
  for(const k of id===null?['name','public_identity']:basics){
   const f=fields.get(k),v=row.values?.[k]
   if(!f||f.ref||!['known','derived'].includes(row.states?.[k])||!matrixFieldVisible(f,row,scope,table,state,key))continue
   if(typeof v==='string'&&v.trim()&&v.length<=(k==='name'?24:400))values[k]=v.trim()
  }
  if(!values.name)continue
  if(id!==null)return values
  labels.push({id:key,name:values.name,identity:values.public_identity||''})
 }
 if(id!==null)throw Object.assign(Error('人物资料已变化，请重选。'),{code:'ACTOR_DATA'})
 return labels
}
