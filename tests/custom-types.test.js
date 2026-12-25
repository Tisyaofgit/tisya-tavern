import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {compileCustomType,openCustomType,customTypeDiagnostics,customTypeDataReader} from '../engine/custom-types.mjs'
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const no=(r,code)=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
const throws=(f,code)=>assert.throws(f,{code})
const field=(id,kind,visibility,opts={})=>({id,label:id,kind,visibility,required:true,...opts})
const c={id:'local',title:'PRIVATE-TYPE',version:1,ownerField:'author',uniqueBy:['origin'],fields:[
 field('author','reference','public',{target:'person'}),field('origin','reference','owner',{target:'event'}),
 field('message','text','use'),field('hidden','text','owner'),field('count','integer','owner',{min:0,max:2}),
 field('channel','choice','public',{values:['left','right']}),field('marked','boolean','public',{required:false})],
 actions:[{id:'seal',label:'Seal',verb:'finalize'},{id:'deliver',label:'Deliver',verb:'use',channel:'channel',meter:'count'},{id:'lock',label:'Lock',verb:'archive'}]}
const draft=(author='a',extra={})=>({action:'create',title:'Twin',values:{author,origin:'event-A',message:'text-only',hidden:'PRIVATE-NOTE',count:2,channel:'left',...extra}})
const v2={...c,version:2,fields:[...c.fields,field('newflag','boolean','owner')]}
const cmd=(ref,id='seal',extra={})=>({action:'act',ref,id,...extra})
const use=(ref,channel='left')=>cmd(ref,'deliver',{channel})
const allow={authorize:x=>['register','retire'].includes(x.action)?x.actor==='host':x.actor!=='outsider',
 resolve:x=>x.target==='person'?['a','b'].includes(x.ref):['event-A','event-B'].includes(x.ref)}
function setup({data,def=c,bindings=allow}={}){
 const e=new Runtime(data)
 if(!data){
  e.data.runtime.scope={world_ref:'world',session_ref:'s',branch_ref:'one'}
  e.data.runtime.calendar={hour:4,minute:0}
 }
 const spec=compileCustomType(def),api=spec.bind(e,bindings)
 const rev=()=>e.data.runtime.revision
 const send=(v,actor='a',revision=rev(),op='operation-'+revision)=>api.execute(op,revision,actor,{proof:'PRIVATE-OK',...v})
 const act=(...args)=>ok(send(...args))
 const reg={action:'register',approve:spec.preview.signature}
 const start=()=>act(reg,'host')
 return {e,api,rev,send,act,reg,start}
}
test('preview is inert; registration requires approved signature and authorized principal',()=>{
 const {api,e,start,send,reg}=setup()
 assert.equal(api.state(),'unregistered');assert(!e.data.schema.X_TYPE_HEADS)
 no(send(reg),'TYPE_DENIED');no(send({...reg,approve:'other'},'host'),'TYPE_APPROVAL')
 assert(!e.data.schema.X_TYPE_HEADS);start();assert.equal(api.state(),'active')
 no(send(reg,'host'),'TYPE_ORDER');no(send({action:'retire'}),'TYPE_DENIED')
})
test('strict field types, mandatory references and owner, unknown fields refused before write',()=>{
 const {start,send,e,act}=setup();start();const before=JSON.stringify(e.data.tables)
 for(const x of [{count:'1'},{count:2.5},{count:3},{count:-1},{message:''},{marked:1},{channel:'unknown'}])no(send(draft('a',x)),'TYPE_VALUE')
 no(send(draft('a',{origin:'missing'})),'TYPE_REFERENCE')
 no(send(draft('b')),'TYPE_OWNER');no(send(draft('a',{force:true})),'TYPE_FIELDS')
 const x=draft();delete x.values.hidden;no(send(x),'TYPE_REQUIRED')
 assert.equal(before,JSON.stringify(e.data.tables));act(draft('a',{marked:false}))
})
test('ambiguous titles never select an instance or reset a consumed allowance',()=>{
 const {api,act,send,start}=setup();start()
 const a=act(draft()).ref,b=act(draft('b'),'b').ref,d=act(draft('a',{origin:'event-B'})).ref
 assert.deepEqual(api.lookup('a','Ｔｗｉｎ'),[a,d]);assert.deepEqual(api.lookup('b','Twin'),[b])
 no(send(cmd('Twin')),'TYPE_LINK');no(send(cmd(a),'b'),'TYPE_OWNER')
 act(cmd(a));act(use(a));no(send({...draft(),title:'Alias'}),'TYPE_EXISTS')
 assert.equal(api.inspect('a',a).remaining.count,1);assert.equal(api.inspect('b',b).status,'draft')
})
test('projection controls draft, released content, public view and audit separately',()=>{
 const {start,api,act}=setup();start();const ref=act(draft()).ref
 throws(()=>api.inspect('b',ref),'TYPE_DENIED');act(cmd(ref))
 const view=api.inspect('b',ref)
 assert.deepEqual(view.fields.map(x=>x.id),['author','channel']);assert(!('remaining'in view))
 assert.deepEqual(act(use(ref)).released,{author:'a',channel:'left',message:'text-only'})
 throws(()=>api.trace('b',ref,1),'TYPE_OWNER');throws(()=>api.inspect('outsider',ref),'TYPE_DENIED')
 assert.equal(api.trace('a',ref,3).after,1)
})
test('finalized data immutable, exact replay and collision, stale revision, wrong channel and exhaustion',()=>{
 const {start,api,act,send,rev}=setup();start();const ref=act(draft()).ref
 no(send(use(ref)),'TYPE_STATE');act(cmd(ref));no(send(cmd(ref)),'TYPE_STATE')
 const saved=api.inspect('a',ref),r=rev()
 no(send(use(ref,'right')),'TYPE_CHANNEL');act(use(ref))
 assert.equal(send(use(ref),'a',r).status,'REPLAY')
 throws(()=>send(use(ref,'right'),'a',r),'OPERATION_CONFLICT')
 no(send(use(ref),'a',r,'stale'),'TYPE_STALE');act(use(ref));no(send(use(ref)),'TYPE_EMPTY')
 assert.deepEqual(api.inspect('a',ref).fields,saved.fields);assert.equal(api.inspect('a',ref).sequence,4)
})
test('archiving one instance leaves the rest operable, retirement closes all writes without deleting editions',()=>{
 const {start,api,act,send}=setup();start()
 const r=act(draft()).ref,t=act(draft('b'),'b').ref
 act(cmd(r));act(cmd(t),'b');act(cmd(r,'lock'));no(send(use(r)),'TYPE_STATE');act(use(t),'b')
 const before=api.inspect('b',t);act({action:'retire'},'host')
 for(const v of [draft(),cmd(r),use(t),cmd(r,'lock')])no(send(v),'TYPE_INACTIVE')
 assert.deepEqual(api.inspect('b',t),{...before,active:false})
})
test('explicit successor requires retirement, old definition reopens after new required column, no backfill',()=>{
 const a=setup();a.start();const r=a.act(draft()).ref;a.act(cmd(r))
 const b=setup({data:structuredClone(a.e.data),def:v2});no(b.send(b.reg,'host'),'TYPE_ORDER')
 a.act({action:'retire'},'host')
 const next=setup({data:a.e.data,def:v2});next.start()
 no(next.send(draft()),'TYPE_REQUIRED');const t=next.act(draft('a',{newflag:false})).ref;assert.notEqual(r,t)
 throws(()=>next.api.inspect('a',r),'TYPE_LINK')
 const old=openCustomType(new Runtime(next.e.data),'local',1,allow)
 assert.equal(old.state(),'retired');assert(!old.inspect('a',r).fields.some(f=>f.id==='newflag'))
 throws(()=>setup({data:next.e.data,def:{...c,title:'changed'}}),'TYPE_VERSION')
})
test('stale authority or revoked evidence blocks use, history remains readable',()=>{
 let valid=true
 const {start,act,api,send}=setup({bindings:{...allow,resolve:x=>valid&&allow.resolve(x)}})
 start();const r=act(draft()).ref;act(cmd(r));valid=false
 no(send(use(r)),'TYPE_REFERENCE');assert.equal(api.inspect('a',r).remaining.count,2)
})
test('scope changes block access, wrong world cannot open a definition',()=>{
 const {e,api,start,act}=setup();start();const r=act(draft()).ref
 for(const field of ['world_ref','branch_ref','session_ref']){
  const x=e.data.runtime.scope[field];e.data.runtime.scope[field]='other'
  throws(()=>api.inspect('a',r),'TYPE_SCOPE');throws(()=>openCustomType(e,'local',1,allow),'TYPE_MISSING')
  e.data.runtime.scope[field]=x
 }
})
test('reject undeclared effects, executable commands, reserved names and invalid meter',()=>{
 for(const d of [{...c,effects:[]},{...c,fields:[...c.fields,c.fields[0]]},{...c,fields:[field('constructor','text','public')]},
  {...c,actions:[c.actions[0],{...c.actions[1],meter:'author'}]},{...c,actions:[{...c.actions[0],verb:'script'}]}])
  assert.throws(()=>compileCustomType(d))
 const {start,act,send}=setup();start();const ref=act(draft()).ref
 no(send({...cmd(ref),effect:'run'}),'TYPE_FIELDS');no(send(cmd(ref,'other')),'TYPE_ACTION')
})
test('write failure after recording use rolls back audit, revision and allowance',()=>{
 const {start,act,e,rev,send,api}=setup();start();const ref=act(draft()).ref;act(cmd(ref))
 const old=e.set,prior=JSON.stringify(e.data.tables),n=rev()
 e.set=function(p,...args){if(p[0]==='X_TYPE_INSTANCES')throw Object.assign(new Error('stop'),{code:'STOP'});return old.call(this,p,...args)}
 assert.equal(send(use(ref)).status,'FAILED');e.set=old
 assert.equal(prior,JSON.stringify(e.data.tables));assert.equal(n,rev());assert.equal(api.inspect('a',ref).remaining.count,2)
 act(use(ref));assert.equal(api.trace('a',ref,3).after,1)
})
test('combined inspection reveals counts only and changes no business state',async()=>{
 const {start,act,e}=setup()
 assert.equal(customTypeDiagnostics(e.data).stage,'empty');assert.equal(customTypeDiagnostics(null).stage,'error')
 start();const ref=act(draft()).ref;act(cmd(ref));const before=JSON.stringify(e.data)
 const report=await customTypeDataReader(e,async()=>({prior:true}))()
 assert.equal(report.customTypes.finalized,1);assert(report.prior)
 assert(!JSON.stringify(report).includes('PRIVATE'));assert(!JSON.stringify(report).includes(ref));assert.equal(before,JSON.stringify(e.data))
})
test('same occasion under another operation cannot release twice, only actual recipient can check a receipt',()=>{
 const def={...c,actions:c.actions.map(a=>a.verb==='use'?{...a,oncePerOccasion:true}:a)}
 const attestUse=x=>{
  assert.deepEqual(Object.keys(x.values),['author','channel'])
  return x.proof==='unapproved'?false:{recipient:'coach',occasion:'class1'}
 }
 const {start,act,api,send,e,rev}=setup({def,bindings:{...allow,attestUse}})
 start();no(send(draft('a',{count:0})),'TYPE_EMPTY')
 const ref=act(draft()).ref;act(cmd(ref))
 no(send({...use(ref),proof:'unapproved'}),'TYPE_PERMIT')
 const before=rev();assert.equal(act(use(ref)).released.message,'text-only')
 const repeat=send(use(ref),'a',before)
 assert.equal(repeat.status,'REPLAY');assert(!JSON.stringify(repeat).includes('text-only'))
 assert(!JSON.stringify(e.data.runtime.receipts).includes('text-only'))
 no(send(use(ref)),'TYPE_USED');assert.equal(api.inspect('a',ref).remaining.count,1)
 act({action:'retire'},'host');assert.equal(api.receipt('coach',ref,'class1').sequence,3)
 throws(()=>api.receipt('other',ref,'class1'),'TYPE_PERMIT')
 assert(!JSON.stringify(api.receipt('coach',ref,'class1')).includes('PRIVATE'))
})
test('many instances touch one object, one edition and indexed evidence only',()=>{
 const {start,act,api,e}=setup();start()
 const ref=act(draft()).ref;act(cmd(ref))
 const rows=e.rows('X_TYPE_INSTANCES'),before=structuredClone(rows[ref]),original=e.data.tables.X_TYPE_INSTANCES
 const cold=Object.fromEntries(Array.from({length:5000},(_,i)=>['cold'+i,before]))
 e.data.tables.X_TYPE_INSTANCES=new Proxy({...cold,...original},{ownKeys(){throw new Error('unexpected scan')}})
 assert.equal(api.inspect('a',ref).title,'Twin');assert.deepEqual(api.lookup('a','Twin'),[ref]);assert.equal(api.trace('a',ref,2).verb,'finalize')
 e.data.tables.X_TYPE_INSTANCES=original
})
