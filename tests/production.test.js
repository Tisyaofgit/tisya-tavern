import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {registerCalculations} from '../engine/factor-registry.mjs'
import {compileProduction,productionDiagnostics} from '../engine/production.mjs'
import {createTagRegistry} from '../engine/tag-system.mjs'
const registry=createTagRegistry([{manifest:{name:'test',version:'1',namespace:'test',package:'test',schema_version:'1'},enabled:true,poles:[],axes:[],chains:[],techniques:[],corpora:[],tags:['raw','made','new','rain'].map(id=>({id:'test.'+id,label:id}))}])
const a={min:0,max:100,label:'value',unit:'points'}
const f=expr=>({...a,expr,round:'nearest'})
const calculations={
 attributes:{base:a,stock:a,grade_0:a,units_0:a},
 factors:{short:{label:'low',value:3,when:{stat:'stock',max:1}},rain:{label:'rain',value:6,when:{tag:'test.rain',min:1}}},
 formulas:{price:f(['ADD','base','short']),quality:f(['SUBTRACT','grade_0','rain']),improved:f(['ADD','grade_0',8]),double:f(['MULTIPLY','improved',2])}
}
const cfg={calculations,currency:'unit',merchant:'stall',items:{
 raw:{name:'canary',tags:['test.raw'],origin:{place:'mill',batch:2,period:10,cap:3,base:10,price:'price',grade:80}},
 made:{name:'piece',tags:['test.made'],recipe:{inputs:[{item:'raw',units:1,tag:'test.raw'}],minutes:2,stamina:3,quality:'quality'}},
 next:{name:'new',tags:['test.new'],recipe:{inputs:[{item:'made',units:1,tag:'test.made'}],minutes:1,stamina:1,quality:'improved',minimum:85}}
}}
const compiled=compileProduction(cfg,registry)
function setup({rain=0,state,allow=()=>true}={}){
 const e=new Runtime(state)
 if(!state){
  e.data.runtime.calendar={year:1,day:1}
  for(const [table,fields] of Object.entries({T_DYN_CURRENCY_BALANCES:'owner_ref currency_ref balance:i',X_ITEM_SPECS:'name currency recipe:j stamina_cost:i',X_SHOP_OFFERS:'item_ref merchant_ref currency_ref buy_price:i stock:i condition:b',PLAYER:'bag:g energy:i'})){
   e.registerTable(table,fields.split(' ').map(c=>{const [key,t]=c.split(':');return {key,type:({i:'INTEGER',j:'JSON',g:'BAG',b:'BOOLEAN'})[t]||'TEXT'}}))
  }
  for(const id of ['player','stall'])e.newRecord('T_DYN_CURRENCY_BALANCES',{owner_ref:id,currency_ref:'unit',balance:100},id)
  e.newRecord('PLAYER',{energy:20,bag:{}},'player')
 }
 const api=compiled.install(e,{actor:'player',bag:'PLAYER#player.bag',stamina:'PLAYER#player.energy',observe:op=>({tags:{'test.rain':rain}}),allow})
 const buy=(n=1,q=api.quote('raw'),id)=>e.action('PRODUCTION_BUY',{item:'raw',quantity:n,stamp:q.stamp},id)
 const make=(item='made',trial=false)=>e.action('PRODUCTION_MAKE',{item,trial})
 const approve=sample=>e.action('PRODUCTION_APPROVE',{item:'next',sample})
 return {e,api,buy,make,approve}
}
function done(r){assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
function error(r,code){assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
test('registered expression graph, clamp, typed inputs, tag unknowns',()=>{
 const m=registerCalculations(calculations,registry)
 assert.equal(m.calculate('double',{grade_0:90}).value,100)
 assert.equal(m.calculate('quality',{grade_0:80},{'test.rain':2}).value,74)
 assert.throws(()=>m.calculate('quality',{grade_0:80}),{code:'FACTOR_UNKNOWN'})
 assert.throws(()=>m.calculate('quality',{grade_0:101}),{code:'FACTOR_INPUT'})
 assert.throws(()=>m.calculate('quality',{grade_0:90},{other:1}),{code:'FACTOR_TAG'})
 for(const expr of [['DIVIDE','grade_0',0],['ADD','double',1],['SCRIPT',1],['ABS','missing'],['ABS',1,2]]){
  assert.throws(()=>registerCalculations({...calculations,formulas:{double:f(expr)}},registry).calculate('double',{grade_0:90}))
 }
})
test('invalid recipe tag and dependency cycle fail registration',()=>{
 const c=structuredClone(cfg);c.items.made.recipe.inputs[0].tag='test.new'
 assert.throws(()=>compileProduction(c,registry),{code:'PRODUCTION_INPUT'})
 c.items.made.recipe.inputs[0].item='next'
 assert.throws(()=>compileProduction(c,registry),{code:'PRODUCTION_CYCLE'})
})
test('single stock source, reprice, replay and false condition',()=>{
 const {e,api,buy}=setup(),q=api.quote('raw')
 assert.equal(done(buy(1,q,'first')).trade.amount,10)
 assert.equal(buy(1,q,'first').status,'REPLAY')
 error(buy(1,q),'PRODUCTION_STALE')
 assert.equal(api.quote('raw').value,13)
 e.set('X_SHOP_OFFERS#raw.condition',false)
 error(buy(1,q),'PRODUCTION_CLOSED')
 error(e.action('BUY',{actor:'player',item:'raw',offer:'raw'}),'PRODUCTION_CLOSED')
 assert.equal(e.get('T_DYN_CURRENCY_BALANCES#player.balance'),90)
 assert.equal(e.get('T_DYN_CURRENCY_BALANCES#stall.balance'),110)
 assert.equal(e.get('X_SHOP_OFFERS#raw.stock'),1)
})
test('stock cap, no missed stock debt and no duplicate initialization',()=>{
 const {e,api,buy}=setup()
 done(e.transaction('tick',{},()=>e.tick(41)))
 assert.equal(api.quote('raw').stock,3)
 assert.equal(e.get('X_PRODUCTION_LOTS#raw.source').made,3)
 done(buy(3));const reload=setup({state:e.data})
 assert.equal(reload.api.quote('raw').stock,0)
 done(reload.e.transaction('next',{},()=>reload.e.tick(9)))
 assert.equal(reload.api.quote('raw').stock,2)
 reload.e.data.runtime.scope.world_ref='another'
 assert.throws(()=>reload.api.quote('raw'),{code:'PRODUCTION_SCOPE'})
})
test('insufficient funds, stamina and mismatched lot tags roll back',()=>{
 const {e,buy,make,api}=setup()
 e.set('T_DYN_CURRENCY_BALANCES#player.balance',1)
 error(buy(),'INSUFFICIENT_CURRENCY');assert.equal(api.quote('raw').stock,2)
 e.set('T_DYN_CURRENCY_BALANCES#player.balance',100);done(buy())
 e.set('PLAYER#player.energy',1)
 const before=JSON.stringify(e.data.tables)
 error(make(),'INSUFFICIENT_STAMINA')
 assert.equal(JSON.stringify(e.data.tables),before)
 const lots=structuredClone(e.get('X_PRODUCTION_LOTS#raw.owned'));lots[0].tags={}
 e.set('X_PRODUCTION_LOTS#raw.owned',lots);error(make(),'PRODUCTION_TAG')
 error(e.action('CRAFT',{item:'made'}),'PRODUCTION_MANAGED')
})
test('trial is retained, explicit adoption only, subsequent copy costs real inputs',()=>{
 const {e,buy,make,approve}=setup()
 done(buy(2));done(make());error(make('next'),'PRODUCTION_LOCK')
 const r=done(make('next',true));assert.equal(r.lot.grade,88)
 assert.equal(e.get('PLAYER#player.bag').new??0,0)
 done(approve(r.lot.id));error(approve(r.lot.id),'PRODUCTION_SAMPLE')
 error(make('next'),'PRODUCTION_STOCK')
 done(make());done(make('next'))
 assert.equal(e.get('PLAYER#player.bag').new,1)
 assert.equal(e.get('PLAYER#player.energy'),12)
})
test('weather once, bad sample cannot be adopted, no refund',()=>{
 const {e,buy,make,approve}=setup({rain:1})
 done(buy());done(make());const r=done(make('next',true))
 assert.equal(r.lot.grade,82);assert.equal(r.passed,false)
 error(approve(r.lot.id),'PRODUCTION_SAMPLE')
 assert.equal(e.get('PLAYER#player.bag').canary??0,0)
})
test('diagnostic is count only, synchronous and read only',()=>{
 const {e}=setup(),before=JSON.stringify(e.data)
 assert.equal(productionDiagnostics({}).stage,'empty')
 assert.equal(productionDiagnostics({tables:{X_PRODUCTION_RULES:{active:{}}}}).stage,'error')
 const d=productionDiagnostics(e.data);assert.equal(d.stage,'available')
 assert.equal(d.items,3);assert.doesNotMatch(JSON.stringify(d),/canary|stall|piece|player|test\./)
 assert.equal(JSON.stringify(e.data),before)
})
test('reopen via production runtime preserves registration and extends the inspection reader',async()=>{
 const {e,buy}=setup();done(buy())
 const opened=compiled.open(e.data,()=>({actor:'player',bag:'PLAYER#player.bag',stamina:'PLAYER#player.energy',observe:()=>({}),allow:()=>true}))
 assert.equal(opened.api.quote('raw').stock,1)
 const before=JSON.stringify(opened.e.data)
 assert.equal((await opened.readData()).production.stage,'available')
 assert.equal(JSON.stringify(opened.e.data),before)
 const changed=structuredClone(e.data)
 changed.tables.X_PRODUCTION_RULES.active.values.definition.currency='wrong'
 assert.throws(()=>setup({state:changed}),{code:'PRODUCTION_DEFINITION'})
})
