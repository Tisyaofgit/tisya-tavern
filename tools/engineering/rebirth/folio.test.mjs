import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {product} from './product.mjs'
import {impression} from './witness.mjs'

const {Runtime} = await product('engine/runtime.mjs')
const {initializeState} = await product('engine/materials.mjs')
const {heartScope, heartSchema, heartId, HEART_WORLD} = await product('engine/heart-store.mjs')
const {fateMessages, fateGroups} = await product('engine/fate-turn.mjs')
const {newPage, entryKey} = await product('status/folio-state.js')
const {decks} = await product('status/volumes.js')
const catalog = JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))

for (const [id, live] of [['fate01',[6,8,9,10]], ['fate02',[3,4]]]) {
  test(id+' keeps the past private in all six mode and approval combinations', () => {
    const e = new Runtime(initializeState(catalog, {
      world_ref:'river',session_ref:'child',branch_ref:'main',audience:'author'
    }))
    e.newRecord('T_CHAR_DOSSIER',{name:'阿青'},'a')
    e.newRecord('T_CHAR_DOSSIER',{name:'船夫'},'b')
    const {key,people} = heartScope({state:e.data})
    const actor = people.find(p=>p.entity === 'a').id
    const lead = people.find(p=>p.entity === 'b').id
    const i = decks.findIndex(d=>d.id === id)
    const k = entryKey(i,lead)
    const page = newPage(i,lead)
    assert.equal(page.approved,false)
    assert.equal(page.mode,'内页')
    page.setup.fill(impression)
    page.values.fill('CANARY')
    page.cue = '阿青把信收进袖口。'
    const rid = heartId(key,'folio',actor)
    e.data.schema[HEART_WORLD] = heartSchema(HEART_WORLD)
    e.newRecord(HEART_WORLD,{scope_key:key,panel:'folio',
      payload:{version:1,cast:true,leadId:lead,entries:{[k]:page}}},rid)
    const current = e.record(HEART_WORLD,rid).values.payload.entries[k]
    for (const mode of ['内页','参考','续填']) for (const approved of [false,true]) {
      Object.assign(current,{mode,approved})
      const before = structuredClone(current)
      const out = JSON.stringify(fateMessages(e.data))
      const group = fateGroups(e.data).find(g=>g.kind === 'folio')
      assert.doesNotMatch(out,/私吞|CANARY/)
      assert.equal(out.includes(page.cue),mode !== '内页' && approved)
      assert.equal(!!group,mode !== '内页')
      assert.deepEqual(group?.fill.map(x=>x.n) ?? [],mode === '续填' ? live : [])
      assert.deepEqual(current,before)
    }
  })
}
