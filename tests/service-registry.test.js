import {compileTerms} from '../engine/parameter-registry.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './workspace-fixture.mjs'
import {createServiceTools} from '../engine/service-tools.mjs'
import {serviceIndex,workForms} from '../engine/service-registry.mjs'
import {createParameterRegistry} from '../engine/parameter-registry.mjs'
import {compileEvolution,evolutionForms} from '../engine/evolution.mjs'
import {safeDataInspection} from '../inspection-report.js'

const current=()=>true,permit=()=>true,common={current,permit,id:'station',version:'a'}
const cell={tableId:'T',recordId:'a',field:'left'}
const parameter={owner:'RULE',check:Number.isFinite}

test('registered forms have exactly one owner per field, and no public data or handlers',async()=>{
 const {host}=await fixture()
 const catalog=host.serviceRegistry
 assert.equal(catalog.tools.length,7)
 assert.deepEqual(catalog.forms,[...Object.values(workForms),...evolutionForms])
 for(const {id,form} of catalog.tools){
  assert.equal(catalog.describe(id).id,id)
  assert.equal(catalog.describe(id).compute,undefined)
  assert.ok(Object.isFrozen(form.fields))
 }
 for(const {fields,required} of [...catalog.forms,...catalog.tools.map(t=>t.form)]){
  assert.ok(required.every(k=>fields.includes(k)))
  for(const field of fields)assert.equal(catalog.parameter(field)?.id,field)
 }
 assert.equal(catalog.describe(' ＣＡＬＣＵＬＡＴＥ ').id,'calculate')
 assert.equal(catalog.parameter('优先度').id,'priority')
 assert.equal(catalog.parameter('上限').id,'max')
 assert.ok(!JSON.stringify(catalog).includes('recordId'))
})

test('aliases share a permission check, normalized input and a single computation, never a second write',async()=>{
 const {host}=await fixture()
 const allow=(_owner,key,mode)=>mode==='tool'&&key==='calculate'
 const q=host.openQueries({current,permit:allow,services:true}),a=q.bind('A'),b=q.bind('B')
 const args={base:2,steps:[{op:'add',value:'3'}]}
 const cn={基础值:2,运算步骤:[{运算符:'add',字面量:'3'}]}
 assert.deepEqual(await Promise.all([a.call('计算',cn),b.call('calculate',args)]),[5,5])
 assert.equal(q.report().started,1)
 await assert.rejects(a.call('算式',{...cn,base:2}),{code:'DISPATCH_FAILED'})
 await assert.rejects(a.call('搜索',{}),{code:'DISPATCH_DENIED'})
 const program=host.openServices({...common,parameters:{n:parameter},bindings:{n:cell},tasks:[{
  标识:'a',所属模块:'RULE',优先度:4,读取字段:['n'],写入字段:['n'],调用工具:['计算','calculate'],
  执行入口:async({call,values})=>({changes:{n:values.n+await call('算式',cn)}})
 }]})
 await program.run({事件标识:'first',请求任务:['a']})
 assert.equal((await host.readDatabase()).state.tables.T.a.values.left,15)
 q.close();program.close()
})

test('same function, canonical key or normalized alias cannot be registered twice',()=>{
 const tool={pure:true,compute:x=>x,validate:()=>true}
 const bad=[
  {Calculate:tool},{b:{...tool,aliases:[' ＣＡＬＣＵＬＡＴＥ ']}},{a:tool,b:tool},
  {a:{...tool,aliases:['搜索']}},{a:{...tool,fields:['bad']}},
  {a:{...tool,parameters:[{id:'cost',label:'上限',type:'number'}],fields:['cost']}},
  {a:{...tool,parameters:[{id:'x',label:'总数',aliases:['base'],type:'number'}],fields:['x']}},
  {a:{...tool,compute:createServiceTools().calculate.compute}}
 ]
 for(const entry of bad)assert.throws(()=>createServiceTools(entry))
 const tools=createServiceTools({echo:{...tool,label:'复述',parameters:[{id:'line',type:'text',label:'行文'}],fields:['line'],required:['line']}})
 assert.equal(serviceIndex(tools).api.describe('复述').id,'echo')
 assert.deepEqual(serviceIndex(tools).input('echo',{行文:'a'}),{line:'a'})
 assert.equal(serviceIndex(createServiceTools()).api.describe('复述'),null)
})

test('one normalized evolution declaration gives one version even with field aliases',()=>{
 const canonical=compileEvolution({slots:[{id:'earn',owner:'RULE',field:'n',event:'rain',steps:[{op:'add',value:'1'}]}]})
 const local=compileEvolution({槽位:[{标识:'earn',所属模块:'RULE',绑定字段:'n',事件:'rain',运算步骤:[{运算符:'add',字面量:'1'}]}]})
 assert.equal(canonical.signature,local.signature)
 assert.throws(()=>compileEvolution({槽位:[],slots:[]}),{code:'EVOLUTION_DEFINITION'})
})

test('a catalog refuses two owners for a coordinate and keeps qualified field names separate',()=>{
 const table={id:'A',fields:[{key:'x',type:'NUMBER'}]}
 assert.throws(()=>createParameterRegistry({tables:[table,table]}))
 assert.throws(()=>createParameterRegistry({tables:[{id:'A',fields:[...table.fields,{key:'x',type:'TEXT'}]}]}))
 const tables=[{id:'A#b',fields:[{key:'c'}]},{id:'A',fields:[{key:'b#c'}]}]
 const parameter_bindings=tables.map((t,i)=>({parameter_key:'k'+i,binding_id:'b'+i,table_id:t.id,field_key:t.fields[0].key}))
 const parameter_definitions=parameter_bindings.map(b=>({parameter_key:b.parameter_key,field_binding_ref:b.binding_id}))
 const index=createParameterRegistry({tables,parameter_bindings,parameter_definitions})
 assert.equal(index.forField('A#b','c').parameter_key,'k0')
 assert.equal(index.forField('A','b#c').parameter_key,'k1')
})

test('revocation at a wave barrier withholds released facts and rejects the whole operation',async()=>{
 const {host}=await fixture()
 let granted=true,seen=false
 const group=host.openServices({...common,permit:owner=>owner!=='RULE'||granted,parameters:{n:parameter},bindings:{n:cell},tasks:[
  {id:'early',owner:'RULE',reads:['n'],gives:{B:['v']},run:({values})=>({output:{v:values.n}})},
  {id:'slow',owner:'C',async run(){await new Promise(r=>setImmediate(r));granted=false;return {}}},
  {id:'child',owner:'B',needs:['early'],run(){seen=true;return {}}}
 ]})
 await assert.rejects(group.run({intentRef:'private'}),{code:'WORK_ACCESS'})
 assert.equal(seen,false)
})

test('only admitted evolution slots contribute to aggregate step counts',async()=>{
 const {host}=await fixture()
 const group=host.openServices({...common,parameters:{n:parameter},bindings:{n:cell},evolution:{slots:[
  {id:'earn',owner:'RULE',field:'n',event:'rain',steps:[{op:'add',value:'1'}]}
 ]},tasks:[{id:'note',owner:'RULE',run:()=>({records:[{kind:'history',code:'EVOLUTION_APPLIED',count:99}]})}]})
 await group.run({intentRef:'note',targets:['note']})
 assert.equal(safeDataInspection({dispatch:host.dispatchReport()}).services.applied,0)
})

test('a definition alias cannot silently take an existing machine ID, even if its label differs',()=>{
 const entries=[{id:'power',label:'电源'},{id:'load',label:'负载',aliases:['ＰＯＷＥＲ']}]
 assert.throws(()=>compileTerms({entries,current}),{code:'TERM_COLLISION'})
 assert.throws(()=>compileTerms({entries:entries.reverse(),current}),{code:'TERM_COLLISION'})
 assert.doesNotThrow(()=>compileTerms({entries,mode:'object',current}))
})

test('one directory binds two cells, one batch and one read-only queue without sharing access',async()=>{
 const {host,owner,storage,create}=await fixture()
 let calls=0
 const registry=host.registerServices({
  parameters:[{标识:'stock',显示名:'库存',数据类型:'integer'}],
  tools:{supply:{pure:true,fields:['stock'],required:['stock'],compute:({stock})=>{calls++;return stock+2},validate:Number.isSafeInteger}}
 })
 const config={...common,registry,parameters:{n:{所属模块:'MAP',定义引用:'库存'},m:{owner:'MAP',ref:'stock'}},
  bindings:{n:cell,m:{...cell,field:'right'}},
  modules:[{id:'MAP',params:{power:{east:'n',west:'m'}},tools:{add:'supply'},tasks:[
   {id:'boost',each:['east','west','east'],reads:['power'],writes:['power'],
    run:async({values,tools})=>({changes:{power:await tools.add({库存:values.power})}})}
  ]}]}
 const group=host.openServices(config)
 assert.equal(group.registry.parameter('stock'),registry.parameter('库存'))
 assert.throws(()=>host.openServices({...config,tools:{}}))
 assert.throws(()=>host.openServices({...config,parameters:{n:{owner:'MAP',ref:'unknown'},m:parameter}}))
 assert.throws(()=>host.openServices({...config,parameters:{n:{...parameter,ref:'stock'},m:parameter}}))
 assert.throws(()=>host.openServices({...config,tasks:[{id:'MAP.boost',owner:'MAP',run:()=>({})}]}))
 const before=await storage.stat(owner)
 const [one,two]=await Promise.all([['MAP.boost'],['MAP.boost.east']].map(targets=>group.run({intentRef:'wind',targets})))
 assert.equal(one.status,'committed')
 assert.deepEqual(one,two)
 assert.equal(calls,1)
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 const {left,right}= (await host.readDatabase()).state.tables.T.a.values
 assert.deepEqual([left,right],[12,12])
 assert.equal((await group.run({intentRef:'wind',targets:['MAP.boost.west','MAP.boost.east']})).status,'replay')
 await group.run({intentRef:'next',targets:['MAP.boost.west']})
 const rest=(await host.readDatabase()).state.tables.T.a.values
 assert.deepEqual([rest.left,rest.right],[12,14])
 const queue=host.openQueries({registry,current,permit:owner=>owner==='MAP'})
 assert.equal(await queue.bind('MAP').call('supply',{stock:5}),7)
 await assert.rejects(queue.bind('SECRET').call('supply',{stock:5}),{code:'DISPATCH_DENIED'})
 assert.equal(calls,3)
 assert.throws(()=>create().openServices(config))
 queue.close();group.close()
 host.leaveChat()
 assert.throws(()=>host.openServices(config),{code:'SERVICE_DEFINITION'})
})

test('shared field references also go through the parameters tool without changing the original schema',async()=>{
 const {host}=await fixture()
 const q=host.openQueries({current,permit,services:true}),view=q.bind('MAP')
 const catalog={tables:['A','B'].map(id=>({id,fields:[]}))}
 const registrations=[{table_id:'A',ref:'stock'},{atom:'stock',field:{key:'quantity',type:'NUMBER'}},{table_id:'B',ref:'stock'}]
 const keys=['param.a.quantity','param.b.quantity']
 const rows=await view.call('parameters',{catalog,registrations,keys})
 assert.deepEqual(rows.map(r=>[r.tableId,r.atomId]),[['A','stock'],['B','stock']])
 assert.deepEqual(await view.call('parameters',{catalog,keys}),[null,null])
 q.close()
})
