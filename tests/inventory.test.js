import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {compileAssemblies} from '../engine/object-assemblies.mjs'
import {compileProduction} from '../engine/production.mjs'
import {inventoryDataReader,inventoryDiagnostics} from '../engine/inventory.mjs'
import {createTagRegistry} from '../engine/tag-system.mjs'
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const no=(r,code)=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
const shape=(id,capacity,keep)=>({id,name:'PRIVATE-'+id,capacity,keep,minutes:2,unit:'unit',grade:80,dose:1,tags:['test.'+id]})
const inv={slots:['top','middle','case','spare'],types:[shape('raw',2,true),shape('tool',2,true),shape('extra',1,false),{...shape('mix',1,false),product:true}],seeds:[
 {id:'a',type:'raw',slot:'middle',owner:'ada',source:'lot-a'},
 {id:'b',type:'raw',slot:'top',owner:'bob',source:'lot-b'},
 {id:'c',type:'tool',slot:'case',owner:'desk',loanMinutes:5,source:'unit-c'},
 {id:'d',type:'extra',owner:'ada',source:'lot-d'}]}
const cfg={id:'case',inventory:inv}
const registry=createTagRegistry([{manifest:{name:'test',version:'1',namespace:'test',package:'test',schema_version:'1'},enabled:true,poles:[],axes:[],chains:[],techniques:[],corpora:[],tags:inv.types.map(t=>({id:t.tags[0],label:t.name}))}])
const range={min:0,max:100,label:'value',unit:'units'}
const data={merchant:'desk',currency:'unit',calculations:{attributes:{base:range,grade_0:range,grade_1:range,units_0:range,units_1:range},factors:{},formulas:{fee:{...range,round:'nearest',expr:['ADD','base',1]},grade:{...range,round:'nearest',expr:['MIN','grade_0','grade_1']}}},items:{}}
for(const t of inv.types.filter(x=>x.id!=='tool'))data.items[t.id]={name:t.name,tags:t.tags,...(t.product?{recipe:{inputs:['raw','extra'].map(item=>({item,units:1,tag:'test.'+item})),minutes:4,stamina:2,quality:'grade'}}:{origin:{place:'stall',batch:1,period:200,cap:1,base:5,grade:80,price:'fee'}})}
function setup({state,allow=()=>true,energy=5,conf=cfg,source=data}={}){
 const e=new Runtime(state)
 if(!state){
  e.data.runtime.scope={world_ref:'town',branch_ref:'draft',session_ref:'demo'}
  e.data.runtime.calendar={hour:5,minute:50}
  for(const [t,fields]of Object.entries({X_ITEM_SPECS:'name currency recipe:j stamina_cost:i',X_SHOP_OFFERS:'item_ref merchant_ref currency_ref buy_price:i stock:i condition:b',PLAYER:'bag:g energy:i'})){
   e.registerTable(t,fields.split(' ').map(s=>{const [key,t]=s.split(':');return {key,type:({j:'JSON',i:'INTEGER',g:'BAG',b:'BOOLEAN'})[t]??'TEXT'}}))
  }
  e.newRecord('PLAYER',{energy,bag:{}},'ada')
 }
 const production=compileProduction(source,registry).install(e,{actor:'ada',bag:'PLAYER#ada.bag',stamina:'PLAYER#ada.energy',observe:()=>({}),allow:()=>true})
 const c=compileAssemblies(conf),api=c.bind(e,{production,authorize:allow})
 if(!state)ok(api.execute('open',e.data.runtime.revision,{action:'register',approve:c.preview.signature}))
 const rev=()=>e.data.runtime.revision
 const cmd=(verb,args={})=>({action:'inventory',actor:'ada',proof:'PRIVATE-PROOF',verb,...args})
 let n=0
 const doIt=(verb,x,args={})=>api.execute('op'+rev()+'_'+(++n),rev(),cmd(verb,{...(x?{ref:x}:{}),...args}))
 const [a,b,c1,d]=['a','b','c','d'].map(api.initialRef)
 const make=(inputs=[a,d])=>doIt('make',null,{product:'mix',inputs})
 return {e,api,a,b,c:c1,d,doIt,rev,cmd,make}
}
const trial=(name,f)=>test('inventory / '+name,f)
trial('partial use, put back, reread from same stable ID',()=>{
 const {api,a,e,doIt}=setup()
 ok(doIt('take',a));assert.equal(api.at('middle').length,0);ok(doIt('use',a))
 ok(doIt('store',a,{slot:'middle'}))
 const r=setup({state:e.data});assert.equal(r.api.at('middle')[0].ref,a);assert.equal(r.api.read(a).remaining,1)
 assert.equal(r.api.trace(a,3).before.remaining,1);assert.equal(r.api.carried('ada').length,1)
})
trial('same label does not grant custody',()=>{
 const {api,b,doIt}=setup();assert.equal(api.lookup('PRIVATE-raw').status,'ambiguous')
 no(doIt('take',b),'INVENTORY_OWNER');assert.equal(api.read(b).remaining,2)
})
trial('empty container persists, exhausted consumable closes',()=>{
 const {api,a,d,doIt}=setup();ok(doIt('take',a));ok(doIt('use',a));ok(doIt('use',a))
 no(doIt('use',a),'INVENTORY_EMPTY');ok(doIt('store',a,{slot:'middle'}))
 ok(doIt('use',d));assert(!api.read(d).active);no(doIt('use',d),'OBJECT_CLOSED')
})
trial('shelf occupancy failure restores bag',()=>{
 const {a,doIt,e}=setup();ok(doIt('take',a));const before=structuredClone(e.data.tables)
 no(doIt('store',a,{slot:'top'}),'INVENTORY_OCCUPIED');assert.deepEqual(e.data.tables,before)
})
trial('reserved return cannot be obstructed and tool has finite charges',()=>{
 const {a,c,api,doIt}=setup();ok(doIt('borrow',c));ok(doIt('take',a));no(doIt('store',a,{slot:'case'}),'INVENTORY_OCCUPIED')
 ok(doIt('use',c));ok(doIt('use',c));no(doIt('use',c),'INVENTORY_EMPTY')
 ok(doIt('return',c));assert.equal(api.at('case')[0].remaining,0);assert.equal(api.read(c).holder,'desk')
 no(doIt('borrow',c),'INVENTORY_OWNER')
})
trial('lease boundary prevents overtime but never prevents restitution',()=>{
 const {e,c,api,doIt}=setup();ok(doIt('borrow',c));ok(e.transaction('wait',{},()=>e.tick(4)))
 no(doIt('use',c),'INVENTORY_DUE');ok(e.transaction('late',{},()=>e.tick(8)));ok(doIt('return',c))
 assert.equal(api.at('case')[0].owner,'desk');assert.equal(api.trace(c,2).before.loan.proof,'PRIVATE-PROOF')
})
trial('a routine assembly verb cannot bypass inventory',()=>{
 const {api,a,rev}=setup()
 no(api.execute('force',rev(),{action:'transfer',ref:a,actor:'ada',to:'bob',proof:'x'}),'OBJECT_MANAGED')
})
trial('server proof required and scoped to this action',()=>{
 const {doIt,c,a}=setup({allow:({verb})=>verb==='take'})
 no(doIt('borrow',c),'INVENTORY_DENIED');ok(doIt('take',a));no(doIt('use',a),'INVENTORY_DENIED')
})
trial('recipe consumes exact references once, no extra stock',()=>{
 const {a,d,e,api,doIt,make}=setup()
 ok(doIt('take',a));ok(doIt('use',a));const start=e.clock().ordinal()
 const {created,minutes}=ok(make())
 assert.equal(minutes,4);assert.equal(e.clock().ordinal(),start+4);assert.equal(api.read(a).remaining,0)
 assert.equal(api.read(d).active,false);assert.equal(api.read(created).grade,80)
 assert.deepEqual(api.read(created).source.inputs.map(b=>b.id),[a,d])
 assert.equal(e.get('PLAYER#ada.energy'),3);assert(!Object.values(e.get('PLAYER#ada.bag')).some(Boolean))
 for(const k of ['raw','extra','mix'])assert.deepEqual(e.record('X_PRODUCTION_LOTS',k).values.owned,[])
 no(make(),'INVENTORY_EMPTY');ok(doIt('use',created));no(doIt('use',created),'OBJECT_CLOSED')
})
trial('materials must be carried, correctly tagged and owned',()=>{
 const {a,b,d,e,doIt,make}=setup();no(make(),'INVENTORY_CUSTODY');ok(doIt('take',a))
 const before=structuredClone(e.data.tables)
 no(make([a,b]),'INVENTORY_INGREDIENT');no(make([a,a]),'INVENTORY_REF');no(make([d,a]),'INVENTORY_INGREDIENT')
 assert.deepEqual(e.data.tables,before)
})
trial('late failure restores stamina, lots, clock and receipts',()=>{
 const {a,e,doIt,make}=setup();ok(doIt('take',a));const before=structuredClone(e.data.tables)
 e.clockListeners.push(()=>{throw Error('stop')})
 const at=e.clock().ordinal();assert.equal(make().status,'FAILED');assert.equal(e.clock().ordinal(),at)
 assert.deepEqual(e.data.tables,before)
})
trial('insufficient stamina undoes staging of all materials',()=>{
 const {e,a,doIt,make}=setup({energy:1});ok(doIt('take',a));const before=structuredClone(e.data.tables)
 assert.equal(make().status,'FAILED');assert.deepEqual(e.data.tables,before)
})
trial('recipe replay after reopen returns original receipt, stale and cross-branch blocked',()=>{
 const {e,a,d,cmd,api,doIt,rev}=setup();ok(doIt('take',a));const r=rev(),v=cmd('make',{product:'mix',inputs:[a,d]})
 const result=ok(api.execute('first',r,v)),q=setup({state:e.data})
 assert.equal(q.api.execute('first',r,v).receipt.result.created,result.created)
 no(q.api.execute('late',r,v),'OBJECT_STALE')
 q.e.data.runtime.scope.branch_ref='elsewhere'
 assert.throws(()=>q.api.read(a),{code:'OBJECT_SCOPE'})
})
trial('cannot alter a recipe with extra sources',()=>{
 const {e,a,d,b,doIt,make}=setup();ok(doIt('take',a));const before=structuredClone(e.data.tables)
 no(make([a,d,b]),'INVENTORY_RECIPE');assert.deepEqual(e.data.tables,before)
})
trial('reject invalid inventory and overlapping seeds',()=>{
 for(const change of [c=>c.types[0].capacity=0,c=>c.seeds[0].slot='top',c=>c.seeds[0].type='mix',c=>c.types[1].keep=false,c=>c.seeds[0].id='b']){
  const copy=structuredClone(cfg);change(copy.inventory);assert.throws(()=>compileAssemblies(copy))
 }
})
trial('diagnostics are read only and never expose IDs, proofs or names',async()=>{
 const {e,c,doIt}=setup();ok(doIt('borrow',c));let rev=e.data.runtime.revision
 const out=await inventoryDataReader(e,async()=>({prior:2}))()
 assert.equal(out.inventory.reserved,1);assert(!/PRIVATE|ada|desk|case|lot-/.test(JSON.stringify(out)))
 assert.equal(e.data.runtime.revision,rev);assert.equal(inventoryDiagnostics({tables:{}}).stage,'empty')
})
trial('a reported spill debits only opened ingredients, with no product',()=>{
 const {a,d,e,api,doIt}=setup();ok(doIt('take',a))
 const r=ok(doIt('spill',null,{product:'mix',inputs:[a]}))
 assert.equal(r.created,null);assert.equal(r.minutes,2);assert.equal(api.read(a).remaining,1)
 assert.equal(api.read(d).remaining,1);assert.equal(e.get('PLAYER#ada.energy'),3)
 assert.equal(api.lookup('PRIVATE-mix').status,'unknown')
})
trial('transfer changes both indexes while borrowed items cannot be gifted',()=>{
 const {c,d,api,doIt}=setup();ok(doIt('give',d,{to:'bob'}));assert.equal(api.carried('bob')[0].ref,d)
 no(doIt('use',d),'INVENTORY_CUSTODY')
 ok(doIt('borrow',c));no(doIt('give',c,{to:'bob'}),'INVENTORY_OWNER')
})
trial('staged production leaves prior lots and bag contents intact',()=>{
 const {e,api,a,doIt,make}=setup()
 const prior={id:'older',item:'raw',units:2,grade:10,tags:{'test.raw':1}}
 ok(e.transaction('seed',{},()=>{
  e.set(['X_PRODUCTION_LOTS','raw','owned',[]],[prior]);e.bagChange('PLAYER#ada.bag','PRIVATE-raw',2)
 }))
 ok(doIt('take',a));const x=api.read(ok(make()).created)
 assert.equal(x.grade,80);assert.equal(x.source.inputs[0].id,a)
 assert.deepEqual(e.record('X_PRODUCTION_LOTS','raw').values.owned,[prior])
 assert.equal(e.get('PLAYER#ada.bag')['PRIVATE-raw'],2)
})
trial('large shelf insertion touches only the referenced item and current indexes',()=>{
 const conf=structuredClone(cfg)
 for(let i=0;i<200;i++){
  const slot='bin'+i;conf.inventory.slots.push(slot)
  conf.inventory.seeds.push({id:'item'+i,type:'raw',slot,owner:'ada',source:'origin'})
 }
 const {api,a,e,doIt}=setup({conf})
 const saved=e.rows('X_OBJECT_INSTANCES')[api.initialRef('item199')]
 ok(doIt('take',a));assert.equal(saved,e.rows('X_OBJECT_INSTANCES')[api.initialRef('item199')])
 assert.equal(api.at('bin199').length,1);assert.equal(api.carried('ada').length,2)
})
