import test from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {product} from '../rebirth/product.mjs'
import {sample,split,theft,handover} from './fixture.mjs'
import {cargo} from './settle.mjs'
import {H,R} from './inventory.mjs'

const stamp=bundle=>createHash('sha256').update(JSON.stringify(bundle)).digest('hex')
const {fixture}=await product('tests/fixtures/turn-review-host.js')
const {createMatrixHost}=await product('engine/host.mjs')

test('native Matrix commits once, survives denial and retry, reopens, forks before theft and rewinds handover',async()=>{
  const f=await fixture(), policy=sample()
  const ctx={...f.ctx,chatId:'crate',chat:[],chatMetadata:{}}
  let writes=0,gate=()=>true
  const storage={...f.options.storage,commit(...args){
    if(!gate())return false
    writes++
    if(process.env.CARGO_SAMPLE) console.info({writes,heapMiB:Math.round(process.memoryUsage().heapUsed/1048576)})
    return f.options.storage.commit(...args)
  }}
  // One host for a live chat. Reopen only at the actual cold-read boundary.
  const open=c=>createMatrixHost({...f.options,lowMemory:true,getContext:()=>c,storage})
  let main=open(ctx)
  const owner=c=>c.chatMetadata.tisya_engine.chat_uid
  const stored=(c=ctx)=>f.disk.get(owner(c))
  await main.import({state:policy.state})
  async function read(c=ctx,connection=main){
    const {state,contextKey,revision}=await connection.readDatabase()
    return cargo({...policy,owner:owner(c),state,contextKey,revision,
      current:()=>stored(c).local_revision===revision})
  }
  async function mark(mes){
    ctx.chat.push({is_user:true,mes})
    await main.sync()
    return read()
  }
  let a,b
  {
    const first=await mark('把药材分成三份。')
    assert.equal(first.inspect(['crate']).bulk,1200)
    const proposal=first.prepare('split',[split,split])
    const before=stamp(stored())
    gate=()=>false
    await assert.rejects(main.commitDatabase(proposal.request))
    assert.equal(stamp(stored()),before)
    gate=proposal.valid
    const count=writes
    await main.commitDatabase(proposal.request)
    gate=()=>true
    const stale=first.inspect.bind(first,['crate'])
    assert.throws(stale,/CARGO_DENIED/)
    // Simulated lost reply. Retry the exact transaction, never rerun the split.
    await main.commitDatabase(proposal.request)
    assert.equal(writes,count+1)
    assert.equal(Object.keys(stored().state.tables[R]).length,2)
    a=proposal.created[0]
    b=proposal.created[1]
  }
  {
    const unpacked=await mark('把两小份放回同一个纸包。')
    assert.equal(unpacked.inspect(['bag',a,b]).bulk,1200)
    const together=unpacked.prepare('merge',[{type:'merge',id:a,take:b}])
    gate=together.valid
    await main.commitDatabase(together.request)
    gate=()=>true
  }
  const forkAt=ctx.chat.length
  const receiptCount=()=>Object.keys(stored().state.tables[R]).length
  {
    const theftStep=await mark('药箱在渡口被人拎走了。')
    const taken=theftStep.prepare('steal',[theft,theft])
    const competing=theftStep.prepare('other',[handover])
    assert.equal(taken.request.changes.filter(c=>c.tableId===H).length,2)
    gate=taken.valid
    await main.commitDatabase(taken.request)
    gate=()=>true
    await assert.rejects(main.commitDatabase(competing.request),{code:'SAVE_CONFLICT'})
  }
  assert.equal(receiptCount(),4)
  {
    const reread=await mark('箱子暂时寄存在旅店。')
    const passed=reread.prepare('leave',[handover])
    gate=passed.valid
    await main.commitDatabase(passed.request)
    gate=()=>true
  }
  main.leaveChat()
  main=open(ctx)
  assert.equal(receiptCount(),5)
  const end=(await read()).inspect(['crate','bag','sword',a])
  assert.equal(end.bulk,1200)
  assert.equal(end.rows.length,5)
  assert.ok(end.rows.every(x=>x.location==='inn'&&x.holder==='receiver'))
  assert.equal(end.rows.find(x=>x.id==='sword').owner,'receiver')
  const sealed=stamp(stored())
  const child={...ctx,chatId:'saved-before-theft',chat:structuredClone(ctx.chat.slice(0,forkAt)),
    chatMetadata:{...structuredClone(ctx.chatMetadata),main_chat:ctx.chatId}}
  const parallel=open(child)
  assert.equal((await parallel.ensureBound()).status,'forked')
  assert.notEqual(owner(child),owner(ctx))
  const sibling=(await read(child,parallel)).inspect(['crate'])
  assert.equal(sibling.bulk,1200)
  assert.ok(sibling.rows.every(x=>x.location==='quay'&&x.holder==='merchant'))
  assert.equal(Object.keys(stored(child).state.tables[R]).length,3)
  assert.equal(stamp(stored()),sealed)
  const branch=stamp(stored(child))
  ctx.chat.pop()
  await main.sync()
  const rewound=(await read()).inspect(['crate'])
  assert.ok(rewound.rows.every(x=>x.location==='market'&&x.holder==='porter'))
  assert.equal(rewound.bulk,1200)
  assert.equal(receiptCount(),4)
  assert.equal(stamp(stored(child)),branch)
})
