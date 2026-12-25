import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {bindKnowledge,knowledgeDataReader,knowledgeDiagnostics} from '../engine/knowledge-evidence.mjs'
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const no=(r,code)=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
const source=key=>({action:'original',key})
const withdrawal=key=>({action:'withdraw',key,reason:'PRIVATE-REASON'})
const secret='PRIVATE-SOURCE'
function setup(data){
 const e=new Runtime(data)
 if(!data){
  e.data.runtime.scope={world_ref:'w',session_ref:'s',branch_ref:'b'}
  e.data.runtime.calendar={hour:5,minute:50}
 }
 const rev=()=>e.data.runtime.revision
 const blocked=new Set()
 const cfg={id:'demo',authorize:({actor,ref})=>actor==='editor'&&!blocked.has(ref),
  capture:({key})=>({origin:key==='alias'?'a':key,title:'PRIVATE-TITLE',body:key==='a'?'🎫'+secret:'evidence-'+key,
   ...(key==='timed'?{until:e.clock().ordinal()+5}:{})})}
 const api=bindKnowledge(e,cfg),r=api.ref
 const send=(v,n=rev(),op='op'+n,actor='editor')=>api.execute(op,n,actor,{proof:'PRIVATE-PROOF',...v})
 const act=(...args)=>ok(send(...args))
 const view=(...keys)=>api.inspect('editor',keys.map(r))
 const get=k=>view(k)[0]
 const copy=(key,parent)=>({key,action:'copy',parent:r(parent)})
 const guess=(key,...from)=>({key,action:'infer',from:from.map(r),title:key,body:'PRIVATE-GUESS',qualifier:'assumed',alternative:'other'})
 const fix=(key,parent='z',target='g')=>({key,action:'correction',parent:r(parent),target:r(target)})
 const quote={action:'extract',key:'line',parent:r('a'),start:1,end:1+secret.length,expected:secret,title:'extract'}
 if(!data)act({action:'register',key:'start'})
 const chain=()=>{
  for(const x of [source('a'),quote,copy('b','a'),copy('c','b'),guess('g','line','c','b'),guess('h','g')])act(x)
 }
 return {e,api,r,rev,act,send,view,get,copy,guess,fix,quote,chain,blocked,cfg}
}
test('exact excerpts index Unicode code points, never normalize or edit the original',()=>{
 const {act,send,quote,get}=setup();act(source('a'))
 for(const x of [{start:2},{end:200},{expected:'replacement'},{expected:secret.toLowerCase()}])no(send({...quote,...x}),'KNOWLEDGE_QUOTE')
 act(quote);assert.equal(get('line').body,secret);assert.equal(get('a').body,'🎫'+secret)
 no(send({...source('x'),body:'unverified'}),'KNOWLEDGE_FIELDS')
})
test('copies and excerpts share one provenance root, duplicate imports rejected',()=>{
 const {act,chain,get,send,guess}=setup();chain();assert.equal(get('g').independentSources,1)
 no(send(source('alias')),'KNOWLEDGE_DUPLICATE')
 act(source('z'));act(guess('pair','z','h'));assert.equal(get('pair').independentSources,2)
})
test('projections partition records, quotations and hypotheses; no implicit character fact',()=>{
 const {e,api,r,chain}=setup();chain()
 const p=api.project('editor',['a','b','line','g','g'].map(r))
 assert.equal(p.documents.length,2);assert.equal(p.excerpts.length,1);assert.equal(p.hypotheses.length,1)
 assert.equal(p.hypotheses[0].alternative,'other');assert(!JSON.stringify(p).includes('PRIVATE-PROOF'))
 assert(!Object.keys(e.data.tables).some(x=>/COGNITION/.test(x)))
})
test('inference cannot be cited as material, empty premises or missing alternatives rejected',()=>{
 const {r,chain,quote,guess,copy,send}=setup();chain()
 no(send({...quote,key:'y',parent:r('g')}),'KNOWLEDGE_SOURCE')
 no(send(copy('y','g')),'KNOWLEDGE_SOURCE')
 for(const a of [guess('y'),guess('y','a','a'),{...guess('y','a'),alternative:''}])no(send(a),'KNOWLEDGE_GUESS')
 no(send(guess('y','missing')),'KNOWLEDGE_REF')
})
test('same-origin correction, circular proof and repointing the source are refused',()=>{
 const {chain,send,act,fix}=setup();chain()
 no(send(fix('denied','a')),'KNOWLEDGE_INDEPENDENT');no(send(fix('denied','b')),'KNOWLEDGE_INDEPENDENT')
 no(send(fix('denied','h')),'KNOWLEDGE_SOURCE');act(source('z'))
 no(send(fix('denied','z','a')),'KNOWLEDGE_INDEPENDENT');no(send(source('a')),'KNOWLEDGE_EXISTS')
})
test('correction invalidates indirect reasoning only, retraction never revives the old answer',()=>{
 const {api,r,chain,get,act,guess,send,fix}=setup();chain()
 const before=get('a');act(source('z'));act(guess('other','line'));act(fix('notice'))
 assert.equal(get('g').state,'corrected');assert.equal(get('h').state,'review')
 assert.deepEqual(get('a'),before);assert.equal(get('other').state,'current')
 no(send(guess('bad','h')),'KNOWLEDGE_STALE_BASIS')
 act(withdrawal('z'));assert.equal(get('notice').state,'review');assert.equal(get('g').state,'review')
 const p=api.project('editor',['g','h','notice','z','other'].map(r))
 assert.equal(p.omitted,4);assert.equal(p.hypotheses.length,1)
 act(source('new'));act(fix('second','new'));assert.equal(get('g').state,'corrected');assert.equal(get('g').corrections.length,2)
})
test('clock cutoff and skipped time are read-only and limited to dependent records',()=>{
 const {act,get,e,guess,rev}=setup();act(source('a'));act(source('timed'));act(guess('x','timed'))
 const before=JSON.stringify(e.rows('X_KNOWLEDGE_ENTRIES'))
 for(const n of [4,1,1440]){
  ok(e.transaction('tick'+rev(),{},()=>e.tick(n)))
  assert.equal(get('timed').state,n===4?'current':'expired')
  assert.equal(get('x').state,n===4?'current':'review')
  assert.equal(get('a').state,'current')
 }
 assert.equal(JSON.stringify(e.rows('X_KNOWLEDGE_ENTRIES')),before)
})
test('source withdrawal follows the dependency closure and leaves the exact excerpt traceable',()=>{
 const {chain,get,act,view,send}=setup();chain();act(withdrawal('a'))
 assert.equal(get('a').state,'withdrawn');assert(view('b','c','line','g','h').every(r=>r.state==='review'))
 assert.equal(get('line').body,secret);no(send(withdrawal('a')),'KNOWLEDGE_WITHDRAWN')
})
test('unavailable upstream permission fails closed, other namespaces and branches cannot follow a link',()=>{
 const {chain,get,e,cfg,r,blocked,send,rev}=setup();chain()
 no(send(source('x'),rev(),'bad','unknown'),'KNOWLEDGE_DENIED')
 blocked.add(r('a'));assert.throws(()=>get('h'),{code:'KNOWLEDGE_DENIED'});blocked.clear()
 const other=bindKnowledge(e,{...cfg,id:'other'})
 assert.throws(()=>other.inspect('editor',[r('a')]),{code:'KNOWLEDGE_REF'})
 for(const field of ['world_ref','session_ref','branch_ref']){
  const scope=e.data.runtime.scope,old=scope[field];scope[field]='other'
  assert.throws(()=>get('a'),{code:'KNOWLEDGE_SCOPE'});scope[field]=old
 }
})
test('restore, operation replay and stale CAS all preserve original evidence',()=>{
 const {e,act,send,rev,get}=setup();const n=rev();act(source('a'))
 assert.equal(send(source('a'),n).status,'REPLAY');assert.throws(()=>send(source('b'),n),{code:'OPERATION_CONFLICT'})
 no(send(source('b'),n,'stale'),'KNOWLEDGE_STALE')
 assert.deepEqual(setup(structuredClone(e.data)).get('a'),get('a'))
})
test('late write failure rolls back the correction link and source identity atomically',()=>{
 const {e,chain,act,send,get,fix,rev}=setup();chain();act(source('z'))
 const n=rev(),before=JSON.stringify(e.data.tables),old=e.newRecord
 e.newRecord=function(t,...args){if(t==='X_KNOWLEDGE_ENTRIES')throw new Error('stop');return old.call(this,t,...args)}
 assert.equal(send(fix('fix')).status,'FAILED');e.newRecord=old
 assert.equal(rev(),n);assert.equal(before,JSON.stringify(e.data.tables));assert.equal(get('g').state,'current')
 act(fix('fix'));assert.equal(get('g').state,'corrected')
})
test('selective reads never scan unrelated documents; diagnostics are anonymous and read-only',async()=>{
 const {chain,e,get,r}=setup();assert.equal(knowledgeDiagnostics(e.data).stage,'empty');chain()
 const table=e.data.tables.X_KNOWLEDGE_ENTRIES
 e.data.tables.X_KNOWLEDGE_ENTRIES=new Proxy({...table,...Object.fromEntries(Array.from({length:5000},(_,i)=>['other'+i,{}]))},
  {ownKeys(){throw Error('unexpected all-record scan')}})
 assert.equal(get('h').independentSources,1);e.data.tables.X_KNOWLEDGE_ENTRIES=table
 const before=JSON.stringify(e.data),report=await knowledgeDataReader(e)()
 assert.equal(report.knowledge.inferences,2);assert.equal(before,JSON.stringify(e.data))
 assert(!JSON.stringify(report).includes('PRIVATE'));assert(!JSON.stringify(report).includes(r('a')))
 assert.equal(knowledgeDiagnostics(null).stage,'error')
})
test('printed guesses and their reprints are one publication lineage and leave live projections on correction',()=>{
 const {api,chain,act,r,fix,get,copy,guess,send}=setup();chain()
 const print={action:'publish',key:'press',parent:r('g')}
 act(print);act(copy('photo','press'));act(guess('later','photo','press'))
 assert.equal(get('later').independentSources,1)
 no(send(fix('bad','a','later')),'KNOWLEDGE_INDEPENDENT')
 act(source('z'));act(fix('notice'))
 const p=api.project('editor',['press','photo','later','notice','a'].map(r))
 assert.equal(p.omitted,3);assert.equal(p.documents.length,2)
 assert.equal(get('photo').body,'evidence-photo');assert.equal(get('press').state,'review')
})
