import {sheetCatalog} from '../tables/foundation/catalog.js'
import {historyId} from './atelier/genesis-cast.mjs'
import {genesisPhoneForms} from './genesis-phone.mjs'
import {sheetFieldText,sheetSections,matrixNewHeading} from '../tables/foundation/engine.js'
import {compactCreationSchema} from './prompt-boundary.mjs'
import {replyFormOwner} from './reply-form-ownership.mjs'
import {publicTagDefinition,tagForOwner} from './tag-space.mjs'
import {tagRegistryFor} from './tag-system.mjs'
import {worldlineFormSchemas} from './worldline-schema.mjs'
import {digest} from './common.mjs'

const registries=new WeakMap()
let history
function historyForm(){
 if(!history){
  const definition=sheetCatalog().templates.find(f=>f.id===historyId)
  const hints={1:'@REQUIRED',4:'@REF(人物原点档案)；@REQUIRED',5:'@TIME；@REQUIRED',7:'@LIST；@REF(人物原点档案)',8:'当时实做的事；@REQUIRED',9:'后来实际发生的变化；@REQUIRED',10:'此后留下的做法',13:'允许与后果不同'}
  history={id:historyId,title:definition.label,owner:'archive',extra:true,part:'P08',maxRecords:24,fields:definition.fields.flatMap(({key,label},i)=>{
   const row=i+1,authorCaption=hints[row]
   return authorCaption?[{key,label,row,type:'TEXT',authorCaption,required:authorCaption.includes('@REQUIRED')}]:[]
  })}
 }
 return structuredClone(history)
}
export const genesisTags=registry=>registries.get(registry)

export function addGenesisBookForms(forms,bookTables){
 // A mounted native book adds an optional local write route to the
 // original form. Keep its full sheet, row numbers and ownership intact.
 for(let i=0;i<forms.length;i++)if(forms[i].bookBinding){
  const {bookBinding,...original}=forms[i]
  forms[i]=original
 }
 for(const table of bookTables){
  const {id,label,packageId,version}=table
  const index=forms.findIndex(f=>f.id===id)
  if(!packageId)throw Error('GENESIS_SCHEMA')
  if(table.native){
   const form=forms[index]
   if(!form||form.book||form.bookBinding)throw Error('GENESIS_SCHEMA')
   forms[index]={...form,bookBinding:{packageId,version,signature:digest(table),keys:table.fields.filter(f=>!f.read_only).map(f=>f.key)}}
   continue
  }
  if(index>=0)throw Error('GENESIS_SCHEMA')
  const fields=table.fields.map(({key,label,type,required,enum:choices,minimum,maximum,expression},i)=>({
   key,label,type:type==='BOOL'?'BOOLEAN':type,required:!!required,row:i+1,book:true,
   options:type==='ENUM'?[...choices]:undefined,minimum,maximum,hint:expression||''
  }))
  forms.push({id,title:label,pack:packageId,version,owner:'cells',extra:true,book:true,signature:digest(table),maxRecords:24,fields})
 }
 return forms
}

// Read definitions, never records. Ignore orphan tables left after a pack is disabled.
export function genesisForms(state,packs=[],globalState={},bookTables=[]){
 const extensions=worldlineFormSchemas(packs)
 const schema={}
 for(const key of Object.keys(state.schema||{})){
  if(!/^T_(CHAR|STATIC|DYN|TYPE)_/.test(key)&&!/^T_SYS_(GENESIS_WORKBENCH|FORMULA_AND_SM|STATE_MACHINE_EDGES|MEDIA_ASSETS|TIME_ANCHORS|MODULE_INTERFACES)$/.test(key))continue
  if(state.schema?.[key])schema[key]=state.schema[key]
 }
 for(const t of extensions){
  const active=state.schema?.[t.id]
  if(active?.worldline_pack===t.worldline_pack&&active?.worldline_form===t.worldline_form){
   schema[t.id]={...active,fields:t.fields.map(f=>{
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
  // Preserve source row numbers before excluding the program's owner slots.
  const fields=raw.worldline_pack?t.fields.filter(f=>!['owner_ref','row_uuid'].includes(f.key)):t.fields
  return {id:t.id,title:t.label,owner,extra:!builtins.has(t.id),pack:raw.worldline_pack,...raw.worldline_pack?{maxRecords:24}:{},local:raw.worldline_form,fields:fields.map(f=>({
   row:f.row,key:f.key,label:f.label,type:f.type,ref:f.ref,required:!!f.required,
   options:f.type==='ENUM'?(f.enum||f.options):undefined,hint:f.fill_hint||raw.fields.find(g=>g.key===f.key)?.description||''
  }))}
 }).filter(x=>x.owner==='cells'||x.owner==='archive')
 addGenesisBookForms(forms,bookTables)
 forms.push(historyForm(),...genesisPhoneForms(state.schema||{}))
 const prefs=Object.fromEntries(Object.entries(globalState?.tables?.T_PREF_SCOPES||{}).map(([id,row])=>[id,row.values]))
 const r=tagRegistryFor(state,prefs,[])
 const tags=[...r.tags.values()].filter(t=>publicTagDefinition(t)&&!r.space.isDerived(t.id)).map(tag=>{
  const {id,label,owners}=tag
  const owner=owners?.includes('character')?'character':owners?.includes('relation')?'relation':'world'
  const {category,slot,summary,trigger}=tagForOwner(tag,owner)
  // Search terms and old identifiers belong to the local picker only.
  const aliases=[...new Set([label,...(tag.aliases||[])])].filter(k=>k!==id&&r.space.resolveTag(k)===id)
  return {id,label,category,owners,aliases,slot,summary,trigger,tendency:r.space.direction(id,owner)?.tendency||''}
 })
 const axes=[...r.axes.values()].filter(publicTagDefinition).flatMap(({id,label})=>{
  const group=r.space.position(id,{})
  if(!group)return []
  const ids=Object.keys(group.values)
  const names=Object.fromEntries(ids.flatMap(key=>[key,...r.space.poleAliases(key)].map(name=>[name,r.space.poleLabel(key)])))
  return [{id,label,poles:ids.map(r.space.poleLabel),names}]
 })
 // Author-only text follows the same sheet grammar, but never becomes
 // a media asset or an instruction to synthesize one.
 const media={id:'X_GENESIS_MEDIA_BRIEFS',title:'创世声画文字',owner:'cells',fields:[
  {key:'portrait',label:'立绘 · Anima / English',row:1,type:'LONG_TEXT'},
  {key:'voicePrompt',label:'音色 · English',row:2,type:'LONG_TEXT'}
 ]}
 const result={forms,tags,axes,media}
 registries.set(result,r)
 return result
}

// Read an author's pasted sheet using the same numbered fields and heading
// parser as the archive. Produce candidates only, never arbitrary record ids.
export function readGenesisSheet(raw,forms,rows,scope){
 const seen=new Set(),enabled=new Set(rows.map(r=>r.table))
 const result=Object.create(null)
 let ignored=0
 for(const section of sheetSections(raw)){
  if(scope&&(!scope.some(f=>f.title===section.heading)||seen.has(section.heading)))throw Error('请核对表名与分组序号')
  seen.add(section.heading)
  const group=matrixNewHeading(section.heading)
  const candidates=forms.filter(f=>enabled.has(f.id)&&f.title===(group?.label||section.heading))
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
