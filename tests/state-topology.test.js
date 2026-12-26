import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectStateTopology,stateTopologyDataReader} from '../engine/state-topology.mjs'
const d={key:'review',values:['pending','over']}
const node=(id,next=[],flags={})=>({id,value:flags.end?'over':'pending',next,...flags})
const example=()=>({domain:'review',start:'a',nodes:[node('a',['b','c']),node('b',['c','d']),node('c',['b','e']),node('d',[],{end:true}),node('e',[],{end:true})]})
const graph=(g=example())=>inspectStateTopology(d,g)
const reject=g=>assert.throws(()=>graph(g),{code:'STATE_TOPOLOGY_RULE'})
test('fork, rejoin, exit, two separate endings and shortest directed paths',()=>{
 const t=graph()
 assert.deepEqual(t.inspect(),{ok:true,nodes:5,edges:6,terminals:['d','e'],steady:[],cycles:[['b','c']],unreachable:[],trapped:[],deadEnds:[]})
 assert.deepEqual(t.route('a','e'),['a','c','e'])
 assert.equal(t.direct('a','e'),false)
 assert.equal(t.direct('c','b'),true)
 assert.equal(t.route('d','e'),null)
 assert.equal(t.route('e','a'),null)
 assert.deepEqual(t.route('b','b'),['b'])
 assert.equal(t.route('z','z'),null)
})
test('unreachable is separate from lacking any exit. A reachable cycle with a dead spur still traps the spur',()=>{
 const g=example()
 g.nodes.push(node('f',['a']),node('h'))
 g.nodes[1].next.push('h')
 const r=graph(g).inspect()
 assert.equal(r.ok,false);assert.deepEqual(r.unreachable,['f'])
 assert.deepEqual(r.trapped,['h']);assert.deepEqual(r.deadEnds,['h'])
})
test('two connected cycles with no exit also trap their approach, even with no blank rows',()=>{
 const g=example()
 g.nodes[3]=node('d',['e']);g.nodes[4]=node('e',['d'])
 const t=graph(g),r=t.inspect()
 assert.deepEqual(r.trapped,['a','b','c','d','e']);assert.deepEqual(r.deadEnds,[])
 assert.equal(r.cycles.length,2)
 assert.equal(t.accepts({get:()=>({key:'review',value:'pending',adopted:true})},'a'),false)
})
test('intentional perpetual components need the entire closed loop, not a forgotten exit',()=>{
 const g=example()
 g.nodes[3]=node('d',['d'],{ongoing:true})
 assert.deepEqual(graph(g).inspect().steady,['d'])
 g.nodes[3].next=[];reject(g)
 g.nodes[3].next=['d','e'];reject(g)
 g.nodes[3].next=['d'];g.nodes[1].ongoing=true;reject(g)
})
test('domain, targets, IDs, ending markers and foreign or executable fields fail closed',()=>{
 for(const patch of [{domain:'foreign'},{start:'missing'},{nodes:[]}])reject({...example(),...patch})
 for(const patch of [{id:'b'},{value:'missing'},{id:'constructor'},{next:['b','b']},{next:['x']},{end:true},{end:'yes'},{effect:'add'},{when:{}}]){
  const g=example();Object.assign(g.nodes[0],patch);reject(g)
 }
})
test('an identically named coarse state cannot choose a substage or override S01 adoption',()=>{
 const t=graph(),current={key:'review',value:'pending',adopted:true},view={get:()=>current}
 assert.equal(t.accepts(view,'b'),true);assert.equal(t.accepts(view,'c'),true)
 assert.equal(t.accepts(view,'d'),false);assert.equal(t.accepts(view),false)
 current.adopted=false;assert.equal(t.accepts(view,'b'),false)
 current.adopted=true;current.key='other';assert.equal(t.accepts(view,'b'),false)
 assert.equal(t.accepts({get(){throw Error('revoked')}},'b'),false)
})
test('edits to input and output never alter the checked graph',()=>{
 const g=example(),t=graph(g)
 g.nodes[1].next.length=0;t.inspect().cycles[0].pop();t.route('a','d').shift()
 assert.deepEqual(t.inspect().cycles,[['b','c']]);assert.deepEqual(t.route('a','d'),['a','b','d'])
})
test('long linear paths and large components avoid recursive DFS',()=>{
 const count=12000,rows=Array.from({length:count},(_,i)=>node('n'+i,i+1<count?['n'+(i+1)]:['n0','end']))
 const t=graph({domain:'review',start:'n0',nodes:[...rows,node('end',[],{end:true})]})
 assert.equal(t.inspect().cycles[0].length,count);assert.equal(t.route('n0','end').length,count+1)
})
test('only fixed codes and counts enter diagnostics, preserving the upstream report',async()=>{
 const g=example();g.nodes.push(node('private_record'))
 const r=await stateTopologyDataReader(graph(g),async()=>({prior:true}))()
 assert.ok(r.prior);assert.equal(r.stateTopology.code,'STATE_TOPOLOGY_BLOCKED')
 assert.equal(r.stateTopology.deadEnds,1);assert(!JSON.stringify(r).includes('private_record'))
 assert.equal((await stateTopologyDataReader(graph())()).stateTopology.stage,'available')
 assert.equal((await stateTopologyDataReader(null)()).stateTopology.stage,'empty')
 assert.deepEqual((await stateTopologyDataReader({inspect(){throw Error('secret')}})()).stateTopology,{stage:'error',code:'STATE_TOPOLOGY_DIAGNOSTIC'})
})
