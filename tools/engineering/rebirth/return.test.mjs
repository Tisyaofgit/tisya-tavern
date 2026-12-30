import test from 'node:test'
import assert from 'node:assert/strict'
import {privatePast, recognitionCount} from './return.mjs'
import {counter, impression, witnessBook} from './witness.mjs'
import {product} from './product.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'

const trace = (uid, role, revision) => ({uid, role, revision, signature:'sig-'+uid,
  settlement_status:role === 'user' ? 'CONTEXT_ONLY' : 'COMMITTED'})
function setup(actor='a') {
  const entries = [trace('start','user',1), trace('letter','assistant',2),
    trace('amend','manual',3), trace('news','assistant',4), trace('bell','assistant',5)]
  const confirmed = new Set(['letter','news','bell'])
  const evidence = new Map([...confirmed].map(uid =>
    [uid,{owner:'old',revision:5,uid,signature:'sig-'+uid}]))
  const source = {owner:'old', revision:5, entries, confirmed, evidence, sealed:true}
  const child = {owner:'new', entries:structuredClone(entries.slice(0,1))}
  const selection = {from:actor, to:'here-'+actor, occurrence:'this-time', until:'bell',
    keys:['bell','letter','news','letter']}
  const book = witnessBook()
  const frame = {owner:'new', actor:'here-'+actor, audience:'private', version:5, active:true}
  const current = s => frame.owner === s.destination && frame.actor === s.to &&
    s.from === actor && frame.audience === 'private' && frame.active && frame.version === s.revision
  const input = {source, child, cut:1, selection, current, awake:()=>true, recall:book.recall}
  return {input, book, frame, open:()=>privatePast(input)}
}
const first = {kind:'participant', memory:impression}
const second = {kind:'witness', memory:'我听见三声钟响。'}

test('private return includes an interpretation, ignores hearsay, and keeps journal order at an identical clock tick', () => {
  const f = setup(), before = structuredClone(f.book.e.data)
  const past = f.open()
  assert.deepEqual(past.read(), [first,second])
  const changed = past.read()
  changed[0].memory = 'edited'
  assert.deepEqual(past.read(), [first,second])
  assert.deepEqual(f.book.e.data, before)
  assert.deepEqual(JSON.parse(JSON.stringify(past)), {})
})
test('two recipients remember different things. Physical presence by itself gives no memory', () => {
  assert.deepEqual(setup('b').open().read(), [{kind:'witness', memory:counter}])
  assert.deepEqual(setup('c').open().read(), [])
})
test('a later recollection requires an active trigger, and no new memory implies recognition', () => {
  const f = setup(), active = new Set()
  f.input.awake = (_, key) => active.has(key)
  const past = f.open()
  assert.deepEqual(past.read(), [])
  active.add('letter')
  assert.deepEqual(past.read(), [first])
  active.clear()
  assert.deepEqual(past.read(), [])
  assert.equal(recognitionCount('new','here-a',[]),0)
})
test('a life can end before the final scene. A later event cannot be selected', () => {
  const f = setup()
  f.input.selection.until = 'letter'
  assert.throws(f.open, /RETURN_UNVERIFIED/)
  f.input.selection.keys = ['letter']
  assert.deepEqual(f.open().read(), [first])
})
test('the shared past is already in the new life. It cannot be imported again', () => {
  const f = setup()
  f.input.cut = 3
  f.input.child.entries = structuredClone(f.input.source.entries.slice(0,3))
  assert.throws(f.open, /RETURN_UNVERIFIED/)
  f.input.selection.keys = ['bell']
  assert.deepEqual(f.open().read(), [second])
  f.input.child.entries[2].signature = 'earlier manual edit'
  assert.throws(f.open, /RETURN_UNVERIFIED/)
})

for (const [name, tamper] of [
  ['unsealed source', x=>x.source.sealed=false],
  ['unconfirmed candidate', x=>x.source.confirmed.delete('news')],
  ['same owner', x=>x.child.owner='old'],
  ['shortened prefix', x=>x.child.entries.pop()],
  ['same position, changed reply', x=>x.child.entries[0].signature='changed'],
  ['unknown character', x=>x.selection.to=''],
  ['missing evidence', x=>x.source.evidence.delete('letter')],
  ['wrong source owner', x=>x.source.evidence.get('bell').owner='sibling'],
  ['wrong frozen revision', x=>x.source.evidence.get('bell').revision++],
  ['replaced evidence', x=>x.source.evidence.get('letter').signature='other'],
  ['reused turn', x=>x.source.entries[1].uid='bell'],
  ['baseline', x=>x.source.entries[0].baseline=true],
  ['unsettled turn', x=>x.source.entries.at(-1).settlement_status='FAILED']
]) test('rejects '+name+' before lookup', () => {
  const f = setup()
  tamper(f.input)
  assert.throws(f.open, /RETURN_UNVERIFIED/)
})

test('switches in audience, target, person, source version or live grants invalidate access', () => {
  for (const change of [{audience:'reader'},{audience:'author'},{actor:'here-b'},
      {owner:'sibling'},{version:6},{active:false}]) {
    const f = setup(), past = f.open()
    Object.assign(f.frame, change)
    assert.throws(past.read, /RETURN_UNAVAILABLE/)
  }
})
test('a trigger may invalidate the recipient. No old-book lookup then runs', () => {
  const f = setup()
  let lookups = 0
  f.input.awake = () => { f.frame.active = false; return true }
  f.input.recall = () => { lookups++; return [] }
  assert.throws(f.open().read, /RETURN_UNAVAILABLE/)
  assert.equal(lookups,0)
})
test('the old book still controls its own grants and source scope', () => {
  const f = setup(), past = f.open()
  f.book.gate.visible = false
  assert.deepEqual(past.read(), [])
  f.book.gate.allowed = false
  assert.throws(past.read, /RETURN_UNAVAILABLE/)
  f.book.gate.allowed = f.book.gate.visible = true
  f.book.e.data.runtime.scope.branch_ref = 'other'
  assert.throws(past.read, /RETURN_UNAVAILABLE/)
})
test('do not release a partial result after invalidation or leak source errors', () => {
  const f = setup()
  f.input.recall = (s,keys) => {f.frame.active=false;return f.book.recall(s,keys)}
  assert.throws(f.open().read, /RETURN_UNAVAILABLE/)
  f.frame.active=true
  f.input.recall = () => {throw Error('CANARY')}
  assert.throws(f.open().read, {message:'RETURN_UNAVAILABLE'})
})
test('recognition is per recipient and occurrence, reversible and independent of the save count', () => {
  const event = {owner:'new', actor:'here-a', occurrence:'one', kind:'recognized', confirmed:true}
  const other = [{actor:'other'}, {owner:'old'}, {confirmed:false}, {kind:'reload'}, {kind:'remembered'}]
    .map(v => ({...event,...v}))
  const count = (...xs) => recognitionCount('new','here-a',[...other,...xs])
  assert.equal(count(),0)
  assert.equal(count(event,event),1)
  assert.equal(count(event,{...event,occurrence:'two'}),2)
  assert.equal(count(event),1)
})
test('unified report exports only counts and fixed status, including stale, timeout and unavailable paths', async () => {
  const {collectInspectionReport, safeDataInspection} = await product('inspection-report.js')
  const f = setup(), past = f.open()
  let live = true, obtain = () => null
  const read = async (probe=past,timeout=500) => {
    const readData = diagnosticReader({safeDataInspection, obtain, current:()=>live, options:{}, api:{}, rebirth:probe})
    const data = (await collectInspectionReport({readData,timeout})).data
    assert.doesNotMatch(JSON.stringify(data), /CANARY|船夫|here-a|this-time/)
    return data
  }
  assert.equal((await read()).report.rebirth.status,'empty')
  past.read()
  assert.deepEqual((await read()).report.rebirth, {status:'available',report:{code:'RETURN_CHECKED',checks:1,errors:0}})
  f.frame.active=false
  assert.throws(past.read)
  assert.equal((await read()).report.rebirth.status,'error')
  assert.deepEqual(past.report(),{checks:2,errors:1})
  assert.equal((await read({report:()=>null})).report.rebirth.status,'unavailable')
  await read({report:()=>({checks:0, errors:0, private:'CANARY'})})
  const deferred = Promise.withResolvers()
  obtain = () => deferred.promise
  assert.equal((await read(past,5)).status,'timeout')
  deferred.resolve(null)
  obtain = () => {live=false;return null}
  assert.equal((await read()).report.rebirth,undefined)
})
