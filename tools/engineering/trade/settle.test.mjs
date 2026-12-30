import test from 'node:test'
import assert from 'node:assert/strict'
import {product} from '../rebirth/product.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'
import {cargo} from '../cargo/settle.mjs'
import {split,theft} from '../cargo/fixture.mjs'
import {inventory,R,workspaceFacts} from '../cargo/inventory.mjs'
import {commitments,keyFor,project} from '../cargo/claims.mjs'
import {sample,B,P} from './fixture.mjs'
import {trade} from './settle.mjs'
const {Runtime}=await product('engine/runtime.mjs')
const {assertObjectUniqueness}=await product('engine/object-identity.mjs')

function write(c,job){
  assert.equal(job.valid(),true)
  const e=new Runtime(c.state)
  const targets=new Set()
  for(const {tableId:t,recordId:id,values,metadata} of job.request.changes){
    const key=JSON.stringify([t,id])
    assert.ok(!targets.has(key))
    targets.add(key)
    if(!e.rows(t)[id])e.newRecord(t,{},id)
    for(const [k,v] of Object.entries(values))e.set([t,id,k,[]],v)
    Object.assign(e.record(t,id).metadata,metadata)
  }
  assertObjectUniqueness(c.state,e.data,job.request.changes)
  c.state=e.data
  c.tick++
  c.revision++
  assert.equal(job.valid(),false)
  return job
}
const propose=(c,id)=>trade(c).prepare([id,id])
const run=(c,id)=>write(c,propose(c,id))
const denied=(c,id,code)=>assert.throws(()=>propose(c,id),{code})
const balance=(c,id)=>c.state.tables[B][id].values
const pact=(c,id='A')=>c.state.tables[P][keyFor(id)]
function audit(c,expected,excess=0){
  const view=inventory(c), book=commitments(c,workspaceFacts(c.state))
  const buyer=balance(c,'buyer'), seller=balance(c,'till')
  assert.deepEqual([buyer.balance,buyer.frozen_deposit,seller.balance,
    book.stock.get('root')??0,view.items.get('root').mass],expected)
  assert.equal(buyer.balance+buyer.frozen_deposit+seller.balance,200+excess)
  const goods=[...view.items.values()].filter(x=>x.lot==='root')
  assert.equal(goods.reduce((sum,x)=>sum+x.mass,0),1200)
  assert.equal(buyer.frozen_deposit,(book.deposits.get('buyer')??0)+excess)
  return book
}
test('two views preview one decision. No charge, no transfer and no second order on replay',()=>{
  const c=sample(), before=structuredClone(c.state), desk=trade(c)
  const a=desk.prepare(['book','book'])
  assert.deepEqual(desk.prepare(['book']).request,a.request)
  assert.deepEqual(c.state,before)
  assert.equal(a.change,20)
  assert.deepEqual(a.request.changes.map(x=>x.tableId),[B,P])
  assert.throws(()=>desk.prepare(['book','last']),{code:'TRADE_DISAGREEMENT'})
  write(c,a)
  audit(c,[120,80,0,800,1200])
  denied(c,'rival','TRADE_STOCK')
  c.attest('different','reserve',{tender:80})
  denied(c,'different','TRADE_ORDER')
  c.actions.set('another-window',c.actions.get('book'))
  denied(c,'another-window','TRADE_USED')
  assert.throws(()=>desk.prepare(['rival']),{code:'TRADE_DENIED'})
})
test('two reservations share one purse. A cannot eat C or an unrelated deposit',()=>{
  const c=sample()
  balance(c,'buyer').frozen_deposit=7
  run(c,'book')
  run(c,'last')
  audit(c,[80,127,0,1200,1200],7)
  run(c,'first')
  c.attest('too-many','accept',{quantity:6})
  denied(c,'too-many','TRADE_AMOUNT')
  run(c,'decline')
  audit(c,[130,47,30,400,900],7)
  run(c,'rest')
  audit(c,[130,7,70,0,500],7)
  assert.equal(pact(c,'C').values.status,'已履行')
})
test('frozen shortfall blocks even a small acceptance, including on a fresh view',()=>{
  const c=sample()
  run(c,'book')
  run(c,'last')
  balance(c,'buyer').frozen_deposit=119
  denied(c,'first','TRADE_DEPOSIT')
  denied(c,'decline','TRADE_DEPOSIT')
})
test('the original price binds both deliveries. A receipt cannot be replaced by window or retry ID',()=>{
  const c=sample()
  run(c,'book')
  c.quotes.get('A').price=20
  const {parcel}=run(c,'first')
  assert.notEqual(parcel,'root')
  audit(c,[120,50,30,500,900])
  assert.equal(pact(c).values.status,'履行中')
  c.actions.set('new-window',c.actions.get('first'))
  denied(c,'new-window','TRADE_USED')
  run(c,'finish')
  audit(c,[120,0,80,0,400])
  assert.equal(pact(c).values.status,'已履行')
  assert.equal(Object.keys(c.state.tables[R]).length,2)
  denied(c,'decline','TRADE_CLOSED')
})
test('full lot reuses its identity, without a self-parent. Returning it reverses only the paid amount',()=>{
  const c=sample()
  run(c,'book')
  run(c,'last')
  run(c,'all')
  assert.equal(run(c,'rest').parcel,'root')
  audit(c,[80,0,120,0,400])
  assert.equal(inventory(c).items.get('root').owner,'receiver')
  c.attest('back-c','return',{against:'rest'},'C')
  run(c,'back-c')
  audit(c,[120,0,80,0,400])
  assert.equal(inventory(c).items.get('root').owner,'merchant')
})
test('rejection releases the unreceived part. A later return requires the original paid parcel',()=>{
  const c=sample()
  run(c,'book')
  const {parcel}=run(c,'first')
  run(c,'decline')
  audit(c,[170,0,30,0,900])
  assert.match(pact(c).values.fulfillment_evidence,/拒收5份/)
  assert.equal(inventory(c).items.get(parcel).owner,'receiver')
  denied(c,'finish','TRADE_CLOSED')
  c.attest('fake','return',{against:'finish'})
  denied(c,'fake','TRADE_RETURN')
  balance(c,'till').balance=29
  denied(c,'back','TRADE_REFUND')
  balance(c,'till').balance=30
  run(c,'back')
  audit(c,[200,0,0,0,900])
  assert.equal(inventory(c).items.get(parcel).owner,'merchant')
  c.attest('again','return',{against:'first'})
  denied(c,'again','TRADE_RETURN')
  assert.equal(Object.keys(c.state.tables[R]).length,2)
})
test('an intact parcel with a different custody record cannot be refunded from an old proof',()=>{
  const c=sample()
  run(c,'book')
  const {parcel}=run(c,'first')
  write(c,cargo(c).prepare('borrow',[{type:'move',id:parcel,reason:'借用',to:{holder:'porter',location:'quay'}}]))
  denied(c,'back','TRADE_RETURN')
})
test('theft changes custody, blocks sale, and leaves rejection available',()=>{
  const c=sample()
  run(c,'book')
  for(const action of [split,{type:'gift',id:'root',owner:'receiver'}])
    assert.throws(()=>cargo(c).prepare('change',[action]),{code:'CARGO_RESERVED'})
  write(c,cargo(c).prepare('stolen',[theft]))
  denied(c,'first','TRADE_HANDOVER')
  run(c,'decline')
  audit(c,[200,0,0,0,1200])
  assert.equal(inventory(c).tree.locate('root').holder,'porter')
})
test('deadline is exclusive. Time alone never changes a committed balance',()=>{
  const c=sample()
  run(c,'book')
  run(c,'first')
  denied(c,'timeout','TRADE_TIME')
  c.tick=80
  denied(c,'finish','TRADE_TIME')
  denied(c,'decline','TRADE_TIME')
  audit(c,[120,50,30,500,900])
  run(c,'timeout')
  audit(c,[170,0,30,0,900])
  assert.equal(pact(c).values.status,'失效')
  assert.match(pact(c).values.fulfillment_evidence,/到期未收5份/)
  denied(c,'timeout','TRADE_USED')
})
test('equal display labels can represent distinct orders for the same two parties',()=>{
  const c=sample()
  c.quotes.get('C').label=c.quotes.get('A').label
  run(c,'book')
  run(c,'last')
  assert.notEqual(pact(c).values.name,pact(c,'C').values.name)
  audit(c,[80,120,0,1200,1200])
})
test('an unavailable seller balance cannot trap unspent buyer funds',()=>{
  for(const ref of ['timeout','decline']){
    const c=sample()
    run(c,'book')
    c.state.tables[B].till.states.balance='unknown'
    denied(c,'first','TRADE_ACCOUNT')
    if(ref==='timeout')c.tick=90
    const job=run(c,ref)
    assert.deepEqual(job.request.changes.map(x=>x.recordId),['buyer',keyFor('A')])
    audit(c,[200,0,0,0,1200])
  }
})
test('altered decision ID or copied handover cannot pay a second time in a new owner context',()=>{
  for(const alter of [
    c=>pact(c).metadata.trade.events[1].id='different',
    c=>delete Object.values(c.state.tables[R])[0].metadata.tradeLink,
    c=>Object.values(c.state.tables[R])[0].values.quantity=299,
    c=>pact(c).values.status='已履行',
    c=>delete pact(c).metadata.trade]){
    const c=sample()
    run(c,'book')
    run(c,'first')
    alter(c)
    c.owner='sibling'
    denied(c,'first','TRADE_PACT')
    assert.equal(balance(c,'till').balance,30)
  }
})
test('revoking approval, party presence, decision, context or offer invalidates the exact preview',()=>{
  const c=sample(), book=propose(c,'book')
  c.quotes.get('A').price=11
  assert.equal(book.valid(),false)
  c.quotes.get('A').price=10
  write(c,book)
  const job=propose(c,'first')
  c.present=()=>false
  assert.equal(job.valid(),false)
  denied(c,'first','TRADE_HANDOVER')
  c.present=()=>true
  c.actions.get('first').quantity=2
  assert.equal(job.valid(),false)
  c.actions.get('first').quantity=3
  c.authorize=stage=>stage!=='settleTrade'
  assert.equal(job.valid(),false)
  denied(c,'first','TRADE_DENIED')
  c.authorize=()=>true
  c.contextKey='parallel'
  assert.equal(job.valid(),false)
  c.contextKey='current'
  assert.equal(job.valid(),true)
  job.request.changes[0].values.frozen_deposit=0
  assert.equal(job.valid(),false)
  audit(c,[120,80,0,800,1200])
})
test('no caller-provided amount, account override, or unsigned delivery',()=>{
  const c=sample()
  denied(c,'no-proof','TRADE_PROOF')
  denied(c,'first','TRADE_ORDER')
  c.attest('switch','reserve',{tender:100,sellerAccount:'other'})
  denied(c,'switch','TRADE_PROOF')
  assert.throws(()=>trade(c).prepare([c.actions.get('book')]),{code:'TRADE_DISAGREEMENT'})
  run(c,'book')
  for(const quantity of [-1,0,1.25,9,Number.MAX_SAFE_INTEGER+1]){
    c.attest('bad','accept',{quantity})
    denied(c,'bad','TRADE_AMOUNT')
  }
  assert.throws(()=>cargo(c).prepare('sale',[{type:'sale',id:'root',mass:300}]))
  audit(c,[120,80,0,800,1200])
})
test('a parcel reserved for a new buyer cannot also travel back as a refund',()=>{
  const c=sample()
  run(c,'book')
  const {parcel}=run(c,'first')
  c.quotes.set('D',{...c.quotes.get('B'),seller:'receiver',sellerAccount:'buyer',
    stock:parcel,quantity:1})
  c.attest('resell','reserve',{tender:10},'D')
  run(c,'resell')
  denied(c,'back','TRADE_RETURN')
  c.attest('release','reject',{},'D')
  run(c,'release')
  run(c,'back')
  audit(c,[150,50,0,500,900])
  run(c,'finish')
  audit(c,[150,0,50,0,400])
})
test('diagnostic read and export return only fixed codes and counts, never a private receipt',async()=>{
  const {collectInspectionReport,safeDataInspection}=await product('inspection-report.js')
  const c=sample(), before=structuredClone(c.state), desk=trade(c)
  let current=true, obtain=()=>null
  async function inspect(probe=desk,timeout=500){
    const readData=diagnosticReader({safeDataInspection,obtain,current:()=>current,options:{},api:{},trade:probe})
    const data=(await collectInspectionReport({readData,timeout})).data
    assert.doesNotMatch(JSON.stringify(data),/CANARY|merchant|渡钱|receiver|buyer|till|orderId|货单/)
    return data
  }
  assert.equal((await inspect()).report.trade.status,'empty')
  desk.prepare(['book'])
  assert.deepEqual((await inspect()).report.trade.report,{code:'TRADE_CHECKED',checks:1,errors:0})
  c.proof=()=>{throw Error('CANARY')}
  assert.throws(()=>desk.prepare(['book']),{code:'TRADE_INVALID'})
  assert.deepEqual((await inspect()).report.trade,{status:'error',report:{code:'TRADE_ERROR',checks:2,errors:1}})
  assert.equal((await inspect({report:()=>null})).report.trade.status,'unavailable')
  await inspect({report:()=>({checks:2,errors:0,private:'CANARY'})})
  const wait=Promise.withResolvers()
  obtain=()=>wait.promise
  assert.equal((await inspect(desk,5)).status,'timeout')
  wait.resolve(null)
  obtain=()=>{current=false;return null}
  assert.equal((await inspect()).report.trade,undefined)
  assert.deepEqual(c.state,before)
  assert.deepEqual(desk.report(),{checks:2,errors:1})
})
test('Timeline selects a stable winner and fills a smaller third order. Merge one account only once',async()=>{
  const c=sample()
  const ranks=new Map([['book',2],['rival',1],['last',0]])
  c.rank=id=>({priority:ranks.get(id),order:0})
  const desk=trade(c)
  const pass=await desk.reserveTogether(['last','rival','book','book'])
  const swap=await desk.reserveTogether(['book','rival','last'])
  assert.deepEqual(pass.request,swap.request)
  assert.deepEqual(pass.approved,['book','last'])
  assert.deepEqual(pass.unfilled,['rival'])
  assert.deepEqual(pass.request.changes.map(x=>x.tableId),[B,P,P])
  ranks.set('rival',3)
  assert.equal(pass.valid(),false)
  const next=await desk.reserveTogether(['book','rival','last'])
  assert.deepEqual(next.approved,['rival','last'])
  assert.deepEqual(next.unfilled,['book'])
  ranks.set('rival',1)
  write(c,pass)
  audit(c,[80,120,0,1200,1200])
  assert.equal(balance(c,'other').balance,200)
  assert.equal(pact(c,'B'),undefined)
})
test('equal priority uses the registered order. A shared purse must still cover the next tender',async()=>{
  const c=sample()
  c.rank=id=>({priority:1,order:id==='last'?1:2})
  balance(c,'buyer').balance=120
  c.actions.set('second-view',c.actions.get('last'))
  const desk=trade(c)
  const job=await desk.reserveTogether(['book','last','second-view'])
  assert.deepEqual(job.approved,['last'])
  assert.deepEqual(job.unfilled,['book'])
  write(c,job)
  assert.equal(balance(c,'buyer').balance,80)
  assert.equal(balance(c,'buyer').frozen_deposit,40)
  assert.equal(pact(c,'A'),undefined)
})
test('no batched rebooking of the same order, mixed actions or substituted authorization',async()=>{
  const c=sample(), desk=trade(c)
  c.rank=()=>({priority:1,order:1})
  c.attest('second','reserve',{tender:80})
  await assert.rejects(desk.reserveTogether(['book','second']),{code:'TRADE_ORDER'})
  const job=await desk.reserveTogether(['rival','book'])
  c.authorize=()=>false
  assert.equal(job.valid(),false)
  c.authorize=()=>true
  run(c,'book')
  await assert.rejects(trade(c).reserveTogether(['last','first']),{code:'TRADE_ORDER'})
  audit(c,[120,80,0,800,1200])
})
// Exhaust the evidence projection separately from physical feasibility.
// An open parcel is an entire acceptance and may be returned at most once.
test('four shares: all 751 distinct prefixes conserve reserved, collected and released amounts',()=>{
  const c=sample(), terms=c.quotes.get('C'), ctx={base:c.base,tick:100}
  let visits=0
  function walk(events,due,open,refund,unused){
    visits++
    const out=project({order:'C',terms,events},ctx)
    const paid=open.reduce((n,x)=>n+x.quantity,0)
    assert.equal(out.due,due)
    assert.equal(out.returned,refund)
    assert.equal(out.accepted,paid+refund)
    assert.deepEqual([...out.parcels.keys()],open.map(x=>x.id))
    assert.equal(out.due+out.accepted+unused,terms.quantity)
    assert.equal((paid+out.due+unused+out.returned)*terms.price,40)
    if(due>0)assert.equal(out.status,paid+refund?'履行中':'生效')
    else if(!unused)assert.equal(out.status,paid?'已履行':'解除')
    const id='proof-'+events.length, tick=events.at(-1).tick+1
    if(due){
      for(let n=1;n<=due;n++){
        const next={id,tick,type:'accept',quantity:n,parcel:'parcel-'+id}
        walk([...events,next],due-n,[...open,next],refund,unused)
      }
      for(const type of ['expire','reject']){
        const next={id,tick:type==='expire'?terms.until:tick,type}
        walk([...events,next],0,open,refund,unused+due)
      }
    }
    for(const x of open){
      const back={id,tick,type:'return',against:x.id,parcel:x.parcel,quantity:x.quantity}
      walk([...events,back],due,open.filter(p=>p!==x),refund+x.quantity,unused)
    }
  }
  walk([{type:'reserve',tick:1,id:'last',tender:40}],4,[],0,0)
  assert.equal(visits,751)
})
test('an unnumbered native mail gift cannot become a second lot or trap a buyer deposit',async()=>{
  const {carriedItemChanges}=await product('engine/journey-mail-store.mjs')
  const c=sample()
  run(c,'book')
  run(c,'first')
  const changes=carriedItemChanges({state:c.state},'receiver',
    {name:'寄来的药',itemRef:'herb',quantity:1},key=>'mail-'+key)
  const row=changes[0]
  assert.equal(row.tableId,'T_DYN_HOLDINGS_INVENTORY')
  assert.equal(row.values.item_instance_ref,undefined)
  const old=c.revision
  write(c,{valid:()=>c.revision===old,request:{changes}})
  const gift=structuredClone(c.state.tables[row.tableId][row.recordId])
  const desk=trade(c)
  assert.throws(()=>desk.prepare(['finish']),{code:'TRADE_INVALID'})
  const release=desk.prepare(['decline'])
  assert.deepEqual(release.request.changes.map(x=>x.tableId),[B,P])
  write(c,release)
  assert.equal(balance(c,'buyer').balance,170)
  assert.equal(balance(c,'buyer').frozen_deposit,0)
  assert.equal(balance(c,'till').balance,30)
  assert.deepEqual(c.state.tables[row.tableId][row.recordId],gift)
})
