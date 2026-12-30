import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {product} from '../rebirth/product.mjs'
import {custody} from './custody.mjs'

const {Runtime}=await product('engine/runtime.mjs')
const {initializeState}=await product('engine/materials.mjs')
const {projectJourneyInventory}=await product('engine/journey-projection.mjs')
const api={...await product('engine/prompt-boundary.mjs'),...await product('engine/object-identity.mjs')}
const catalog=JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))
const H='T_DYN_HOLDINGS_INVENTORY', E='T_SYS_ENTITIES', L='M_LIST_VALUES'
const scope={audience:'author',world_ref:'river',session_ref:'now',branch_ref:'main'}
const e=new Runtime(initializeState(catalog,scope))
for(const id of ['a','b','sword','twin'])e.newRecord(E,{kind:id.length===1?'character':'item'},id)
for(const id of ['bank','hall'])e.newRecord('T_STATIC_PLACES',{name:id},id)
e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'剑'},'blade')
function put(id,instance,owners,holders,place,tier){
  function links(field,people){
    return people.map((person,i)=>e.newRecord(L,{owner_table:H,owner_row_uuid:id,
      owner_field:field,sequence:i,item_type:'reference',target_table:E,target_row_uuid:person},id+field+i))
  }
  e.newRecord(H,{item_instance_ref:instance,item_ref:'blade',instance_name:'旧剑',
    owner_ref:links('owner_ref',owners),holder_ref:links('holder_ref',holders),
    quantity:1,location_ref:place,storage_tier:tier},id)
}
put('old','sword',['a','b'],['a'],'bank','TIER_3_STORED')
const before=structuredClone(e.data)
e.newRecord('M_WORLD_TIME',{owner_table:H,owner_row_uuid:'old',owner_field:'holding_end',
  precision:'tick',tick:5,value_state:'known'},'end')
e.set([H,'old','holding_end',[]],'end')
put('now','sword',['a','b'],['b'],'hall','TIER_2_CARRIED')
put('other','twin',['a'],['a'],'bank','TIER_3_STORED')
const state=e.data
const probe=(opts={})=>custody({state,api,scope,actor:'a',current:()=>true,...opts})
const deny=/CUSTODY_UNAVAILABLE/
const rule=x=>x.held && x.tier==='TIER_2_CARRIED' && x.location==='hall'

test('control: native owner view still includes a closed period',()=>{
  const items=projectJourneyInventory({state},'a').items.map(x=>x.id)
  assert.deepEqual(items.sort(),['now','old','other'])
})
test('the old hiding place cannot move a sword back or restore custody',()=>{
  const memory=probe({state:before}).read('sword').location
  assert.equal(memory,'bank')
  const view=probe({canUse:rule})
  assert.deepEqual(view.read('sword'),{instance:'sword',item:'blade',quantity:1,
    location:'hall',tier:'TIER_2_CARRIED',owned:true,held:false,usable:false})
  assert.equal(view.read('twin').location,'bank')
  assert.equal(view.read('twin').usable,false)
  assert.equal(probe({actor:'b',canUse:rule}).read('sword').usable,true)
  assert.deepEqual(view.report(),{checks:3,errors:0})
})
test('two active periods for one copy are never summed or resolved by order',()=>{
  const copy=structuredClone(state), row=copy.tables[H].old
  delete row.values.holding_end
  delete row.states.holding_end
  const view=probe({state:copy})
  assert.throws(()=>view.read('sword'),deny)
  assert.equal(view.read('twin').quantity,1)
  assert.deepEqual(view.report(),{checks:2,errors:1})
})
test('unknown amount, zero stock and missing rules remain distinct',()=>{
  const copy=structuredClone(state), row=copy.tables[H].now
  row.values.quantity=0
  const read=()=>probe({state:copy,actor:'b',canUse:()=>true}).read('sword')
  assert.equal(read().quantity,0)
  assert.equal(read().usable,false)
  row.states.quantity='unknown'
  assert.equal(read().quantity,null)
  assert.equal(read().usable,null)
  for(const canUse of [undefined,()=>1,()=>null])assert.equal(probe({actor:'b',canUse}).read('sword').usable,null)
})
test('invisible place cannot leak to a condition or a report',()=>{
  const limited={...api,matrixRecordVisible:(s,t,...rest)=>t!=='T_STATIC_PLACES'&&api.matrixRecordVisible(s,t,...rest)}
  let invoked=false
  const view=probe({api:limited,canUse:()=>{invoked=true;return true}})
  const x=view.read('sword')
  assert.equal(x.location,null)
  assert.equal(x.usable,null)
  assert.equal(invoked,false)
  assert.doesNotMatch(JSON.stringify(view.report()),/hall|bank|sword/)
})
test('foreign lists, wrong targets and unavailable views do not grant access',()=>{
  for(const patch of [{owner_row_uuid:'old'},{owner_field:'holder_ref'},{target_table:H},{target_row_uuid:'missing'}]){
    const copy=structuredClone(state)
    Object.assign(copy.tables[L].nowowner_ref0.values,patch)
    assert.throws(()=>probe({state:copy}).read('sword'),deny)
  }
  assert.throws(()=>probe({scope:{audience:'reader'}}).read('sword'),deny)
  assert.throws(()=>probe({current:()=>false}).read('sword'),deny)
  let active=true
  const view=probe({current:()=>active,canUse:()=>{active=false;return true}})
  assert.throws(()=>view.read('sword'),deny)
})
test('a missing or borrowed end record cannot silently erase a custody conflict',()=>{
  for(const invalid of ['missing','foreign','unknown']){
    const copy=structuredClone(state)
    if(invalid==='missing')delete copy.tables.M_WORLD_TIME.end
    if(invalid==='foreign')copy.tables.M_WORLD_TIME.end.values.owner_row_uuid='now'
    if(invalid==='unknown')copy.tables[H].old.states.holding_end='unknown'
    const view=probe({state:copy})
    assert.throws(()=>view.read('sword'),deny)
    assert.equal(view.read('twin').quantity,1)
  }
})
test('a remembered hiding place stays private when another person takes custody',async()=>{
  const {bindEventMemory}=await product('engine/event-memory.mjs')
  const {privatePast}=await import('../rebirth/return.mjs')
  const past=new Runtime(structuredClone(before))
  past.data.runtime.calendar={hour:5,minute:30}
  const memory='我把剑藏在岸边的石阶下了。'
  const book=bindEventMemory(past,{id:'quay',authorize:({actor,action})=>
    ['register','record'].includes(action)?actor==='clerk':actor==='a' && ['recall','remember'].includes(action),
    capture:()=>({action:'record',origin:'bank',summary:'CANARY',views:[{actor:'a',kind:'participant',memory}]})})
  for(const op of ['register','record'])
    assert.equal(book.execute(op,past.data.runtime.revision,'clerk',op,op==='record'?'hid':null).status,'COMMITTED')
  const first={uid:'one',signature:'s1',role:'user',revision:1,settlement_status:'CONTEXT_ONLY'}
  const last={uid:'two',signature:'s2',role:'assistant',revision:2,settlement_status:'COMMITTED'}
  const proof={owner:'old',revision:2,uid:last.uid,signature:last.signature}
  const source={owner:'old',revision:2,sealed:true,entries:[first,last],
    confirmed:new Set(['two']),evidence:new Map([['hid',proof]])}
  let actor='a'
  const window=privatePast({source,child:{owner:'new',entries:[first]},cut:1,
    selection:{from:'a',to:'a',occurrence:'once',until:'two',keys:['hid']},
    current:s=>s.to===actor && s.destination==='new',awake:()=>true,recall:(s,keys)=>book.recall(s.from,keys)})
  const copy=structuredClone(state)
  assert.deepEqual(window.read(),[{kind:'participant',memory}])
  assert.equal(probe({canUse:rule}).read('sword').location,'hall')
  assert.equal(probe({canUse:rule}).read('sword').usable,false)
  actor='b'
  assert.throws(window.read,/RETURN_UNAVAILABLE/)
  assert.equal(probe({actor,canUse:rule}).read('sword').usable,true)
  assert.deepEqual(state,copy)
})
test('wrong history, non-person holder or an unknown end cannot grant a valid handover',()=>{
  assert.throws(()=>probe({scope:{...scope,branch_ref:'old'}}).read('sword'),deny)
  for(const change of [s=>s.tables[L].nowholder_ref0.values.target_row_uuid='twin',
    s=>s.tables.M_WORLD_TIME.end.values.value_state='unknown']){
    const copy=structuredClone(state)
    change(copy)
    assert.throws(()=>probe({state:copy}).read('sword'),deny)
  }
})
