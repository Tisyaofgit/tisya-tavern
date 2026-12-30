import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {planPeople} from './person.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.','engine')
const load=name=>import(pathToFileURL(resolve(root,name+'.mjs')))
const {Runtime}=await load('runtime')
const {initializeState}=await load('materials')
const {characterOrigin,characterOriginChanges}=await load('character-identity')
const {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible}=await load('prompt-boundary')
const {portableCharacterField,SHARED_CHARACTER_PREFIX}=await load('shared-character-directory')
const {digest,decode}=await load('common')
const {assertObjectUniqueness}=await load('object-identity')
const api={characterOrigin,characterOriginChanges,matrixRecordIndex,matrixRecordVisible,matrixFieldVisible,
 portableCharacterField,SHARED_CHARACTER_PREFIX,digest,decode}
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const scope={audience:'author',world_ref:'shore',session_ref:'boat',branch_ref:'east',owner_ref:'local'}
const initial=initializeState(JSON.parse(readFileSync(resolve(root,'catalog.json'),'utf8')),scope)
const sourceKey=digest(['other','source-card'])
const step={kind:'person',action:'adopt',namespace:'shared',sourceKey}

export function sample(){
 const rt=new Runtime(initial)
 let profile,stamp
 const access={
  profile:()=>profile,coverage:()=>true,target:()=>true,
  live:(ns,id,version,expected)=>ns===step.namespace&&id===sourceKey&&version===profile.version&&expected===stamp
 }
 function select(version,fields){
  profile={namespace:step.namespace,sourceId:sourceKey,version,fields}
  stamp=digest(profile)
 }
 function plan(version,fields){
  select(version,fields)
  return planPeople({state:rt.data,scope,owner:'local',api,access,principal:'editor',token:'head',current:()=>true},[step])
 }
 // Mirror the small subset of trusted host writes needed to seed the next
 // plan. The separate two-owner trial covers the actual storage transaction.
 function seed({changes}){
  for(const {tableId:t,recordId:id,values,metadata,states} of changes){
   if(!rt.rows(t)[id])rt.newRecord(t,{},id)
   for(const [k,v] of Object.entries(values))rt.set([t,id,k,[]],v,states?.[k])
   if(metadata)Object.assign(rt.record(t,id).metadata,structuredClone(metadata))
  }
  for(const dossier of Object.values(rt.rows(D)))rt.set([E,dossier.metadata.personAdoption.entityId,'name',[]],dossier.values.name,'derived')
 }
 seed(plan(1,{name:'青洲',voice:'低声'}))
 const [id]=Object.keys(rt.rows(D))
 return {rt,id,access,plan,select,seed}
}
export {api,scope,sourceKey,step,D,E,R,assertObjectUniqueness}
