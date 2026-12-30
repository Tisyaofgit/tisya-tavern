import assert from 'node:assert/strict'
import test from 'node:test'
import {product} from '../rebirth/product.mjs'
import {worlds} from './sample.mjs'
import {dossierDependencies} from './dependencies.mjs'
import {partPlanner} from './plan.mjs'
import {D,L,Q,T} from './parts.mjs'
const {changedSharedDossiers} = await product('engine/shared-character-directory.mjs')
const {createMatrixHost} = await product('engine/host.mjs')
const {Runtime} = await product('engine/runtime.mjs')
const {fixture} = await product('tests/fixtures/turn-review-host.js')

test('native CAS, cold read, lost reply, local rename, handover of live children, stale preview and rollback', async()=>{
  const {source,target,ctx} = worlds(), planner = partPlanner()
  const f = await fixture()
  const chat = {...f.ctx, chatId:'southern-shore',chat:[],chatMetadata:{}}
  let valid = ()=>true, count=0, refuse=false
  const store = {...f.options.storage,commit(...args) {
    if (refuse || !valid()) return false
    count++
    return f.options.storage.commit(...args)
  }}
  const open = () => createMatrixHost({...f.options,getContext:()=>chat,storage:store})
  await open().import({state:target.state})
  target.owner = chat.chatMetadata.tisya_engine.chat_uid
  const read = async()=>{
    const snap = await open().readDatabase()
    target.state = snap.state
    target.token = snap.contextKey+'/'+snap.revision
    return snap
  }
  const request = (snap,operationId,changes)=>({
    contextKey:snap.contextKey,expectedRevision:snap.revision,operationId,changes
  })
  const old = structuredClone(source.bundle)
  const start = await read(), plan = planner.plan(ctx)
  const adoption = request(start,'adopt-person-and-parts',plan.changes)
  assert.equal(plan.changes.length,7)
  const disk = ()=>f.disk.get(target.owner)
  const before = structuredClone(disk())
  valid=plan.valid
  refuse=true
  await assert.rejects(open().commitDatabase(adoption))
  assert.deepEqual(disk(),before)
  refuse=false
  const initial=count
  await open().commitDatabase(adoption)
  assert.equal(count,initial+1)
  await open().commitDatabase(adoption)
  assert.equal(count,initial+1)
  valid=()=>true
  const cold = await read(), tables=cold.state.tables
  const [id] = Object.keys(tables[D])
  const card=tables[D][id].values
  assert.equal(card.name,'青洲')
  assert.equal(tables[Q][card.height].values.value,1720)
  assert.equal(tables[T][card.birth_time].values.calendar_ref,'south-cal')
  assert.equal(card.birth_place_ref,'south-port')
  assert.equal(card.life_stage,undefined)
  assert.equal(tables[L][card.languages[1]].values.owner_row_uuid,id)
  assert.equal(Object.keys(tables[L]).length,2)
  assert.deepEqual(planner.plan(ctx).changes,[])
  assert.deepEqual(source.bundle,old)
  const record=source.bundle.state.tables[L].b
  record.values.text_value='南岸手语'
  source.bundle.local_revision++
  const proposal=planner.plan(ctx)
  const stale=request(cold,'before-rename',proposal.changes)
  await open().commitDatabase(request(cold,'rename',[{tableId:D,recordId:id,values:{name:'渡鸦'}}]))
  await assert.rejects(open().commitDatabase(stale),{code:'SAVE_CONFLICT'})
  const renamed=await read(), again=planner.plan(ctx)
  const updated=request(renamed,'revise-language',again.changes)
  assert.equal(again.changes.length,2)
  valid=again.valid
  await open().commitDatabase(updated)
  valid=()=>true
  const after=await read()
  assert.equal(after.state.tables[D][id].values.name,'渡鸦')
  assert.equal(after.state.tables[L][card.languages[1]].values.text_value,'南岸手语')
  assert.deepEqual(after.state.tables[D][id].values.languages,card.languages)
  const upstream=source.bundle.state.tables[D].person.values
  upstream.languages=['b']
  record.values.sequence=1
  source.bundle.local_revision++
  const change=planner.plan(ctx)
  const drop=request(after,'detach-one',change.changes)
  const prior=structuredClone(disk())
  valid=change.valid
  ctx.grant=side=>side!=='detach'
  await assert.rejects(open().commitDatabase(drop))
  assert.deepEqual(disk(),prior)
  ctx.grant=()=>true
  await open().commitDatabase(drop)
  valid=()=>true
  const last=await read()
  assert.equal(Object.keys(last.state.tables[L]).length,2)
  const live = new Runtime(last.state).mechanicalPayload().child_tables[L]
  assert.deepEqual(live.map(x=>x.text_value),['南岸手语'])
  assert.deepEqual(planner.plan(ctx).changes,[])
  const stored=structuredClone(disk())
  const watch=dossierDependencies(target.owner,stored,changedSharedDossiers)
  await open().commitDatabase(request(last,'one-local-edit',[
    {tableId:L,recordId:card.languages[1],values:{text_value:'本地手语'}}
  ]))
  assert.deepEqual(changedSharedDossiers(stored,disk()),new Set())
  assert.deepEqual(watch(target.owner,disk()),new Set([id]))
})
