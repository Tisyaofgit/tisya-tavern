import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {objectArchiveIdentity} from '../engine/object-archive.mjs'
import {createParameterRegistry,registerCatalogParameters} from '../engine/parameter-registry.mjs'
import {bindArchiveVariables,archiveVariablesDataReader,createArchiveVariableReader} from '../engine/archive-variables.mjs'
import {safeDataInspection} from '../inspection-report.js'
const I='T_STATIC_ITEMS_SKILLS',H='T_DYN_HOLDINGS_INVENTORY'
const coord=(key,type,rest)=>({key,type,...rest})
const scope={world_ref:'w',session_ref:'s',branch_ref:'b'}
function setup(){
 const e=new Runtime()
 const base={tables:[{id:I,fields:[]},{id:H,fields:[]}]}
 const catalog=registerCatalogParameters(base,[
  ...[coord('base_value','NUMBER'),coord('tradeable','BOOLEAN'),coord('max_durability','NUMBER')].map(field=>({table_id:I,field})),
  ...[coord('item_ref','REF',{ref:I}),coord('charges','INTEGER',{minimum:0}),coord('durability','NUMBER'),
    coord('mark','ENUM',{enum:['new','used']}),coord('note','TEXT'),coord('flag','BOOLEAN'),coord('fixed','INTEGER',{editable:false})]
    .map(field=>({table_id:H,field}))])
 const {tables,...meta}=catalog
 for(const t of tables)e.registerTable(t.id,t.fields)
 e.data.runtime.scope={...scope};e.data.definition_meta=meta
 e.newRecord(I,{base_value:12,tradeable:false,max_durability:5},'pass')
 e.newRecord(I,{base_value:12,tradeable:false,max_durability:5},'copy')
 for(const id of ['a','b','z'])e.newRecord(H,{item_ref:id==='z'?'copy':'pass',charges:id==='a'?2:0,
  durability:2.5,flag:false,note:'CANARY_NOTE',mark:'new'},id)
 const parameters=createParameterRegistry(e.data),object={table:I,record:'pass'}
 const area={...scope,scenario:'practice',instance:'pass',archive:objectArchiveIdentity(e.data,I,'pass').archive_id}
 const f={...area,actor:'operator',purpose:'verify',epoch:'1',now:0}
 const auth={allowed:true,revoked:false,adopt:true,flags:{read:true,edit:true},tag:{'desk.valid':3},pole:{通透:60}}
 const field=(key,record,name,extra={})=>{
  const item=record==='pass',write={all:[{flag:'edit'},{tag:'desk.valid',min:3},{pole:'通透',min:60}]}
  return {key,record,parameter:parameters.forField(item?I:H,name).parameter_key,read:{flag:'read'},...item?{}:{write},...extra}
 }
 const variables=[field('price','pass','base_value'),field('sale','pass','tradeable'),
  ...['a','b'].map(id=>field(id,id,'charges',{measure:'visits',max:2})),
  ...['durability','flag','note','mark'].map(k=>field(k,'a',k))]
 const cfg={scope:area,object,parameters,variables,frame:()=>({...f,state:e.data,revision:e.data.runtime.revision}),
  access:(key,v)=>({...v,key,...auth})}
 const start=()=>bindArchiveVariables(cfg),view=start()
 const next=(key,value,unit='visits')=>view.propose(key,{value,unit})
 return {e,cfg,view,auth,f,field,start,next,row:e.data.tables[H].a}
}
test('R01 resolves one registered parameter on two records, with no copy of the definition',()=>{
 const {e,view,next}=setup(),before=structuredClone(e.data)
 assert.equal(view.get('price').layer,'definition');assert.equal(view.get('sale').value,false)
 assert.equal(view.get('a').value,2);assert.equal(view.get('b').value,0)
 assert.equal(view.propose('price',{value:30}),null)
 const q=next('a',1)
 assert.deepEqual(q.change,{tableId:H,recordId:'a',values:{charges:1}})
 assert.deepEqual(e.data,before)
 q.assertCurrent()
 e.transaction('op',q.change,()=>{e.set([H,'a','charges',[]],1);return {}})
 assert.equal(view.get('a').value,1);assert.equal(view.get('b').value,0)
 assert.deepEqual(e.data.tables[I],before.tables[I]);assert.deepEqual(e.data.tables[H].b,before.tables[H].b)
 assert.throws(q.assertCurrent,{code:'ARCHIVE_VARIABLE_STALE'})
})
test('R01 exact typed values, approved unit, local and owner limits',()=>{
 const {view,next}=setup()
 for(const x of [-1,3,NaN,Infinity,0.5,'1',true,null,{},undefined])assert.equal(next('a',x),null)
 assert(next('a',0));assert(next('b',2));assert(!next('a',1,'hours'))
 assert(!view.propose('a',{value:1}));assert(!view.propose('a',{unit:'visits',value:1,record:'b'}))
 assert.equal(view.get('flag').value,false)
 for(const [key,valid,bad]of [['durability',4.5,5.1],['flag',true,'true'],['mark','used','lost'],['note','New','?']]){
  assert(view.propose(key,{value:valid}),key);assert(!view.propose(key,{value:bad}),key)
 }
})
test('R01 unknown is distinct from zero; inaccessible rows never return even a status',()=>{
 const {row,view,next}=setup()
 for(const state of ['unset','unknown','none','not_applicable','cleared']){
  row.states.charges=state;row.values.charges=null
  assert.deepEqual(view.get('a'),{key:'a',layer:'instance',status:state,unit:'visits',writable:false})
  assert.equal(next('a',1),null)
 }
 row.values.lock_level='L2';assert(!view.get('a'));assert.equal(view.get('b').value,0)
})
test('R01 wrong object, ended holding, locked field, definition drift, formula and alias are never writable',()=>{
 for(const change of [
  a=>a.row.values.item_ref='copy',a=>a.row.values.holding_end=1,a=>a.row.states.charges='derived',
  a=>a.row.formulas={charges:'1'},a=>a.e.spec(H,'charges').type='TEXT',
  a=>a.e.spec(H,'charges').lock_level='L3',a=>a.e.spec(H,'charges').editable=false,
  a=>a.e.spec(H,'charges').alias_of='other',a=>a.e.data.runtime.scope.branch_ref='other',
  a=>a.e.data.tables[I].pass.metadata={sourceDefinition:{book:'book',uid:9,definitionId:'x'}}
 ]){
  const a=setup();change(a);assert(!a.next('a',1))
 }
})
test('R01 reader, authority and conditions are rechecked before accepting a proposal',()=>{
 for(const change of [a=>a.auth.adopt=false,a=>a.auth.revoked=true,a=>a.auth.flags.edit=false,
  a=>a.auth.tag['desk.valid']=2,a=>delete a.auth.pole.通透,a=>a.f.epoch='two',a=>a.f.actor='other',
  a=>a.f.purpose='other',a=>a.row.values.charges=0,a=>a.f.now++]) {
  const a=setup(),q=a.next('a',1)
  change(a);assert.throws(q.assertCurrent,{code:'ARCHIVE_VARIABLE_STALE'})
 }
 const a=setup();a.auth.flags.read=false;assert.deepEqual(a.view.list(),[])
 a.cfg.access=(k,f)=>({...f,key:k,...a.auth,flags:{read:true},actor:'wrong'})
 assert.deepEqual(a.start().list(),[])
 a.cfg.access=(k,f)=>{a.f.epoch+='x';return {...f,key:k,...a.auth,flags:{read:true}}}
 assert.deepEqual(a.start().list(),[])
})
test('R01 malformed contracts and duplicate variables fail at binding, foreign rows remain absent',()=>{
 const {cfg,start,field}=setup()
 for(const item of [field('alt','a','charges'),field('bad','pass','base_value',{write:{flag:'edit'}}),
  field('unknown','a','charges',{parameter:'missing'}),field('wrong','a','fixed'),
  field('inverse','new','charges',{min:2,max:1}),field('err','new','charges',{default:0})]){
  cfg.variables.push(item);assert.throws(start,{code:'ARCHIVE_VARIABLE_RULE'});cfg.variables.pop()
 }
 cfg.variables.push(field('foreign','z','charges'));assert(!start().get('foreign'))
})
test('R01 counts only the visible projection, diagnostic stages never include private data',async()=>{
 const {view,e,auth}=setup(),before=structuredClone(e.data)
 const run=async v=>safeDataInspection(await archiveVariablesDataReader(v)()).archiveVariables
 const out=await run(view)
 assert.deepEqual(out,{stage:'available',code:'ARCHIVE_VARIABLES_AVAILABLE',visible:8,known:8,writable:6})
 auth.allowed=false;assert.equal((await run(view)).stage,'empty')
 assert.equal((await run({list:()=>{throw Error('CANARY')}})).stage,'error')
 for(const stage of ['collecting','timeout','unavailable','CANARY']){
  const report=safeDataInspection({archiveVariables:{stage,code:'CANARY',leak:'CANARY',known:'CANARY'}})
  assert(!JSON.stringify(report).includes('CANARY'))
 }
 assert.deepEqual(e.data,before)
})
test('R01 changed registration or a moved field fails closed without rescanning unrelated parameters',()=>{
 const {e,view,next}=setup(),old=next('a',1),meta=e.data.definition_meta
 const def=meta.parameter_definitions.find(x=>x.current_field_ref.field_key==='charges')
 def.effective_read_only=true
 assert(!next('a',1));assert.throws(old.assertCurrent,{code:'ARCHIVE_VARIABLE_STALE'})
 assert.equal(view.get('price').value,12)
 def.effective_read_only=false
 assert(next('a',1))
 meta.parameter_bindings.reverse()
 assert(!next('a',1))
})
test('R01 late panel reads, revoked authority and disposal cannot replace a fresh projection',async()=>{
 const {e,cfg,f,auth}=setup()
 let context='CHAT_CANARY',release
 const waiting=[]
 const service=createArchiveVariableReader(select=>new Promise(ok=>waiting.push(()=>ok(select({state:e.data})))),()=>context)
 const page=service.open(cfg),read=()=>{const promise=page.read('note');release=waiting.shift();return promise}
 const pending=read(),old=release
 assert.equal(service.report().stage,'collecting')
 const fresh=read();release()
 assert.equal((await fresh)[0].value,'CANARY_NOTE')
 assert(!JSON.stringify(service.report()).includes('CANARY'))
 old();assert.deepEqual(await pending,[]);assert.equal(service.report().stage,'available')
 const changed=read();f.epoch='other';release();assert.deepEqual(await changed,[])
 const revoked=read();release();auth.revoked=true;f.epoch='yet';assert.deepEqual(await revoked,[])
 const left=read();context='elsewhere';release();assert.deepEqual(await left,[])
 assert.deepEqual(service.report(),{stage:'empty'});assert.deepEqual(await page.read(),[])
 context='CHAT_CANARY'
 const disposed=read();page.close();release();assert.deepEqual(await disposed,[])
 assert.deepEqual(service.report(),{stage:'empty'})
})
test('R01 visibility reuses only this read and retains every conflicting or malformed metadata row',()=>{
 const {e,view}=setup()
 const meta=branch=>({values:{table_id:H,record_id:'a',scope_branch_id:branch},
  states:{table_id:'known',record_id:'known',scope_branch_id:'known'}})
 const rows={first:meta('foreign'),last:meta('b')}
 let scans=0
 e.data.tables.X_RECORD_META=new Proxy(rows,{ownKeys(o){scans++;return Reflect.ownKeys(o)}})
 const list=view.list()
 assert(!list.some(x=>x.key==='a'));assert(list.some(x=>x.key==='b'))
 assert(scans<=2)
 rows.first=meta('b')
 assert.equal(view.get('a').value,2)
 rows.first.states.table_id='unknown'
 assert.equal(view.get('a'),null)
 delete rows.first
 assert.equal(view.get('a').value,2)
})

function historyPage(){
 const a=setup(),{e,cfg,auth}=a,past=structuredClone(e.data)
 const point=Object.freeze({uid:'PRIVATE_UID',hash:'SECRET_HASH',snapshotId:'PRIVATE_SNAPSHOT',revision:1})
 past.runtime.revision=1;e.data.runtime.revision=2
 e.data.tables[H].a.values.charges=0
 const rights={past:true,revoke:false,wrong:false,access:true},dispatch={after:()=>{}}
 const select=async fn=>{
  const result=fn({state:e.data,past:{state:past,point}})
  dispatch.after()
  return result
 }
 const history={when:{flag:'past'},access:(key,v,at)=>({...v,key,allowed:rights.access,revoked:rights.revoke,
  snapshotId:rights.wrong?'other':at.snapshotId,adopt:true,flags:{read:true,edit:true,past:rights.past}})}
 const service=createArchiveVariableReader(select,()=>'PRIVATE_OWNER',(_loc,fn)=>select(fn))
 const page=service.open({...cfg,history})
 return {...a,past,point,rights,dispatch,history,service,page,read:key=>page.readAt({uid:point.uid,hash:point.hash},key)}
}
test('R08 old values are opt-in and read-only; exact zero and false survive, grants bind the accepted edition',async()=>{
 const {cfg,service,page,rights,read,past,e}=historyPage()
 assert.equal(service.open(cfg).readAt,undefined)
 const before=JSON.stringify([e.data,past])
 const old=await read()
 assert.equal(old.find(x=>x.key==='a').value,2)
 assert.equal(old.find(x=>x.key==='b').value,0)
 assert.equal(old.find(x=>x.key==='flag').value,false)
 assert(old.every(x=>x.writable===false))
 assert.equal(page.propose,undefined)
 assert.equal(JSON.stringify([e.data,past]),before)
 assert.equal((await page.read('a'))[0].value,0)
 for(const patch of [{wrong:true},{revoke:true},{access:false},{past:false}]){
  Object.assign(rights,{past:true,revoke:false,wrong:false,access:true},patch)
  assert.deepEqual(await read(),[])
 }
})
test('R08 withdrawal after selection cannot reveal values even when the viewer epoch is unchanged',async()=>{
 const {page,read,dispatch,rights,auth,service}=historyPage()
 dispatch.after=()=>{auth.revoked=true}
 assert.deepEqual(await page.read('note'),[])
 auth.revoked=false
 assert.deepEqual(await read('note'),[])
 auth.revoked=false
 dispatch.after=()=>{rights.past=false}
 assert.deepEqual(await read('note'),[])
 assert.equal(service.report().visible,0)
 dispatch.after=()=>{auth.adopt=false}
 assert.equal((await page.read('a'))[0].writable,false)
})
test('R08 both sides enforce owner, world, branch, field and definition checks; unknown never borrows a live value',async()=>{
 const {read,past,e,auth}=historyPage()
 for(const state of [e.data,past]){
  for(const key of ['world_ref','session_ref','branch_ref']){
   const before=state.runtime.scope[key];state.runtime.scope[key]='other'
   assert.deepEqual(await read('a'),[]);state.runtime.scope[key]=before
  }
  const row=state.tables[H].a
  row.values.item_ref='copy';assert.deepEqual(await read('a'),[]);row.values.item_ref='pass'
  row.values.lock_level='L3';assert.deepEqual(await read('a'),[]);delete row.values.lock_level
 }
 auth.flags.read=false;assert.deepEqual(await read(),[]);auth.flags.read=true
 const old=past.tables[H].a
 old.states.charges='unknown';delete old.values.charges
 const [cell]=await read('a')
 assert.equal(cell.status,'unknown');assert(!Object.hasOwn(cell,'value'))
 past.definition_meta.parameter_bindings=[]
 assert.deepEqual(await read(),[])
})
test('R08 one generation covers live and past reads, actor changes and closure',async()=>{
 const {e,past,point,history,cfg,f}=historyPage()
 const waiting=[]
 const select=fn=>new Promise(ok=>waiting.push(()=>ok(fn({state:e.data,past:{state:past,point}}))))
 const api=createArchiveVariableReader(select,()=>'same',(_,fn)=>select(fn))
 const page=api.open({...cfg,history})
 const old=page.readAt({},'a'),late=waiting.shift()
 const next=page.read('a');waiting.shift()()
 assert.equal((await next)[0].value,0)
 late();assert.deepEqual(await old,[]);assert.equal(api.report().historical,undefined)
 const switched=page.readAt({},'note');f.actor='other';waiting.shift()()
 assert.deepEqual(await switched,[])
 const gone=page.readAt({},'note');page.close();waiting.shift()()
 assert.deepEqual(await gone,[]);assert.deepEqual(api.report(),{stage:'empty'})
})
test('R08 history diagnostics expose only counts and stages without fields, text, raw anchors or writable values',async()=>{
 const {service,read}=historyPage()
 await read('note')
 const report=safeDataInspection({archiveVariables:{...service.report(),raw:'PRIVATE',writable:56}})
 assert.deepEqual(report.archiveHistory,{stage:'available',code:'ARCHIVE_HISTORY_AVAILABLE',known:1,visible:1,writable:0})
 assert(!JSON.stringify(report).includes('PRIVATE'))
 assert(!JSON.stringify(report).includes('CANARY'))
 for(const stage of ['empty','unavailable','timeout','error','collecting']){
  const r=safeDataInspection({archiveVariables:{stage,historical:true}})
  assert.equal(r.archiveHistory.stage,stage)
 }
})
