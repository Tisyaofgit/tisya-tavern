import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sourceProof,sourceDecision,sourcePlan} from './source.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=p=>import(pathToFileURL(resolve(root,p)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {digest}=await load('engine/common.mjs')
const {objectArchiveIdentity}=await load('engine/object-archive.mjs')
const {matrixRecordIndex,matrixRecordVisible,programOwnedTable}=await load('engine/prompt-boundary.mjs')
const {createBookGateway,MATRIX_DEFINITION_FORMAT}=await load('tables/books.js')
const api={objectArchiveIdentity,matrixRecordIndex,matrixRecordVisible,programOwnedTable}
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const O='T_STATIC_ORGANIZATIONS'
const change=recordId=>({tableId:O,recordId,values:{name:'灯会'}})
const document=async({book='月湾',uid=4,name='灯会',id='moon',revision=1,changes=[change('east')]}={})=>{
 const d={format:MATRIX_DEFINITION_FORMAT,kind:'world',name:'港口',id,revision,matrix:{changes}}
 const entry={uid,name,content:JSON.stringify(d)}
 return createBookGateway(()=>({getWorldbook:async()=>[entry]})).readSource({book,uid})
}
const proof=async options=>sourceProof(await document(options),digest)
const first=await proof()
const initial=initializeState(catalog,{})
const pickTables=rows=>Object.fromEntries([O,'X_RECORD_META'].map(k=>[k,rows[k]??{}]))
function setup(world_ref='river'){
 const scope={owner_ref:'host',world_ref,session_ref:'boat',branch_ref:'east',audience:'author'}
 const e=new Runtime({schema:pickTables(initial.schema),tables:pickTables(initial.tables),runtime:{scope}})
 const state=e.data
 const args={state,scope,api,current:()=>true}
 function add(source=first){
  e.newRecord(O,{name:'灯会'},'east')
  const {records,...ref}=source
  e.record(O,'east').metadata.sourceDefinition=ref
 }
 const pick=(source=first,extra={})=>sourceDecision({...args,source,tableId:O,recordId:'east',...extra})
 return {e,args,pick,add}
}

test('bound gateway evidence contains record coordinates only and rejects drift',async()=>{
 const doc=await document()
 assert.deepEqual(first.records,[{tableId:O,recordId:'east'}])
 assert.equal(JSON.stringify(first).includes('灯会'),false)
 doc.definition.matrix.changes[0].recordId='west'
 assert.equal(sourceProof(doc,digest),null)
 assert.equal(await proof({changes:[change('east'),change('east')]}),null)
 assert.equal(sourceProof({...await document(),digest:'stale'},digest),null)
})

test('same name is no claim, exact origin survives local rename and title edits',async()=>{
 const {pick,add,e}=setup()
 assert.deepEqual(pick(),{status:'create'})
 add()
 assert.deepEqual(pick(),{status:'reuse'})
 assert.deepEqual(pick(await proof({changes:[change('west')],uid:6}),{recordId:'west'}),{status:'create'})
 assert.deepEqual(pick(first,{recordId:'west'}),{status:'review'})
 e.set([O,'east','name',[]],'改名')
 assert.deepEqual(pick(await proof({uid:'4',name:'编辑了书目标题'})),{status:'reuse'})
})

test('different books, entries, definitions, revisions and silent content changes never overwrite',async()=>{
 const {pick,add}=setup()
 add()
 for(const options of [{book:'雾湾'},{uid:5},{id:'sun'},{revision:2},
  {changes:[{...change('east'),values:{name:'改写'}}]}]){
  assert.deepEqual(pick(await proof(options)),{status:'review'})
 }
})

test('unattributed row and removed coordinate cannot inherit detached receipts',()=>{
 const {pick,add,e,args}=setup()
 add()
 args.state.runtime.receipts.old={result:{source:{sourceArchives:[first]}}}
 delete e.record(O,'east').metadata.sourceDefinition
 assert.deepEqual(pick(),{status:'review'})
 e.removeRecord(O,'east')
 assert.deepEqual(pick(),{status:'review'})
 assert.deepEqual(pick(null),{status:'review'})
})

test('an owner may open an unbound session, never read a different branch or anonymous session',()=>{
 const {args,pick,add}=setup(null)
 assert.deepEqual(pick(),{status:'create'})
 add()
 assert.deepEqual(pick(),{status:'reuse'})
 for(const patch of [{branch_ref:'west'},{audience:'reader'},{owner_ref:'other'}]){
  assert.deepEqual(pick(first,{scope:{...args.scope,...patch}}),{status:'unavailable'})
 }
 args.state.runtime.scope.branch_ref='west'
 args.scope.branch_ref='west'
 assert.deepEqual(pick(),{status:'unavailable'})
 delete args.state.runtime.scope.owner_ref
 delete args.scope.owner_ref
 assert.deepEqual(pick(),{status:'unavailable'})
})

test('one index per batch, no partial proposals on disputed or outdated sources',async()=>{
 const {args,add}=setup()
 add()
 const second=await proof({uid:5,changes:[change('west')]})
 let indexes=0
 args.api={...api,matrixRecordIndex:s=>{indexes++;return matrixRecordIndex(s)}}
 const plan=(...sources)=>sourcePlan({...args,sources})
 assert.deepEqual(plan(first,second),{status:'ready',items:[
  {tableId:O,recordId:'east',status:'reuse'},{tableId:O,recordId:'west',status:'create'}]})
 assert.equal(indexes,1)
 assert.deepEqual(plan(second,await proof({revision:2})),{status:'review'})
 assert.deepEqual(plan(first,await proof({uid:6})),{status:'review'})
 assert.deepEqual(plan(first,first),{status:'review'})
 let current=true
 args.current=()=>{const previous=current;current=false;return previous}
 assert.deepEqual(plan(first,second),{status:'unavailable'})
})

test('internal tables and unscoped rows cannot be source targets',async()=>{
 const {args,pick,add}=setup()
 const tableId='X_RECORD_META'
 assert.deepEqual(pick(await proof({changes:[{...change('east'),tableId}]}),{tableId}),{status:'review'})
 add()
 args.state.tables.X_RECORD_META={}
 assert.deepEqual(pick(),{status:'unavailable'})
})
test('a renumbered definition cannot mint a new object, including after removal with a live receipt',async()=>{
 const {pick,add,args,e}=setup()
 add()
 const moved=await proof({changes:[change('new-id')],revision:2})
 const target={recordId:'new-id'}
 assert.deepEqual(pick(moved,target),{status:'review'})
 assert.deepEqual(pick(await proof({changes:[change('new-id')]}),target),{status:'review'})
 args.state.runtime.receipts.native={result:{source:{sourceArchives:[first]}}}
 e.removeRecord(O,'east')
 assert.deepEqual(pick(moved,target),{status:'review'})
 assert.deepEqual(pick(await proof({changes:[change('new-id')],uid:99}),target),{status:'create'})
})
