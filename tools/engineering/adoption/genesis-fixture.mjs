// Synthetic author-only fixture. Use a frozen host generation throughout each test.
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const root=resolve(process.env.TISYA_PRODUCT||process.argv[2]||'.','engine')
const load=name=>import(pathToFileURL(resolve(root,name)))
const {initializeState}=await load('materials.mjs')
const {Runtime}=await load('runtime.mjs')
const {digest}=await load('common.mjs')
const {newDraft,registerSheet,confirmCore,revise,review,archive,selectedRows,selectForm}=await load('atelier/genesis.mjs')
const {relationId,assignPerson}=await load('atelier/genesis-cast.mjs')
const {genesisForms}=await load('genesis-forms.mjs')
const {setup}=await load('atelier/studio.js')
const {atlas}=await load('atelier/atlas.mjs')
const {planWorkshop,worldEditions}=await load('workshop-store.mjs')
const {worldCast,castFields}=await load('atlas-transfer.mjs')
const {portableCharacterField}=await load('shared-character-directory.mjs')
const api={worldCast,castFields,portableCharacterField,digest}
const catalog=JSON.parse(readFileSync(resolve(root,'catalog.json'),'utf8'))
const e=new Runtime(initializeState(catalog,{world_ref:'river',session_ref:'session',branch_ref:'main'}))
const forms=genesisForms(e.data).forms
const library=[]
function edition(name,other){
 const draft=registerSheet(newDraft(),forms)
 for(const k of ['plan','anchor','unique','tags'])revise(draft,k,'CANARY-'+k)
 confirmCore(draft)
 const pass=(key,v)=>{revise(draft,key,v);review(draft,key,'pass')}
 pass('name',name)
 pass('voice','轻声')
 pass('true_name','CANARY-TRUE')
 pass('true_name_lock','L3')
 pass('diction','我是ＣＡＮＡＲＹ－ＴＲＵＥ')
 pass('public_identity','CANARY-DUTY')
 pass('height','一米八')
 if(other){
  selectForm(draft,relationId,1)
  assignPerson(draft,0,other)
  pass('cast.2.true_name',other)
  pass('cast.2.diction','快语')
  pass('cast.2.public_identity','CANARY-OTHER')
  const rows=selectedRows(draft)
  for(const [i,value] of [[3,name],[4,other],[5,'同学']])
   pass(rows.find(r=>r.table===relationId&&r.row===i).key,value)
 }
 return archive(draft,library,true)
}
edition('青洲','小满')
edition('白洲','芒种')
edition('青洲')
edition('小满','青洲')
const snapshot={state:e.data,revision:1,contextKey:'workshop'}
const progress={atlas:setup(atlas()),game:{ok:true}}
progress.atlas.genesis={active:'P01',drafts:{},library}
const {patch,version}=planWorkshop(snapshot,null,progress)
for(const {id,fields} of patch.schema)e.registerTable(id,fields)
for(const row of patch.changes)e.newRecord(row.tableId,row.values,row.recordId)
snapshot.revision++
const {book}=worldEditions(snapshot)
// Simulate a privileged mapping recorded by the author for the fixture only.
// Its synthetic revision is independent of the workshop's own save token.
const editions=[
 {revision:1,people:['lead','guest']},
 {revision:2,people:['lead','guest']},
 {revision:1,people:['different']},
 {revision:3,people:['guest','lead']}
]
export function genesisFixture({edition=1,record=1,revision=editions[edition-1].revision,
 personId=editions[edition-1].people[record-1]}={}){
 const selection={contextKey:snapshot.contextKey,version,book,uid:library[edition-1].uid,record}
 const proof={...selection,workId:'ferry',personId,revision,editionDigest:digest(worldCast(snapshot,selection)[0])}
 return {snapshot,selection,api,resolve:()=>structuredClone(proof),current:()=>true,grant:()=>true}
}

// One newly approved edition per save. Retain the original native draft,
// role and map shapes for planWorkshop. No synthetic mapping is injected.
export async function editionFixture(){
 const {stableId}=await load('common.mjs')
 const state={schema:{T_CHAR_DOSSIER:e.data.schema.T_CHAR_DOSSIER},tables:{},
  runtime:{scope:structuredClone(e.data.runtime.scope)}}
 function next(count){
  const value=structuredClone(progress)
  value.atlas.genesis.library=value.atlas.genesis.library.slice(0,count)
  return value
 }
 return {api:{...api,stableId,planWorkshop,worldEditions},snapshot:{contextKey:'workshop',revision:1,state},next}
}
