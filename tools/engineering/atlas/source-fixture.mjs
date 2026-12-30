// Synthetic world built through the product's own Runtime. Never load a user's save.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=p=>import(pathToFileURL(resolve(root,p)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {matrixRecordVisible,matrixFieldVisible,matrixRecordIndex}=await load('engine/prompt-boundary.mjs')
const {indexedKnowledgeScope}=await load('engine/character-knowledge.mjs')
const {normalizeIdentityName}=await load('engine/object-identity.mjs')
const {characterOriginChanges}=await load('engine/character-identity.mjs')
const api={matrixRecordVisible,matrixFieldVisible,matrixRecordIndex,indexedKnowledgeScope,normalizeIdentityName}
const scope={world_ref:'river',session_ref:'boat',branch_ref:'east',audience:'reader'}
const e=new Runtime(initializeState(JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8')),scope))
const P='T_STATIC_PLACES',O='T_STATIC_ORGANIZATIONS',A='T_STATIC_ITEMS_SKILLS',F='T_STATIC_FACILITIES'
const E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES',L='M_LIST_VALUES',D='T_CHAR_DOSSIER'
const requests=[]
function named(kind,table,id,values,aliases=[]){
 const field=table===E?'instance_aliases':'aliases'
 e.newRecord(table,values,id)
 if(aliases.length){
  const refs=aliases.map((text_value,i)=>e.newRecord(L,{owner_table:table,owner_row_uuid:id,
   owner_field:field,item_type:'text',text_value,value_state:'known',sequence:i+1},id+'-alias-'+i))
  e.set([table,id,field,[]],refs)
 }
 requests.push({kind,id})
}
named('place',P,'east',{name:'东岸'})
named('place',P,'west',{name:'西岸'})
named('place',P,'old',{name:'旧王宫',parent_place_ref:'east'},['王宫','Old Palace'])
named('place',P,'new',{name:'新王宫',parent_place_ref:'west'},['王宫'])
named('organization',O,'guild',{name:'灯会',full_name:'渡口灯会'},['灯社'])
named('asset',A,'key',{name:'铜钥匙'},['宫钥'])
named('facility',F,'gate',{name:'宫门'})
for(const [id,name,place,template] of [['left','左钥','old','key'],['right','右钥','new','key'],['door','南门','old','gate']]){
 const item=template==='key'
 const field=id==='right'?'origin_record_ref':'type_ref'
 named('instance',E,id,{kind:item?'item':'facility',instance_name:name,[field]:id+'-link'},item?['小铜']:[])
 e.set([E,id,'name',[]],name,'derived')
 e.set([E,id,'place_ref',[]],place,'derived')
 e.newRecord(R,{owner_table:E,owner_row_uuid:id,owner_field:field,target_table:item?A:F,
  target_row_uuid:template,reference_kind:'record',resolution_status:'resolved'},id+'-link')
}
e.newRecord(D,{name:'青禾'},'dq')
for(const ch of characterOriginChanges({entityId:'q',dossierId:'dq',originId:'rq'}))
 e.newRecord(ch.tableId,ch.values,ch.recordId)
e.set([E,'q','name',[]],'青禾','derived')

const tables=[P,O,A,F,E,R,L,D,'X_RECORD_META','M_WORLD_TIME','T_STATIC_FACTS','T_DYN_COGNITION']
const pick=rows=>Object.fromEntries(tables.map(k=>[k,rows[k]]))
const sample={schema:pick(e.data.schema),tables:pick(e.data.tables),runtime:{scope}}
export function sourceFixture({full=false}={}){
 return {...structuredClone({state:full?e.data:sample,requests}),scope:{...scope},api:{...api},current:()=>true}
}
