// Audit of the pinned product's archive subscriber. This asserts the observed
// double notification, not the desired behavior after the product is changed.
// Run: node notify.mjs /absolute/path/to/clean/product
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

if (!process.argv[2]) throw Error('Pass a clean test checkout as the first argument')
const cwd = resolve(process.argv[2])
const git = (...args) => execFileSync('git', args, {cwd, encoding:'utf8'}).trim()
const verify = () => {
  assert.equal(git('rev-parse', 'HEAD'), 'f3469974a8bad4752d06ae69730092b85ed3e702')
  assert.equal(git('status', '--porcelain', '-uno'), '')
}
verify()
const load = path => import(pathToFileURL(resolve(cwd, path)))
const {IDBFactory} = createRequire(resolve(cwd, 'package.json'))('fake-indexeddb')
const {createMatrixHost} = await load('engine/host.mjs')
const {indexedStorage} = await load('engine/controller.mjs')
const {createTableService} = await load('tables/service.js')
const {createConditionService} = await load('tables/condition-service.js')
const {reply} = await load('tests/fixtures/matrix-foundation-intake.js')
const catalog = JSON.parse(readFileSync(resolve(cwd, 'engine/catalog.json'), 'utf8'))

// All storage, native context, and history material are private to this run.
const context = {chatId:'scope', characterId:0, chatMetadata:{}, chat:[],
  extensionSettings:{}, saveChat:async()=>true}
const getContext = () => context
const storage = indexedStorage(new IDBFactory())
const commit = storage.commit
let accepted = 0
storage.commit = async (...args) => {
  const result = await commit(...args)
  if (result) accepted++
  return result
}
const matrixHost = createMatrixHost({getContext, storage, getSource:()=>({}),
  loadCatalog:async()=>catalog, persistSettings:async()=>true,
  persistMetadata:async()=>true, assertIdle:()=>{}})
await matrixHost.ensureDatabase()
const matrixDatabase = {
  read:()=>matrixHost.readDatabase(), commit:input=>matrixHost.commitDatabase(input),
  subscribe:fn=>matrixHost.subscribe(fn)
}
const conditionService = createConditionService({database:matrixHost.createConditionDatabaseBridge(), getContext})
const service = createTableService({getContext, matrixDatabase, matrixHost, conditionService,
  store:{read:()=>({key:'scope'})}, request:async()=>{ throw Error('Unexpected model call') }})
const api = service.matrixFoundation
const prepare = async (label, text) => {
  const draft = await api.prepare({kind:'history', sourceKind:'text', label, text})
  return api.preview(draft.id, reply('【双层历史事件／1】\n2 事件标题：'+text))
}

// Compare the exact event object sent to the host subscriber with the event
// received by the archive subscriber. The local onCommitted path has no args.
const hostEvents = []
const calls = []
const stopHost = matrixHost.subscribe(event => hostEvents.push(event))
const stopArchive = service.subscribeArchive((...args) => calls.push(args))
const history = async (draft, expectedCount, unsubscribed = false, replay = false) => {
  const before = await matrixDatabase.read()
  const start = accepted
  hostEvents.length = calls.length = 0
  const result = await api.commit(draft.id, {reviewed:true})
  const after = await matrixDatabase.read()
  const writes = accepted - start
  const revisions = after.revision - before.revision
  assert.equal(result.repeated, replay)
  assert.equal(writes, replay ? 0 : 1)
  assert.equal(revisions, writes)
  assert.equal(Object.keys(after.state.tables.T_DYN_EVENTS).length, expectedCount)
  assert.equal(hostEvents.length, writes)
  if (writes) assert.equal(hostEvents[0].database, true)
  const sources = calls.map(args => !args.length ? 'local' :
    args[0] === hostEvents[0] && hostEvents.length ? 'host' : 'unknown')
  assert.deepEqual(sources, unsubscribed || replay ? [] : process.argv.includes('--trial') ? ['host'] : ['host', 'local'])
  console.log(JSON.stringify({step:replay ? 'replay' : unsubscribed ? 'unsubscribed' : 'confirm',
    writes, revisions, hostNotices:hostEvents.length, archiveCalls:sources, events:expectedCount}))
}

// Exclude preparation and draft writes from the confirmation totals.
const first = await prepare('第一段', '推开渡口木门')
await history(first, 1)
await history(first, 1, false, true)
stopArchive()
const second = await prepare('第二段', '合上渡口木门')
await history(second, 2, true)
stopHost()
verify()
