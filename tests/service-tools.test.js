import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs'
import {createServiceTools,compileServiceCalculation,compileServiceMatch,compileServiceScore,serviceData} from '../engine/service-tools.mjs'

function service(permit=()=>true){
 const pipeline=createWorkspaceQueries({tools:createServiceTools(),current:()=>true,permit,
  select(){assert.fail('pure tools must never read a workspace snapshot')}})
 return {pipeline,left:pipeline.bind('left'),right:pipeline.bind('right')}
}
const rate={op:'add',macro:'in.rate'}
const above={macro:'level',compare:'gte',valueMacro:'limit'}
const rainy={macro:'rain',compare:'eq',value:'true'}
const dims=[{id:'level',label:'水位',aliases:['水深'],min:0,max:100}]
const metric={dimensions:dims,profile:{水深:{target:80,radius:40}}}
const failed={code:'DISPATCH_FAILED'}

test('independent consumers share a calculation and feed a separate gate without state leakage',async()=>{
 let enabled=true
 const {left,right,pipeline}=service((owner,_key,mode)=>mode==='tool'&&(owner!=='right'||enabled))
 const values={'in.rate':-5}
 const [one,two]=await Promise.all([
  left.call('calculate',{base:80,steps:[rate],values}),
  right.call('calculate',{values,steps:[rate],base:80})
 ])
 assert.equal(one,75)
 assert.equal(two,75)
 assert.equal(pipeline.report().started,1)
 assert.equal(pipeline.report().joined,1)
 assert.equal(await right.call('match',{when:above,values:{level:one,limit:75}}),true)
 enabled=false
 await assert.rejects(right.call('calculate',{base:80,steps:[rate],values}),{code:'DISPATCH_DENIED'})
 assert.equal(await left.call('calculate',{base:80,steps:[rate],values}),75)
 assert.equal(pipeline.report().reused,1)
 assert.equal(await left.call('calculate',{base:80,steps:[rate],values:{'in.rate':0}}),80)
 assert.equal(pipeline.report().fields,0)
 pipeline.close()
})

test('compiled formulas retain only fixed rules and declared names, never previous readings',()=>{
 const spec={base:'pool.available',steps:[{...rate,when:rainy},{op:'min',macro:'capacity'}]}
 const plan=compileServiceCalculation(spec)
 spec.steps.shift()
 assert.deepEqual(plan.refs,['pool.available','in.rate','rain','capacity'])
 assert.ok(Object.isFrozen(plan.refs))
 const values={'pool.available':40,'in.rate':30,rain:true,capacity:50}
 assert.equal(plan.evaluate(Object.freeze(values)),50)
 assert.equal(plan.evaluate({...values,rain:false}),40)
 assert.equal(plan.evaluate({...values,rain:null}),null)
 assert.equal(plan.evaluate({...values,capacity:0}),0)
 assert.equal(plan.evaluate({}),null)
 const shared=compileServiceCalculation({base:'rate',steps:[{op:'add',macro:'rate'}]})
 assert.deepEqual(shared.refs,['rate'])
 assert.equal(shared.evaluate({rate:4}),8)
 assert.equal(compileServiceCalculation({base:3,steps:[{op:'divide',value:'0'}]}).evaluate({}),null)
 assert.throws(()=>compileServiceCalculation({base:'x',steps:[{op:'missing',value:'1'}]}))
})

test('comparison plans preserve three-valued semantics, booleans and literal dotted keys',()=>{
 const test=compileServiceMatch({all:[above,{any:[rainy,{macro:'gate.open',compare:'eq',value:'是'}]}]})
 const fields={level:40,limit:30,rain:false}
 assert.deepEqual(test.refs,['level','limit','rain','gate.open'])
 assert.equal(test.evaluate({...fields,gate:{open:true}}),null)
 assert.equal(test.evaluate({...fields,'gate.open':true}),true)
 assert.equal(test.evaluate({...fields,limit:45}),false)
 assert.equal(test.evaluate({...fields,'gate.open':false}),false)
 assert.equal(test.evaluate({...fields,limit:'30',rain:true}),null)
 assert.throws(()=>compileServiceMatch({ruleRef:'indirect'}))
 assert.throws(()=>compileServiceMatch({all:[rainy],any:[above]}))
 let invoked=false
 const accessor={get macro(){invoked=true;return 'x'},compare:'eq',value:'0'}
 assert.throws(()=>compileServiceMatch(accessor),{code:'SERVICE_INPUT'})
 assert.equal(invoked,false)
})

test('one numeric definition scores and searches, preserves ties, and rejects conflicting candidates',async()=>{
 const {left,pipeline}=service()
 const first={key:'west',current:{level:70}},second={key:'east',current:{level:90}}
 const candidates=[first,second,structuredClone(first),{key:'unknown',current:{}},{key:'low',current:{level:0}}]
 const score=await left.call('score',{...metric,current:first.current})
 assert.equal(score,75)
 assert.equal(await left.call('score',{...metric,current:{}}),null)
 assert.deepEqual(await left.call('search',{...metric,candidates}),[{key:'west',score},{key:'east',score}])
 assert.deepEqual(await left.call('search',{...metric,candidates,topK:1,min:0,order:'asc'}),[{key:'low',score:0}])
 await assert.rejects(left.call('search',{...metric,candidates:[first,{...second,key:'west'}]}),failed)
 const comparison={mode:'offset',weights:{level:1}}
 assert.equal(await left.call('score',{dimensions:dims,comparison,current:first.current,reference:second.current}),-20)
 assert.deepEqual(await left.call('search',{dimensions:dims,comparison,candidates:[{...first,reference:second.current}]}),[{key:'west',score:-20}])
 await assert.rejects(left.call('score',{...metric,comparison,current:first.current}),failed)
 pipeline.close()
})

test('terms stay scoped, text search returns offsets only and callers cannot acquire records',async()=>{
 const {left,pipeline}=service()
 const entries=[{id:'a',label:'码头',aliases:['渡口'],within:'west'},{id:'b',label:'码头',within:'east'}]
 const query={mode:'object',entries,names:['码头','渡口',' 渡口 ','未登记']}
 assert.deepEqual(await left.call('terms',query),[{status:'ambiguous'},{status:'matched',id:'a'},
  {status:'matched',id:'a'},{status:'unavailable'}])
 const scoped=await left.call('terms',{...query,within:'east'})
 assert.deepEqual(scoped.slice(0,2),[{status:'matched',id:'b'},{status:'unavailable'}])
 assert.deepEqual(await left.call('locate',{text:'雾灯雾灯',needle:'灯'}),[1,3])
 assert.deepEqual(await left.call('locate',{text:'雾灯雾灯',needle:''}),[])
 await assert.rejects(left.call('terms',{...query,recordId:'private-canary'}),failed)
 assert.ok(!JSON.stringify(pipeline.report()).includes('private-canary'))
 pipeline.close()
})

test('a proposed parameter registration projects requested fields only and never publishes a catalog',async()=>{
 const {left,right,pipeline}=service()
 const catalog={tables:[{id:'LIGHT',fields:[]}]}
 const registrations=[{table_id:'LIGHT',field:{key:'energy',type:'INTEGER',label:'private-canary',required:true}}]
 const key='param.light.energy',keys=[key,'unknown',key]
 const input={catalog,registrations:[...registrations,...structuredClone(registrations)],keys},before=structuredClone(input)
 const result=await left.call('parameters',input)
 const expected={key,tableId:'LIGHT',field:'energy',type:'INTEGER',readOnly:false,required:true}
 assert.deepEqual(result,[expected,null,expected])
 assert.deepEqual(before,input)
 result[0].field='tamper'
 assert.equal((await right.call('parameters',input))[0].field,'energy')
 assert.deepEqual(await left.call('parameters',{catalog,keys}),[null,null,null])
 const other={table_id:'LIGHT',field:{key:'energy',type:'TEXT'}}
 await assert.rejects(left.call('parameters',{catalog,registrations:[...registrations,other],keys}),failed)
 await assert.rejects(left.call('parameters',{catalog:{tables:[{id:'LIGHT',fields:[],records:[]}]},keys}),failed)
 assert.ok(!JSON.stringify(pipeline.report()).includes('private-canary'))
 pipeline.close()
})

test('canonical declarations reject executable properties and hidden keys before accessing them',()=>{
 const source={a:[{v:1}],b:false},copy=serviceData.snapshot(source)
 source.a[0].v=2
 assert.equal(copy.a[0].v,1)
 assert.ok(Object.isFrozen(copy.a[0]))
 const cycle={};cycle.root=cycle
 let reads=0
 const get=()=>{reads++;return 'private-canary'}
 for(const row of [{toJSON:get},{nested:{get key(){return get()}}},new Array(1),cycle,
  {[Symbol('other')]:1},Object.defineProperty([],'0',{get,enumerable:true}),
  Object.defineProperty({},'hidden',{value:1})]){
  assert.throws(()=>serviceData.snapshot(row),{code:'SERVICE_INPUT'})
 }
 assert.equal(reads,0)
})

test('the compiled formula survives data changes only within a live scope, absent inputs are cleared',async()=>{
 const {pipeline,left}=service()
 const add=(rate,extra)=>left.call('calculate',{base:'amount',steps:[{op:'add',macro:'rate'}],values:{amount:2,rate,extra}})
 assert.equal(await add(1,'a'),3)
 assert.equal(await add(2,'b'),4)
 assert.equal(await add(null,'c'),null)
 assert.equal(await add(1,'different, unreferenced'),3)
 assert.equal(await add(0,'d'),2)
 const stats=pipeline.report()
 assert.deepEqual([stats.plans,stats.planHits,stats.graphs,stats.evaluated,stats.evaluationHits],[1,4,1,4,1])
 pipeline.reset()
 assert.equal(await add(1,'a'),3)
 assert.equal(pipeline.report().graphs,2)
 assert.equal(pipeline.report().evaluated,5)
 pipeline.close()
})

test('advancing a wave keeps only bounded, pure results and always checks current permission',async()=>{
 let allowed=true
 const queue=createWorkspaceQueries({tools:createServiceTools(),select:()=>assert.fail(),
  current:()=>true,permit:()=>allowed,capacity:2,retainAll:true})
 const view=queue.bind('MAP')
 const call=base=>view.call('calculate',{base})
 assert.equal(await call(1),1)
 assert.equal(await call(2),2)
 await assert.rejects(call(3),{code:'DISPATCH_BUSY'})
 queue.advance()
 assert.equal(await call(1),1)
 assert.equal(await call(3),3)
 assert.equal(queue.report().retained,2)
 assert.equal(queue.report().started,3)
 assert.equal(queue.report().reused,1)
 queue.advance()
 allowed=false
 await assert.rejects(call(1),{code:'DISPATCH_DENIED'})
 allowed=true
 assert.equal(await call(2),2)
 assert.equal(queue.report().started,4)
 queue.close()
})

test('a bound metric uses the same reference, aliases and chronological inputs as the public score tool',async()=>{
 const {left,pipeline}=service()
 const current={level:30},reference={level:20}
 for(const mode of ['difference','similarity','offset']){
  const comparison={mode,weights:{水深:1}}
  const plan=compileServiceScore({dimensions:dims,comparison,current:{水位:'now'},reference:{level:'start'}})
  assert.deepEqual(plan.refs,['now','start'])
  assert.equal(plan.evaluate({now:30,start:20}),await left.call('score',{dimensions:dims,comparison,current,reference}))
  assert.equal(plan.evaluate({now:30}),null)
 }
 const at=(at,level)=>({at,values:{level}})
 const spec={dimensions:dims,comparison:{mode:'trend',weights:{level:1}}}
 const plan=compileServiceScore({...spec,current:at('t2','c'),reference:[at('t0','a'),at('t1','b')]})
 const values={t0:0,t1:2,t2:4,a:10,b:20,c:30}
 const answer=await left.call('score',{...spec,current:at(4,30),reference:[at(0,10),at(2,20)]})
 assert.equal(answer,5)
 assert.equal(plan.evaluate(values),answer)
 assert.equal(plan.evaluate({...values,t2:2}),null)
 assert.equal(plan.evaluate({...values,get a(){assert.fail('getter')}}),null)
 assert.throws(()=>compileServiceScore({...spec,current:at('t2','c'),reference:[at('t0','a')]}))
 assert.throws(()=>compileServiceScore({...metric,current:{get level(){assert.fail('getter')}}}),{code:'SERVICE_INPUT'})
 pipeline.close()
})

test('search keeps separate ranked identities but shares a numeric projection with a direct score',async()=>{
 const {left,right,pipeline}=service()
 const candidates=Array.from({length:1024},(_,i)=>({key:'k'+i,current:{level:80}}))
 assert.equal(await right.call('score',{...metric,current:{level:80}}),100)
 const equal=await left.call('search',{...metric,candidates})
 assert.deepEqual(equal,candidates.map(({key})=>({key,score:100})))
 assert.deepEqual([pipeline.report().scores,pipeline.report().scoreHits],[1,1024])
 candidates[1].current.level=60
 candidates[2].current={}
 const next=await left.call('search',{...metric,candidates,order:'asc',min:0})
 assert.equal(next.length,1023)
 assert.deepEqual(next[0],{key:'k1',score:50})
 assert.equal(pipeline.report().scores,3)
 pipeline.reset()
 await left.call('score',{...metric,current:{level:80}})
 assert.equal(pipeline.report().scores,4)
 pipeline.close()
})
