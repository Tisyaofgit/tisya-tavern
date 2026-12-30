import {impression, witnessBook} from './witness.mjs'
import {privatePast} from './return.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {product} from './product.mjs'

const {fixture} = await product('tests/fixtures/turn-review-host.js')
const {createMatrixHost} = await product('engine/host.mjs')
const {forkHistory} = await product('engine/journal.mjs')

function check(bundle, hp, titles) {
  assert.equal(bundle.state.tables.ACTOR.a.values.hp, hp)
  const events = Object.values(bundle.state.tables.T_DYN_EVENTS ?? {})
  assert.deepEqual(events.map(row => row.values.title), titles)
  assert.equal(bundle.turn_review.decisions.length, titles.length)
  assert.equal(Object.keys(bundle.state.tables.T_SYS_ARCHIVE_BATCHES ?? {}).length, titles.length)
}

test('one selected ending, two native forks, a changed choice and a cold reopen', async () => {
  const f = await fixture()
  f.ctx.chat.push({is_user:true, mes:'渡口，信还没交。'}, {mes:f.reply(3)})
  await f.host.sync()
  await f.host.confirmTurn(await f.draft())
  const owner = f.ctx.chatMetadata.tisya_engine.chat_uid
  const original = structuredClone(f.disk.get(owner))
  const reviews = (await f.host.listTurnReviews()).reviews
  assert.deepEqual(reviews.map(r => r.status), ['confirmed'])
  check(original, 7, ['渡口交信'])
  const damaged = structuredClone(original)
  delete damaged.journal.entries.at(-1).pre_turn_snapshot
  assert.throws(() => forkHistory(damaged, []), {code:'FORK_SNAPSHOT'})

  async function earlier(chatId) {
    const ctx = {...f.ctx, chatId, chat:structuredClone(f.ctx.chat.slice(0,1)),
      chatMetadata:{...structuredClone(f.ctx.chatMetadata), main_chat:f.ctx.chatId}}
    const options = {...f.options, getContext:() => ctx}
    const host = createMatrixHost(options)
    const {id, status} = await host.ensureBound()
    assert.equal(status, 'forked')
    assert.notEqual(id, owner)
    const child = structuredClone(f.disk.get(id))
    assert.deepEqual(child.journal.entries, original.journal.entries.slice(0,1))
    check(child, 10, [])
    assert.doesNotMatch(JSON.stringify(child), /信已交给船夫|渡口交信/)
    return {host, options, ctx, id, child}
  }
  const ordinary = await earlier('again')
  const alternate = await earlier('return')
  assert.notEqual(ordinary.id, alternate.id)
  const {host, options, ctx, id} = alternate
  // Only the alternate has a return selection. The observations are
  // supplied separately and are never written to the chat or archive.
  const book = witnessBook()
  const last = original.journal.entries.at(-1)
  const proof = {owner, revision:original.local_revision, uid:last.uid, signature:last.signature}
  const source = {owner, revision:original.local_revision, sealed:true, entries:original.journal.entries,
    confirmed:new Set(reviews.filter(r => r.status === 'confirmed').map(r => r.uid)),
    evidence:new Map([['letter', proof]])}
  let focus = ordinary.id
  const past = privatePast({source, cut:1, child:{owner:id, entries:alternate.child.journal.entries},
    selection:{from:'a', to:'a', occurrence:'once', until:last.uid, keys:['letter']},
    current:s => focus === s.destination && f.disk.get(s.origin)?.local_revision === s.revision &&
      f.disk.get(focus)?.journal.entries[0].signature === original.journal.entries[0].signature &&
      s.from === 'a' && s.to === 'a', awake:() => true, recall:book.recall})
  assert.throws(past.read, /RETURN_UNAVAILABLE/)
  focus = id
  assert.deepEqual(past.read(), [{kind:'participant', memory:impression}])
  ctx.chat.push({mes:f.reply(1).replaceAll('信已交给船夫','信仍留在岸上').replaceAll('渡口交信','渡口留信')})
  await host.sync()
  const list = await host.listTurnReviews()
  assert.equal(list.reviews.length, 1)
  assert.equal(list.reviews[0].status, 'pending')
  await host.confirmTurn({...list.reviews[0], contextKey:list.contextKey, expectedRevision:list.revision})
  const cold = createMatrixHost(options)
  await cold.sync()
  const after = await cold.export()
  assert.equal(after.state.tables.ACTOR.a.values.hp, 9)
  assert.deepEqual(past.read(), [{kind:'participant', memory:impression}])
  assert.ok(!JSON.stringify(after).includes(impression))
  check(f.disk.get(id), 9, ['渡口留信'])
  assert.doesNotMatch(JSON.stringify(f.disk.get(id)), /信已交给船夫|渡口交信/)
  assert.deepEqual(f.disk.get(owner), original)
  assert.deepEqual(f.disk.get(ordinary.id), ordinary.child)
})
