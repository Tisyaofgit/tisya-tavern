import {sheetFieldText,sheetSections,matrixNewHeading} from '../tables/foundation/engine.js'
import {compactCreationSchema} from './prompt-boundary.mjs'
import {replyFormOwner} from './reply-form-ownership.mjs'
import {tagRegistryFor} from './tag-system.mjs'
import {worldlineFormSchemas} from './worldline-schema.mjs'

// Read definitions, never records. Ignore orphan tables left after a pack is disabled.
export function genesisForms(state,packs=[],globalState={}){
 const extensions=worldlineFormSchemas(packs)
 const schema={}
 for(const key of Object.keys(state.schema||{})){
  if(!/^T_(CHAR|STATIC|DYN|TYPE)_/.test(key)&&!/^T_SYS_(GENESIS_WORKBENCH|FORMULA_AND_SM|STATE_MACHINE_EDGES|MEDIA_ASSETS|TIME_ANCHORS|MODULE_INTERFACES)$/.test(key))continue
  if(state.schema?.[key])schema[key]=state.schema[key]
 }
 for(const t of extensions){
  const active=state.schema?.[t.id]
  if(active?.worldline_pack===t.worldline_pack&&active?.worldline_form===t.worldline_form){
   schema[t.id]={...active,fields:t.fields.filter(f=>!['owner_ref','row_uuid'].includes(f.key)).map(f=>{
    const field=active.fields.find(x=>x.key===f.key)
    if(field?.type!==f.type)throw Error('GENESIS_SCHEMA')
    return {...field,...f}
   })}
  }
 }
 const definitions=compactCreationSchema({schema})
 const builtins=new Set(['T_CHAR_DOSSIER','T_CHAR_SECRETS','T_CHAR_ANCHORS','T_CHAR_RELATION_ORIGINS','T_SYS_GENESIS_WORKBENCH'])
 const forms=Object.values(definitions).map(t=>{
  const raw=schema[t.id],owner=replyFormOwner(state,t.id)
  return {id:t.id,title:t.label,owner,extra:!builtins.has(t.id),pack:raw.worldline_pack,local:raw.worldline_form,fields:t.fields.map(f=>({
   row:f.row,key:f.key,label:f.label,type:f.type,ref:f.ref,required:!!f.required,
   options:f.type==='ENUM'?(f.enum||f.options):undefined,hint:f.fill_hint||raw.fields.find(g=>g.key===f.key)?.description||''
  }))}
 }).filter(x=>x.owner==='cells'||x.owner==='archive')
 const prefs=Object.fromEntries(Object.entries(globalState?.tables?.T_PREF_SCOPES||{}).map(([id,row])=>[id,row.values]))
 const r=tagRegistryFor(state,prefs,[])
 const tags=[...r.tags.values()].map(({id,label,category,owners,aliases})=>({id,label,category,owners,aliases}))
 return {forms,tags}
}

// Read an author's pasted sheet using the same numbered fields and heading
// parser as the archive. Produce candidates only, never arbitrary record ids.
export function readGenesisSheet(raw,forms,rows){
 const result=Object.create(null)
 let ignored=0
 for(const section of sheetSections(raw)){
  const group=matrixNewHeading(section.heading)
  const candidates=forms.filter(f=>f.title===(group?.label||section.heading))
  if(candidates.length!==1)throw Error('表名不明确或没有启用这张表')
  const form=candidates[0],num=Number(group?.number||1)
  const fields=rows.filter(r=>r.table===form.id&&r.record===num)
  if(!fields.length)throw Error('请先在本稿添加对应表单与条数')
  for(const line of section.lines){
   const {cell,raw:value}=sheetFieldText(line,form.fields)
   const target=fields.find(f=>f.column===cell.key)
   if(!target||!value||value==='?'||value==='∅'){ignored++;continue}
   if(Object.hasOwn(result,target.key))throw Error('草稿中有重复字段')
   result[target.key]=value
  }
 }
 return {result,ignored}
}
