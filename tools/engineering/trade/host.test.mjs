import test from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {product} from '../rebirth/product.mjs'
import {inventory} from '../cargo/inventory.mjs'
import {sample} from './fixture.mjs'
import {trade} from './settle.mjs'

const stamp=bundle=>createHash('sha256').update(JSON.stringify(bundle)).digest('hex')
const {fixture}=await product('tests/fixtures/turn-review-host.js')
const {createMatrixHost}=await product('engine/host.mjs')

test('native Matrix settles a contested order once, forks before refusal and rewinds only the parent',async()=>{
  const f=await fixture(), policy=sample()
  policy.rank=id=>({priority:id==='book'?2:1,order:0})
  const ctx={...f.ctx,chatId:'trade',chat:[],chatMetadata:{}}
  let writes=0,gate=()=>true
  const storage={...f.options.storage,commit(...args){
    if(!gate())return false
    writes++
    if(process.env.TRADE_SAMPLE) console.info({writes,heapMiB:Math.round(process.memoryUsage().heapUsed/1048576)})
    return f.options.storage.commit(...args)
  }}
  const open=c=>createMatrixHost({...f.options,lowMemory:true,getContext:()=>c,storage})
  let main=open(ctx)
  const owner=c=>c.chatMetadata.tisya_engine.chat_uid
  const stored=(c=ctx)=>f.disk.get(owner(c))
  await main.import({state:policy.state})
  async function read(c=ctx,connection=main){
    const {state,contextKey,revision}=await connection.readDatabase()
    return {...policy,owner:owner(c),state,contextKey,revision,
      current:()=>stored(c).local_revision===revision}
  }
  async function mark(mes){
    ctx.chat.push({is_user:true,mes})
    await main.sync()
    return trade(await read())
  }
  async function save(proposal,connection=main){
    gate=proposal.valid
    try{await connection.commitDatabase(proposal.request)}
    finally{gate=()=>true}
  }
  function checkOrder(state,balance,frozen,paid,delivered){
    const accounts=state.tables.T_DYN_CURRENCY_BALANCES
    for(const [id,available,held] of [['buyer',balance,frozen],['other',200,0],['till',paid,0]]){
      const row=accounts[id].values
      assert.deepEqual([row.balance,row.frozen_deposit],[available,held],id)
    }
    const pacts=Object.values(state.tables.T_DYN_PACTS)
    assert.equal(pacts.length,1)
    // Count descendants of the traded lot only. The spare herbs are a separate batch.
    const mass={merchant:0,receiver:0}
    for(const item of inventory({...policy,state}).items.values()){
      if(item.lot==='root')mass[item.owner]+=item.mass
    }
    assert.deepEqual(mass,{merchant:1200-delivered,receiver:delivered})
    return pacts[0].values.status
  }
  {
    const desk=await mark('药箱里这批草药，先留八份。')
    const book=desk.prepare(['book','book']), rival=desk.prepare(['rival','rival'])
    assert.equal(book.change,20)
    const round=await desk.reserveTogether(['rival','book','book'])
    assert.deepEqual(round.approved,['book'])
    assert.deepEqual(round.unfilled,['rival'])
    assert.deepEqual(round.request.changes,book.request.changes)
    await save(round)
    const reserved=stamp(stored())
    await assert.rejects(main.commitDatabase(rival.request),{code:'SAVE_CONFLICT'})
    const fresh=trade(await read())
    assert.throws(()=>fresh.prepare(['rival','rival']),{code:'TRADE_STOCK'})
    assert.equal(stamp(stored()),reserved)
    checkOrder(stored().state,120,80,0,0)
  }
  {
    const desk=await mark('拆开药包，先验收三份。')
    const first=desk.prepare(['first','first'])
    const before=stamp(stored()), count=writes
    gate=()=>false
    await assert.rejects(main.commitDatabase(first.request),{code:'SAVE_CONFLICT'})
    assert.equal(stamp(stored()),before)
    await save(first)
    const accepted=stamp(stored())
    // The caller lost the response. Retry the original request without re-planning.
    assert.equal((await main.commitDatabase(first.request)).receipt.replayed,true)
    assert.equal(writes,count+1)
    assert.equal(stamp(stored()),accepted)
  }
  main.leaveChat()
  main=open(ctx)
  const partial=state=>checkOrder(state,120,50,30,300)
  const forkAt=ctx.chat.length
  let active
  {
    const snapshot=await read()
    active=partial(snapshot.state)
    assert.equal(active,'履行中')
    assert.throws(()=>trade(snapshot).prepare(['first','first']),{code:'TRADE_USED'})
  }
  {
    const desk=await mark('余下五份不收了，退还余款。')
    await save(desk.prepare(['decline','decline']))
    assert.equal(checkOrder(stored().state,170,0,30,300),'解除')
  }
  const sealed=stamp(stored())
  const child={...ctx,chatId:'before-refusal',chat:structuredClone(ctx.chat.slice(0,forkAt)),
    chatMetadata:{...structuredClone(ctx.chatMetadata),main_chat:ctx.chatId}}
  const parallel=open(child)
  assert.equal((await parallel.ensureBound()).status,'forked')
  assert.notEqual(owner(child),owner(ctx))
  {
    const sibling=await read(child,parallel)
    assert.equal(partial(sibling.state),active)
    assert.throws(()=>trade(sibling).prepare(['first']),{code:'TRADE_USED'})
  }
  child.chat.push({is_user:true,mes:'把余下五份也交给我吧。'})
  await parallel.sync()
  {
    const next=trade(await read(child,parallel))
    await save(next.prepare(['finish']),parallel)
    assert.equal(checkOrder((await read(child,parallel)).state,120,0,80,800),'已履行')
  }
  assert.equal(stamp(stored()),sealed)
  const branch=stamp(stored(child))
  ctx.chat.pop()
  await main.sync()
  assert.equal(partial((await read()).state),active)
  assert.equal(stamp(stored(child)),branch)
})
