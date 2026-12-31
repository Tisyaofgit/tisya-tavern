import test from 'node:test'
import assert from 'node:assert/strict'
import {createServiceTools} from '../engine/service-tools.mjs'
import {serviceIndex} from '../engine/service-registry.mjs'
import {compileServiceModules} from '../engine/service-modules.mjs'
import {createServiceEngine} from '../engine/service-engine.mjs'
import {compileEvolution} from '../engine/evolution.mjs'
import {compileTerms} from '../engine/parameter-registry.mjs'
import {fixture as matrixFixture} from './workspace-fixture.mjs'

const directory=serviceIndex(createServiceTools())
const compile=modules=>compileServiceModules(modules,directory)
const each=['east','west','east']
const params={rate:'rate',power:{east:'eastQty',west:'westQty'}}
const boost=()=>({
 id:'boost',each,reads:['power','rate'],writes:['power'],
 run:async({item,values,tools})=>{
  assert.ok(['east','west'].includes(item))
  assert.deepEqual(Object.keys(values),['power','rate'])
  const next=await tools.add({base:values.power,steps:[{op:'add',value:String(values.rate)}]})
  return {changes:{power:next},output:{next,hidden:'private-canary'}}
 }
})
const module=(tasks,tool='calculate')=>({id:'MAP',params,tools:{add:tool},tasks})
function fixture(program,permit=()=>true){
 const reports=[],state={eastQty:2,westQty:2,rate:3}
 let commits=0
 const parameters=Object.fromEntries(Object.keys(state).map(k=>[k,{owner:'MAP',check:Number.isSafeInteger}]))
 const run=createServiceEngine({tasks:program.tasks,parameters,permit,diagnose:r=>reports.push(r),
  open:()=>({values:state,commit:({changes})=>{
   commits++
   Object.assign(state,changes)
   return changes
  }})})
 return {run,state,reports,commits:()=>commits}
}

test('a shorthand module expands once, pairs rows by item and shares the registered provider',async()=>{
 const seen=[]
 const end={id:'finish',each:['west','east'],needs:['boost'],reads:['power'],uses:[],
  run:({values,upstream,item,tools})=>{
   assert.equal(values.power,upstream.boost.next)
   assert.deepEqual(tools,{})
   seen.push(item);return {}
  }}
 const p=compile([module([end,boost()],'计算')]),f=fixture(p)
 assert.deepEqual(p.groups.get('MAP.boost'),['MAP.boost.east','MAP.boost.west'])
 assert.deepEqual(p.tasks[0].needs,['MAP.boost.west'])
 assert.deepEqual(p.tasks[2].uses,['calculate'])
 const result=await f.run({intentRef:'a',targets:p.groups.get('MAP.finish')})
 assert.deepEqual(result,{eastQty:5,westQty:5})
 assert.deepEqual(seen.sort(),['east','west'])
 const [r]=f.reports
 assert.deepEqual([r.started,r.waves,r.calls,r.computed,r.shared,f.commits()],[4,2,2,1,1,1])
 assert.doesNotMatch(JSON.stringify(r),/private-canary|eastQty/)
})

test('one target avoids sibling work and undeclared fields, outputs and tools stay hidden',async()=>{
 let seen=false
 const producer={...boost(),gives:{VIEW:['next']}}
 const reader={id:'VIEW',tasks:[{id:'inspect',each,needs:['MAP.boost'],run:args=>{
  assert.equal(args.item,'west')
  assert.deepEqual(args.upstream,{'MAP.boost':{next:5}})
  assert.deepEqual(args.values,{})
  assert.deepEqual(args.tools,{})
  assert.equal(args.call,undefined)
  seen=true;return {}
 }}]}
 const f=fixture(compile([module([producer]),reader]))
 assert.deepEqual(await f.run({intentRef:'b',targets:['VIEW.inspect.west']}),{westQty:5})
 assert.ok(seen)
 assert.equal(f.state.eastQty,2)
})

test('a single group can join a whole iteration or address one member under existing output grants',async()=>{
 const p=compile([module([boost(),{id:'total',needs:['boost'],uses:[],run:({upstream,item})=>{
  assert.equal(item,null)
  assert.equal(upstream['boost.east'].next+upstream['boost.west'].next,10)
  return {}
 }}]),{id:'OTHER',tasks:[{id:'end',needs:['MAP.boost.east'],run:({upstream})=>{
  assert.equal(upstream['MAP.boost.east'],null)
  return {}
 }}]}])
 assert.deepEqual(p.groups.get('MAP.total'),['MAP.total'])
 const f=fixture(p)
 await f.run({intentRef:'c'})
 assert.equal(f.commits(),1)
 assert.equal(f.reports[0].started,4)
})

test('a module cannot bypass formal owner grants or write via a read-only alias or a physical key',async()=>{
 for(const alias of ['rate','eastQty','power2']){
  const bad={...boost(),run:()=>({changes:{[alias]:7}})}
  const f=fixture(compile([{...module([bad]),params:{...params,power2:params.power}}]))
  await assert.rejects(f.run({intentRef:'d'}),{code:'WORK_WRITE'})
  assert.equal(f.commits(),0)
 }
 assert.throws(()=>fixture(compile([{...module([boost()]),id:'OTHER'}])),{code:'WORK_ACCESS'})
 const denied=fixture(compile([module([boost()])]),(_owner,key)=>key!=='calculate')
 await assert.rejects(denied.run({intentRef:'e'}),{code:'DISPATCH_DENIED'})
 assert.equal(denied.commits(),0)
})

test('aliases and duplicate items have a single stable signature, bindings and imported names affect it',async()=>{
 const original=module([boost()])
 const batch=compile([original])
 const other={...boost(),each:['east','west'],run:()=>({})}
 assert.equal(compile([module([other],'算式')]).signature,batch.signature)
 const edited=structuredClone(params)
 edited.power.east='rate'
 assert.notEqual(compile([{...module([other]),params:edited}]).signature,batch.signature)
 assert.notEqual(compile([module([other],'score')]).signature,batch.signature)
 original.tasks[0].writes.length=0
 original.tools.add='match'
 assert.deepEqual(await fixture(batch).run({intentRef:'f'}),{eastQty:5,westQty:5})
})

test('declaration labels reuse the service forms, gates and initial reads see only the selected aliases',async()=>{
 const visited=[]
 const gate=({item,values})=>{
  assert.deepEqual(values,{rate:3})
  return item==='west'
 }
 const run=({item,values})=>{visited.push(item);return {changes:{power:values.rate}}}
 const localized={标识:'MAP',模块参数:params,任务清单:[{
  标识:'copy',循环目标:each,读取字段:['rate'],初始快照:['rate'],写入字段:['power'],条件:gate,执行入口:run
 }]}
 const program=compile([localized])
 assert.equal(program.signature,compile([{id:'MAP',params,tasks:[{
  id:'copy',each,reads:['rate'],initial:['rate'],writes:['power'],when:gate,run
 }]}]).signature)
 const f=fixture(program)
 assert.deepEqual(await f.run({intentRef:'g'}),{westQty:3})
 assert.deepEqual(visited,['west'])
 assert.equal(f.reports[0].skipped,1)
 assert.throws(()=>compile([{...localized,id:'OTHER'}]),{code:'SERVICE_DEFINITION'})
})

test('a captured tool shortcut expires when the task completes, and change accessors cannot run',async()=>{
 let add,accessed=0
 const f=fixture(compile([module([{id:'scope',run:({tools})=>{add=tools.add;return {}}}])]))
 await f.run({intentRef:'h'})
 assert.throws(()=>add({base:5}),{code:'WORK_TOOL'})
 const bad={...boost(),run:()=>({changes:{get power(){accessed++;return 3}}})}
 const invalid=fixture(compile([module([bad])]))
 await assert.rejects(invalid.run({intentRef:'i'}),{code:'WORK_WRITE'})
 assert.equal(accessed,0)
 assert.equal(invalid.commits(),0)
})

test('localized binding terms survive until host resolution and cannot directly access the work registry',async()=>{
 const p=compile([{...module([boost()]),params:{rate:'增幅',power:{east:'东侧储备',west:'西侧储备'}}}])
 const [a,b]=p.tasks
 assert.deepEqual(a.reads,['东侧储备','增幅'])
 assert.deepEqual(b.writes,['西侧储备'])
 const result=await a.run({values:{东侧储备:2,增幅:3},call:()=>5})
 assert.deepEqual(result.changes,{东侧储备:5})
 assert.throws(()=>fixture(p),{code:'WORK_DEFINITION'})
})

test('invalid definitions reject oversize input, ambiguous names and undeclared shortcuts before execution',()=>{
 const row=boost(),one=module([row]),noop=()=>({})
 for(const patch of [
  {id:'a.b'}, {id:'constructor'}, {each:[]}, {each:['east.west']}, {each:Array(8193).fill('east')},
  {reads:['eastQty']}, {uses:['calculate']}, {owner:'OTHER'}, {needs:['missing']},
  {each:['north']},{initial:['power']},{each:undefined}
 ])assert.throws(()=>compile([module([{...row,...patch}])]))
 assert.throws(()=>compile([one,one]))
 assert.throws(()=>compile([module([row,row])]))
 assert.throws(()=>compile([module([row],'missing')]))
 assert.throws(()=>compile([module([{id:'watch',needs:['boost'],each:['north'],run:noop},row])]))
 assert.throws(()=>compile([{...module([{...row,writes:['a','b']}]),params:{...params,a:'same',b:'same'}}]),
  {code:'WORK_DUPLICATE_BINDING'})
 let accessed=0
 assert.throws(()=>compile([module([{...row,get run(){accessed++;return noop}}])]))
 assert.equal(accessed,0)
})

test('module slots pair clocks and thresholds by item, then join tasks across scopes in one transaction',async()=>{
 const pair=suffix=>({east:'east'+suffix,west:'west'+suffix})
 const bindings={power:pair('Qty'),mark:pair('Mark'),rank:pair('Rank'),online:pair('On'),seen:pair('Seen'),
  t:'time',gain:'rate',capacity:'cap',floor:'zero'}
 const slot={标识:'charge',循环目标:each,绑定字段:'power',前置任务:['advance'],
  时钟:{定位点:'t',结算游标:'mark',步长:2},等级字段:'rank',门槛:[{定位点:6,当前激活:'online',已经获得:'seen'}],
  条件:{全部成立:[{参数引用:'power',比较符:'lt',比较值引用:'capacity'}]},
  运算步骤:[{运算符:'add',参数引用:'gain',条件:{参数引用:'t',比较符:'gte',字面量:'2'}}],
  下限:{参数引用:'floor'},上限:{基值:'capacity',运算步骤:[{运算符:'subtract',参数引用:'gain'}]}}
 const rows={标识:'MAP',模块参数:bindings,槽位:[slot]}
 const check={id:'VIEW',tasks:[{id:'report',each,needs:['MAP.charge'],run:({upstream})=>{
  assert.deepEqual(upstream,{'MAP.charge':null});return {}
 }}]}
 const compileRows=()=>compileServiceModules([check,rows],directory,['advance','finish'])
 const p=compileRows()
 assert.deepEqual(p.groups.get('MAP.charge'),['MAP.charge.east','MAP.charge.west'])
 assert.deepEqual(p.tasks[1].needs,['MAP.charge.west'])
 assert.deepEqual(p.resolveNeeds(['VIEW.report','VIEW.report.east']),['VIEW.report.east','VIEW.report.west'])
 assert.deepEqual(p.slots[1].thresholds,[{at:6,active:'westOn',acquired:'westSeen'}])
 assert.ok([p.slots,p.slots[0],p.slots[0].clock,p.slots[0].steps[0].when].every(Object.isFrozen))
 slot.循环目标=['east','west']
 assert.equal(p.signature,compileRows().signature)
 slot.绑定字段='mark'
 const state={time:0,rate:3,cap:10,zero:0,eastQty:2,westQty:1,eastMark:0,westMark:2,
  eastRank:0,westRank:0,eastOn:false,westOn:false,eastSeen:false,westSeen:false}
 const parameters=Object.fromEntries(Object.entries(state).map(([k,v])=>[k,{owner:'MAP',check:x=>typeof x===typeof v}]))
 const advance={id:'advance',owner:'MAP',writes:['time'],run:()=>({changes:{time:4}})}
 const finish={id:'finish',owner:'MAP',needs:p.resolveNeeds(['VIEW.report']),run:()=>({})}
 let commits=0,report
 const run=createServiceEngine({tasks:[finish,...p.tasks,...compileEvolution({slots:p.slots}).tasks,advance],parameters,
  diagnose:r=>report=r,open:()=>({values:state,commit:({changes})=>{commits++;return changes}})})
 const result=await run({intentRef:'day1',targets:['finish']})
 assert.deepEqual(result,{time:4,eastQty:7,westQty:4,eastMark:4,westMark:4,eastRank:1,eastOn:true,eastSeen:true})
 assert.deepEqual([report.started,report.waves,commits],[6,4,1])
})

test('Matrix joins standalone tasks and a module slot group using localized terms in a single commit',async()=>{
 const {host,storage,owner}=await matrixFixture()
 const start=await storage.stat(owner)
 const permit=()=>true,current=()=>true
 const terms=compileTerms({permit,current,entries:[{id:'east',label:'东侧储备'},{id:'west',label:'西侧储备'}]})
 const quantity={owner:'MAP',check:Number.isSafeInteger}
 const cell=field=>({tableId:'T',recordId:'a',field})
 let visits=0
 const program=host.openServices({id:'cells',version:'1',permit,current,terms,
  parameters:{east:quantity,west:quantity},bindings:{east:cell('left'),west:cell('right')},
  tasks:[
   {id:'seed',owner:'MAP',reads:['东侧储备'],writes:['东侧储备'],run:({values})=>{
    visits++
    return {changes:{东侧储备:values.东侧储备+1}}
   }},
   {id:'finish',owner:'MAP',needs:['MAP.grow'],reads:['东侧储备','西侧储备'],run:({values})=>{
    visits++
    assert.deepEqual(values,{东侧储备:14,西侧储备:13})
    return {}
   }}
  ],
  modules:[{标识:'MAP',模块参数:{stock:{east:'东侧储备',west:'西侧储备'}},槽位:[
   {标识:'grow',循环目标:each,前置任务:['seed'],绑定字段:'stock',事件:'rain',运算步骤:[{运算符:'add',字面量:'3'}]}
  ]}]
 })
 const event={intentRef:'rain:1',input:{event:'rain'}}
 const [one,two]=await Promise.all(['finish','MAP.grow'].map(id=>program.run({...event,targets:[id]})))
 assert.deepEqual(one,two)
 assert.equal(one.status,'committed')
 assert.equal(visits,2)
 assert.equal((await storage.stat(owner)).revision,start.revision+1)
 const {left,right}=(await host.readDatabase()).state.tables.T.a.values
 assert.deepEqual([left,right],[14,13])
 program.close()
})

test('slot shorthand rejects ambiguous owners, unmapped names, duplicate targets, shared cursors and graph cycles',()=>{
 const slot={id:'charge',field:'power',each,event:'rate',steps:[{op:'add',macro:'rate'}]}
 const make=(patch={},overrides={},external=[])=>compileServiceModules([
  {id:'MAP',params,slots:[{...slot,...patch}],...overrides}
 ],directory,external)
 const p=make({needs:['before']},{tasks:[{id:'before',each,run:()=>({})}]})
 assert.deepEqual(p.slots[0].needs,['MAP.before.east'])
 assert.equal(p.slots[0].event,'rate')
 assert.throws(()=>p.resolveNeeds(['unknown']),{code:'WORK_MISSING'})
 for(const patch of [{owner:'OTHER'},{所属模块:'OTHER'},{field:'eastQty'},
  {when:{macro:'power',compare:'lt',valueMacro:'eastQty'}},{each:['north']},{each:[]},
  {max:{base:'unknown'}},{needs:['missing']},{thresholds:[{at:2,active:'other'}]}])assert.throws(()=>make(patch))
 assert.throws(()=>make({field:'rate'}),{code:'WORK_DUPLICATE_BINDING'})
 assert.throws(()=>make({},{slots:[{id:'a',field:'power',each,clock:{at:'now',cursor:'rate'}}],
  params:{...params,now:'tick'}}),{code:'WORK_DUPLICATE_BINDING'})
 for(const id of ['MAP.charge','MAP.charge.east'])assert.throws(()=>make({}, {},[id]))
 assert.throws(()=>make({needs:['before']},{tasks:[{id:'before',each,run:()=>({})}]},['before']))
 const cycle=make({needs:['after']},{tasks:[{id:'after',needs:['charge'],run:()=>({})}]})
 assert.throws(()=>fixture({tasks:[...cycle.tasks,...compileEvolution({slots:cycle.slots}).tasks]}),{code:'WORK_CYCLE'})
})

test('32 callers over 2048 targets share one read, one pure computation and one write without merging distinct cells',async()=>{
 const keys=Array.from({length:1024},(_,i)=>'k'+i)
 const fields=make=>Object.fromEntries(keys.map(key=>[key,make(key)]))
 const {tasks}=compile([{id:'FIELD',params:{amount:fields(k=>k)},tools:{calc:'计算'},tasks:[{
  id:'increase',each:[...keys,...keys],reads:['amount'],writes:['amount'],
  async run({tools,values}){
   const amount=await tools.calc({base:values.amount,steps:[{op:'add',value:'2'}]})
   return {changes:{amount}}
  }
 }]}])
 assert.equal(tasks.length,keys.length)
 let stats,opens=0,writes=0
 const run=createServiceEngine({
  tasks,parameters:fields(()=>({owner:'FIELD',check:Number.isSafeInteger})),limit:8,
  open:()=>{
   opens++
   return {values:fields(()=>10),commit:({changes})=>{
    writes++
    assert.deepEqual(changes,fields(()=>12))
    return {ok:true}
   }}
  },
  diagnose:row=>stats=row
 })
 await Promise.all(Array.from({length:32},(_,i)=>run({
  intentRef:'arrival',targets:tasks.slice(i*32,(i+1)*32).map(t=>t.id)
 })))
 const {waves,merged,calls,computed,shared,fields:written}=stats
 assert.deepEqual([opens,writes,waves,merged,calls,computed,shared,written],[1,1,1,31,1024,1,1023,1024])
})

test('a score cannot shadow a parameter after resolving its per-item mapping',()=>{
 const score={dimensions:[{id:'q',label:'q',min:0,max:100}],profile:{q:{min:0}},current:{q:'stock'}}
 const slot={id:'earn',field:'stock',each:['a','b'],event:'move',scores:{fit:score},
  when:{macro:'fit',compare:'gt',value:'0'},steps:[{op:'add',macro:'amount'}]}
 const fields={stock:{a:'left',b:'right'},amount:{a:'first',b:'fit'}}
 const setup=params=>compileServiceModules([{id:'SITE',params,slots:[slot]}],directory)
 assert.throws(()=>setup(fields),{code:'WORK_DUPLICATE_BINDING'})
 assert.throws(()=>setup({...fields,fit:'extra'}),{code:'WORK_DUPLICATE_BINDING'})
 const {slots}=setup({...fields,amount:{a:'first',b:'second'}})
 assert.deepEqual(compileEvolution({slots}).tasks[1].reads,['right','second'])
})
