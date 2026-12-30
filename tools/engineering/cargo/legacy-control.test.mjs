import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {product} from '../rebirth/product.mjs'

const {Runtime}=await product('engine/runtime.mjs')
const {initializeState}=await product('engine/materials.mjs')
const {bindItineraries}=await product('engine/itineraries.mjs')
const {characterOriginChanges}=await product('engine/character-identity.mjs')
const catalog=JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))
const H='T_DYN_HOLDINGS_INVENTORY',A='T_DYN_ACTIVITIES_LIFELINES'
const initial=initializeState(catalog,{world_ref:'local',session_ref:'one',branch_ref:'main'})
const committed=r=>assert.equal(r.status,'COMMITTED',r.error?.code)

test('control: SELL targets a named BAG independently of the same item key in Matrix holdings',()=>{
  const e=new Runtime(initial)
  e.registerTable('TestBags',[{key:'carry',type:'BAG'},{key:'money',type:'NUMBER'}])
  e.newRecord('TestBags',{carry:{草药:2},money:999},'buyer')
  for(const [owner_ref,balance] of [['buyer',20],['seller',10]])
    e.newRecord('T_DYN_CURRENCY_BALANCES',{owner_ref,currency_ref:'coin',balance},owner_ref)
  e.newRecord('X_ITEM_SPECS',{name:'草药',buy_price:4,sell_price:2,currency:'coin'},'herb')
  e.newRecord('X_SHOP_OFFERS',{item_ref:'herb',currency_ref:'coin',merchant_ref:'seller',sell_price:2,stock:10},'offer')
  e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'草药'},'herb')
  e.newRecord(H,{quantity:2,instance_name:'草药',item_ref:'herb'},'cargo')
  const sale={action:'SELL',actor:'buyer',item:'herb',offer:'offer',quantity:1}
  committed(e.transaction('sell',sale,()=>e.operators.SELL(sale)))
  assert.equal(e.get('TestBags#buyer.carry').草药,1)
  assert.equal(e.get('T_DYN_CURRENCY_BALANCES#buyer.balance'),22)
  assert.equal(e.record(H,'cargo').values.quantity,2)
})

test('control: itinerary cargo expects its courier directly, not an enclosing case',()=>{
  for(const container_ref of ['courier','case']){
    const e=new Runtime(initial)
    e.data.runtime.calendar={mode:'MONTH_FIXED',hour:23,minute:48}
    for(const id of ['shop','office'])e.newRecord('T_STATIC_PLACES',{name:id},id)
    e.newRecord('M_UNITS',{scope_world_id:'local',label:'min',dimension:'time',time_component:'minute'},'minutes')
    e.newRecord('T_STATIC_PLACE_LINKS',{from_place_ref:'shop',to_place_ref:'office',duration:8,duration_unit:'minutes'},'cross')
    e.newRecord('T_CHAR_DOSSIER',{name:'courier',current_location_ref:'shop'},'driver')
    for(const x of characterOriginChanges({entityId:'courier',dossierId:'driver',originId:'ref'}))
      e.newRecord(x.tableId,x.values,x.recordId)
    e.newRecord('T_SYS_ENTITIES',{kind:'item',instance_name:'箱'},'case')
    e.newRecord(H,{item_instance_ref:'case',instance_name:'箱',location_ref:'shop',container_ref:'courier'},'box')
    e.newRecord(H,{instance_name:'药',location_ref:'shop',container_ref},'cargo')
    e.newRecord(A,{name:'parcel',subject_ref:'courier',status:'计划',progress:0},'parcel')
    const plan={activity:'parcel',cargo:'cargo',actor:'courier',origin:'shop',destination:'office',
      link:'cross',station:'window',depart:1430,opens:1440,closes:1448,minutes:6}
    const binding=bindItineraries(e,{plans:[plan],observe:()=>({delay:0,revoked:false,allowed:true})})
    committed(e.transaction('signup',{},binding.register))
    committed(e.transaction('walk',{},()=>e.tick(20)))
    const item=e.record(H,'cargo').values
    assert.deepEqual([item.location_ref,item.container_ref],container_ref==='courier'?['office',null]:['shop','case'])
  }
})
