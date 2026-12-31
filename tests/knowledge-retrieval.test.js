import test from 'node:test'
import assert from 'node:assert/strict'
import {bindKnowledgeRetrieval,retrievalDataReader} from '../engine/knowledge-retrieval.mjs'
import {createTagSpace} from '../engine/tag-space.mjs'
import {createDimensions} from '../engine/dimensions.mjs'

const scope={world_ref:'w',session_ref:'s',branch_ref:'b',target:'object',channel:'desk'}
const cue=(id,...terms)=>({id,terms,points:30})
const a={key:'balance',scope,level:2,version:7,from:10,until:21,priority:10,threshold:60,
 requires:[{stat:'visits',min:1,max:4},{flag:'verified'},{flag:'suspended',is:false}],
 cues:[cue('item','器材','设备'),cue('intent','返还','还回')],exclude:['别查','没有问','假设']}
const b={...a,key:'flavor',level:3,parent:a.key,rate:50,cap:30,cues:[cue('local','柜台')],
 when:{all:[{stat:'remaining',min:1},{tag:'pair.active',min:3},{pole:'戒备',min:80},{pole:'迂回',min:70}]}}
const question='柜台的设备怎么返还'
const none={items:[],text:''}
function setup(rules=[a,b],registry={}){
 const f={...scope,actor:'a',recipient:'a',purpose:'self',now:20,revision:3}
 const grants={allowed:true,revoked:false,self:true,clearance:3,stat:{visits:1},flags:{verified:true,suspended:false}}
 const data={stat:{remaining:1},tag:{'pair.active':3},pole:{戒备:80,迂回:70}}
 const log=[],block={},inputs={},bodies={balance:'已确认',flavor:'下一步'}
 function proof(key){return {...f,version:7,key}}
 const host={rules,registry:{stats:['visits','remaining'],axes:['x','y','z','w'],...registry},frame:()=>f,
  access:key=>{log.push('g:'+key);return {...proof(key),...grants,...block[key]}},
  facts:key=>{log.push('f:'+key);return {...proof(key),...data,...inputs[key]}},
  material:key=>{log.push('m:'+key);return bodies[key]}}
 const run=bindKnowledgeRetrieval(host)
 return {host,f,grants,data,log,block,inputs,bodies,ask:(q=question,n=80)=>run(q,n)}
}
test('scope and half-open time are evaluated before access or payload',()=>{
 for(const k of Object.keys(scope)){
  const {f,ask,log}=setup();f[k]='other';assert.deepEqual(ask(),none);assert.deepEqual(log,[])
 }
 for(const now of [9,21,NaN,-1]){const s=setup();s.f.now=now;assert.deepEqual(s.ask(),none);assert.deepEqual(s.log,[])}
 const s=setup();s.f.now=10;assert.equal(s.ask().items.length,2)
})
test('permission is conjunctive, strict and cannot be purchased with rank',()=>{
 for(const patch of [{allowed:false},{revoked:true},{revoked:undefined},{self:1},{clearance:1},{clearance:'3'},
  ...[0,5,undefined,'1',Infinity].map(visits=>({stat:{visits}})),
  ...[{}, {verified:true},{verified:1,suspended:false},{verified:true,suspended:true},{verified:true,suspended:'false'}].map(flags=>({flags}))]){
  const s=setup();Object.assign(s.grants,{clearance:99},patch)
  assert.deepEqual(s.ask(),none);assert.deepEqual(s.log,['g:balance'])
 }
 const s=setup();s.grants.stat.visits=4;assert.equal(s.ask().items.length,2)
})
test('wrong actor, recipient, revision, source, intent or channel cannot supply proof or inputs',()=>{
 for(const k of [...Object.keys(scope),'actor','recipient','purpose','now','revision','version','key']){
  for(const t of ['block','inputs']){
   const s=setup();s[t].balance={[k]:'other'}
   assert.deepEqual(s.ask(),none);assert(!s.log.some(v=>v.startsWith('m:')))
  }
 }
})
test('quoting to another actor also requires relay and recipient authorization',()=>{
 const s=setup();s.f.recipient='b'
 assert.deepEqual(s.ask(),none);s.f.purpose='relay';s.grants.recipientAllowed=true
 assert.deepEqual(s.ask(),none);s.grants.relay=true
 assert.equal(s.ask().items.length,2);s.f.purpose='quote';assert.deepEqual(s.ask(),none)
 s.grants.quote=true;assert.equal(s.ask().items.length,2)
 s.grants.relay=false;assert.deepEqual(s.ask(),none)
 s.grants.relay=true;s.grants.recipientAllowed=false;assert.deepEqual(s.ask(),none)
})
test('aliases, repeats, partial overlap, exclusions and payload text never seed a chain',()=>{
 const s=setup();s.bodies.balance='柜台'
 for(const q of ['','柜台','设备。怎么返还','设备；返还','设备器材设备柜台','还回返还返还','别查'+question,'假设'+question,question+'没有问','x'.repeat(8200)])assert.deepEqual(s.ask(q),none)
 assert(!s.log.some(x=>x.startsWith('m:')))
 assert.equal(s.ask('器材还回').items.length,1)
 assert.deepEqual(setup([{...a,cues:[cue('one','出口'),cue('two','口号')]}]).ask('出口号'),none)
})
test('an accepted ancestor contributes only its capped fraction, each hop has fresh gates',()=>{
 const s=setup()
 assert.deepEqual(s.ask().items,[{key:'balance',score:60,inherited:0},{key:'flavor',score:60,inherited:30}])
 for(const patch of [{cap:29},{rate:49},{threshold:61}])assert.equal(setup([a,{...b,...patch}]).ask().items.length,1)
 s.block.flavor={revoked:true};s.log.length=0
 assert.equal(s.ask().items.length,1);assert(!s.log.includes('f:flavor'))
 s.block.balance={revoked:true};s.log.length=0;assert.deepEqual(s.ask(),none);assert.deepEqual(s.log,['g:balance'])
})
test('tags, numbers and pole thresholds are joint gates; plain facts survive',()=>{
 for(const patch of [{tag:{}},{tag:{'pair.active':2}},{tag:{'pair.active':5}},{pole:{戒备:99}},{pole:{戒备:79,迂回:100}},
  {pole:{戒备:100,迂回:69}},{stat:{remaining:0}},{stat:{remaining:'1'}}]){
  const s=setup();Object.assign(s.data,patch);assert.equal(s.ask().text,'已确认')
 }
})
test('world-defined axes require full coordinate coverage and proximity',()=>{
 const center={x:50,y:50,z:50,w:50},radius={x:10,y:10,z:10,w:10}
 const s=setup([{...a,profile:{center,radius,min:80}}])
 for(const pole of [{x:50,y:50,z:50},{...center,x:61},{...center,y:59},{...center,x:Infinity}]){
  s.data.pole=pole;assert.deepEqual(s.ask(),none)
 }
 s.data.pole={...center,w:58};assert.equal(s.ask().items.length,1)
})
test('unknown under NOT stays unknown and a partial vector cannot impersonate a full hit',()=>{
 for(const cond of [{flag:'hidden'},{similar:{'pole.戒备':80,'pole.内敛':80},min:99},{stat:'remaining',min:5}]){
  const s=setup([{...a,when:{not:cond}}]);s.data.stat={};assert.deepEqual(s.ask(),none)
 }
})
test('a child can never consume budget without its parent, including separators',()=>{
 const s=setup();s.bodies.flavor='短'
 for(const n of [0,1,2,-1,'9',NaN])assert.deepEqual(s.ask(question,n),none)
 assert.equal(s.ask(question,4).text,'已确认');assert.equal(s.ask(question,5).text,'已确认\n短')
 s.bodies.flavor=s.bodies.balance;assert.equal(s.ask().items.length,1)
})
test('exclusive choices have stable priority and ties, blocked or oversized rows do not reserve slots',()=>{
 const x={...a,group:'slot'},y={...x,key:'another'}
 for(const rules of [[x,y],[y,x]]){
  const s=setup(rules);s.bodies.another='首选的内容';assert.equal(s.ask().text,s.bodies.another)
  assert.equal(s.ask(question,3).text,'已确认');s.block.another={allowed:false};assert.equal(s.ask().text,'已确认')
 }
})
test('inconsistent or obsolete frames fail closed even if the renderer changed one',()=>{
 const s=setup()
 for(const k of ['revision','recipient','actor','target']){
  const f={...s.f}
  const run=bindKnowledgeRetrieval({...s.host,frame:()=>f,material:()=>{f[k]='changed';return 'HIDDEN'}})
  assert.deepEqual(run(question,90),none)
 }
 assert.deepEqual(bindKnowledgeRetrieval({...s.host,material(){throw Error('HIDDEN')}})(question,90),none)
})
test('invalid books, scope jumps, cycles, reused evidence and unknown fields are rejected',()=>{
 for(const rules of [[a,a],[b],[{...a,parent:b.key,rate:40,cap:20},b],[a,{...b,scope:{...scope,target:'x'}}],
  [a,{...b,cues:[cue('item','器材','设备')]}],[a,{...b,cues:[cue('new','设备')]}],[a,{...b,rate:100}],
  [{...a,requires:[{pole:'戒备',min:1}]}],[{...a,requires:[]}],[{...a,typo:true}],[{...a,level:null}],[{...a,when:{stat:'new',min:1}}]]){
  assert.throws(()=>setup(rules))
 }
})
test('diagnostics contain selected totals only',async()=>{
 const s=setup();const read=retrievalDataReader(s.ask,()=>({existing:true}))
 assert.deepEqual(await read(),{existing:true,retrieval:{code:'RETRIEVAL_SUMMARY',stage:'available',selected:2,units:7}})
 s.grants.revoked=true
 assert.deepEqual((await read()).retrieval,{code:'RETRIEVAL_SUMMARY',stage:'empty',selected:0,units:0})
})

test('multi-hop decay stops at an unavailable intermediate node; deeper loops cannot self-seed',()=>{
 const c={...b,key:'extra',parent:b.key,cues:[cue('next','钥匙')],rate:40,threshold:54}
 const s=setup([c,b,a]);s.bodies.extra='末条'
 const q=question+'钥匙'
 assert.deepEqual(s.ask(q).items.map(x=>x.score),[60,60,54])
 assert.equal(s.ask(question+'。钥匙').items.length,2)
 s.block.flavor={revoked:true};s.log.length=0
 assert.equal(s.ask(q).items.length,1);assert(!s.log.includes('g:extra'))
})
test('diagnostic faults reveal no payload and a new request honors new permissions',async()=>{
 const s=setup(),before=structuredClone(s.grants)
 const report=await retrievalDataReader(()=>{throw Error('SENSITIVE')})()
 assert.deepEqual(report,{retrieval:{stage:'error',code:'RETRIEVAL_DIAGNOSTIC'}})
 s.ask();assert.deepEqual(s.grants,before)
 s.grants.self=false;assert.deepEqual(s.ask(),none)
})

const dimensions=createDimensions([
 {id:'climate.fog',label:'雾',aliases:['雾度'],min:-50,max:100},
 {id:'scent',label:'气味',min:0,max:1}
])
const tag='memory.rain'
const rain=dimensions.compile({雾度:{target:-10,radius:20,weight:3},气味:{min:0.5}})
const catalog=(profile=rain)=>({dimensions,profiles:new Map([[tag,profile]])})
const readings=(fog=-10,scent=1)=>({'climate.fog':fog,scent})

test('a registered single-dimension tag can narrow a memory without a coordinate group',()=>{
 const space=createTagSpace({dimensions:[{id:'wind',label:'风速',min:0,max:40}],
  tags:[{id:'pier',label:'宜渡',profile:{风速:{max:8}}}]})
 const s=setup([{...a,dimension:{tag:'pier',min:70}}],space)
 s.data.dimension={wind:8}
 assert.equal(s.ask().text,'已确认')
 s.data.dimension={wind:9}
 assert.deepEqual(s.ask(),none)
 delete s.data.dimension
 assert.deepEqual(s.ask(),none)
})
test('arbitrary dimensions can narrow or re-rank only independently supported memories',()=>{
 const x={...a,group:'scene',dimension:{tag,min:62,boost:20}},y={...a,key:'another',group:'scene'}
 const s=setup([x,y],catalog())
 s.bodies.another='默认'
 assert.equal(s.ask().text,'默认')
 s.data.dimension=readings(0) // 62.5% fit, 12 extra points
 assert.deepEqual(s.ask().items,[{key:'balance',score:72,inherited:0}])
 s.data.dimension=readings(1)
 assert.equal(s.ask().text,'默认')
 s.data.dimension=readings()
 assert.equal(s.ask().items[0].score,80)
 const plain=setup([{...a,dimension:{tag,min:100}}],catalog())
 plain.data.dimension=readings()
 assert.equal(plain.ask().items[0].score,60)
 plain.data.dimension=readings(-10,0)
 assert.deepEqual(plain.ask(),none)
 const fallback=setup([x,{...y,priority:x.priority+1}],catalog())
 fallback.bodies.another='优先'
 fallback.data.dimension=readings()
 assert.equal(fallback.ask().items[0].key,'another')
})

test('priority, access, factual conditions, negative cues and lexical thresholds cannot be bought with a tag',()=>{
 const calls=[],tracked={ids:rain.ids,score:values=>{calls.push(Object.keys(values));return rain.score(values)}}
 const rule={...a,when:{stat:'remaining',min:1},dimension:{tag,boost:100}}
 const s=setup([rule],catalog(tracked))
 s.data.dimension={...readings(),unrelated:100}
 s.grants.revoked=true
 assert.deepEqual(s.ask(),none);assert.deepEqual(s.log,['g:balance'])
 s.grants.revoked=false
 s.data.stat.remaining=0
 assert.deepEqual(s.ask(),none)
 s.data.stat.remaining=1
 for(const q of ['设备','设备。返还','假设'+question])assert.deepEqual(s.ask(q),none)
 const high=setup([{...rule,threshold:61}],catalog(tracked))
 high.data.dimension=readings()
 assert.deepEqual(high.ask(),none)
 assert.deepEqual(calls,[])
 assert.equal(s.ask().items[0].score,100)
 assert.deepEqual(calls,[['climate.fog','scent']])
})

test('a missing dimension is not a weak fit, even at zero or under negation',()=>{
 for(const options of [{dimension:{tag,min:0}},{dimension:{tag,boost:50}},{when:{not:{profile:tag,min:1}}}]){
  const s=setup([{...a,...options}],catalog())
  s.data.profile={[tag]:100}
  let invoked=false
  for(const values of [undefined,{},readings('-10'),readings(Infinity),readings(-51),readings(0,null),
    {'climate.fog':0},{雾度:-10,scent:1},Object.create(readings()),{'climate.fog':0,get scent(){invoked=true;return 1}}]){
   s.data.dimension=values
   assert.deepEqual(s.ask(),none)
  }
  assert.equal(invoked,false)
  assert.ok(!s.log.includes('m:balance'))
  s.data.dimension=readings(-10,0)
  assert.equal(s.ask().items[0].score,60)
 }
})

test('dimension matches never seed a child or propagate extra points down a chain',()=>{
 const root={...a,dimension:{tag,boost:60}}
 const s=setup([root,{...b,cap:90,threshold:61}],catalog())
 s.data.dimension=readings()
 assert.deepEqual(s.ask().items,[{key:'balance',score:100,inherited:0}])
 const t=setup([root,{...b,cap:90,dimension:{tag,min:80,boost:15}}],catalog())
 t.data.dimension=readings()
 assert.deepEqual(t.ask().items[1],{key:'flavor',score:75,inherited:30})
 t.inputs.flavor={dimension:readings(0)}
 assert.equal(t.ask().items.length,1)
})

test('readings cannot install a profile, bypass registry validation or keep a stale ticket alive',async()=>{
 const rule={...a,dimension:{tag,boost:20}}
 for(const d of [{tag},{tag,min:-1},{tag,min:101},{tag,boost:0},{tag,boost:10.5},{tag,boost:101},
  {tag,min:10,target:0},{tag:'missing',min:1},null]){
  assert.throws(()=>setup([{...a,dimension:d}],catalog()))
 }
 assert.throws(()=>setup([rule]))
 assert.throws(()=>setup([rule],catalog({ids:['未登记'],score:()=>100})))
 assert.throws(()=>setup([{...a,requires:[{profile:tag,min:1}]}],catalog()))
 const s=setup([rule],catalog())
 s.data.dimension=readings()
 const run=bindKnowledgeRetrieval(s.host)
 const ticket=run.prepare(question,80)
 s.data.dimension=readings(0)
 assert.deepEqual(ticket.take(),none)
 const next=run.prepare(question,80)
 s.host.registry.profiles.delete(tag)
 assert.deepEqual(next.take(),none)
 assert.deepEqual((await retrievalDataReader(s.ask)()).retrieval,
  {code:'RETRIEVAL_SUMMARY',stage:'empty',selected:0,units:0})
})

test('a comparison narrows only an authorized memory with independent cues, never a permission rule',()=>{
 const when={comparison:{mode:'similarity',weights:{雾度:1,气味:1}},min:90}
 assert.throws(()=>setup([{...a,requires:[when]}],catalog()),{code:'RETRIEVAL_RULE'})
 const s=setup([{...a,when}],catalog())
 s.data.dimension=readings()
 s.data.dimensionReference=readings()
 s.grants.revoked=true
 assert.deepEqual(s.ask(),none)
 assert.deepEqual(s.log,['g:balance'])
 s.grants.revoked=false
 assert.deepEqual(s.ask('返还'),none)
 assert.deepEqual(s.ask().items,[{key:'balance',score:60,inherited:0}])
 for(const patch of [{actor:'b'},{recipient:'b'},{branch_ref:'other'},{revision:2},{version:6},
  {dimensionReference:readings(-10,0)},{dimensionReference:null,comparison:100}]){
  s.log.length=0
  s.inputs.balance=patch
  assert.deepEqual(s.ask(),none)
  assert.ok(!s.log.includes('m:balance'))
 }
})

test('replaying a retrieval ticket checks current trajectory, version and branch again',()=>{
 const when={comparison:{mode:'trend',weights:{雾:1}},min:1}
 const s=setup([{...a,when}],catalog())
 Object.assign(s.data,{dimension:readings(9),dimensionTime:4,
  dimensionHistory:[{at:0,values:readings(0)},{at:3,values:readings(6)}]})
 const run=bindKnowledgeRetrieval(s.host)
 const old=run.prepare(question,80)
 s.data.dimensionHistory[0].values=readings(12)
 assert.deepEqual(old.take(),none)
 s.data.dimensionHistory[0].values=readings(0)
 const stale=run.prepare(question,80)
 s.f.revision++
 assert.deepEqual(stale.take(),none)
 const elsewhere=run.prepare(question,80)
 s.f.branch_ref='elsewhere'
 assert.deepEqual(elsewhere.take(),none)
})

test('old IDs, canonical IDs and aliases cannot split a recall gate, invent facts or bypass the reader',()=>{
 const old='plot.childhood_sweethearts',id='relation.childhood'
 const when={all:[{tag:old,min:2},{similar:{'tag.幼驯染':2,'tag.relation.childhood':2},min:99}]}
 const s=setup([{...a,when}])
 s.data.tag={青梅竹马:2}
 assert.equal(s.ask().text,'已确认')
 for(const tag of [{[id]:0,[old]:2},{幼驯染:2,[old]:1},{}]){
  s.data.tag=tag
  assert.deepEqual(s.ask(),none)
 }
 s.data.tag={[id]:2}
 s.grants.revoked=true
 s.log.length=0
 assert.deepEqual(s.ask(),none)
 assert.deepEqual(s.log,['g:balance'])
 assert.throws(()=>setup([{...a,requires:[{tag:id,min:1}]}]),{code:'RETRIEVAL_RULE'})
})

test('knowledge profile bonuses and profile gates use the same ID for every spelling and recheck bindings',()=>{
 const space=createTagSpace({dimensions:[{id:'sky',label:'云量',min:0,max:10}],
  tags:[{id:'weather.cloud',label:'云',aliases:['old.cloud'],profile:{云量:{min:5}}}]})
 const row={...a,when:{profile:'云',min:50},dimension:{tag:'old.cloud',min:60,boost:10}}
 const s=setup([row],{tagSpace:space})
 s.data.dimension={sky:8}
 assert.deepEqual(s.ask().items,[{key:'balance',score:70,inherited:0}])
 const run=bindKnowledgeRetrieval(s.host)
 const prepared=run.prepare(question,80)
 s.host.registry.tagSpace=createTagSpace({tags:[]})
 assert.deepEqual(prepared.take(),none)
})
