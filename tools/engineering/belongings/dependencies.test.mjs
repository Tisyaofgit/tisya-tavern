import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {dossierDependencies} from './dependencies.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT,p)))
const {changedSharedDossiers}=await load('engine/shared-character-directory.mjs')
const {inversePatch}=await load('engine/journal.mjs')
const D='T_CHAR_DOSSIER', L='M_LIST_VALUES', Q='M_QUANTITIES', T='M_WORLD_TIME'
const U='M_UNITS', C='M_CALENDAR_RULES', P='T_STATIC_PLACES'
const row=values=>({values})
const child=(owner_field,extra)=>row({owner_table:D,owner_row_uuid:'a',owner_field,...extra})
function fixture(){
  const scope={world_ref:'river',session_ref:'here',branch_ref:'main'}
  const fields=[['aliases',L],['height',Q],['birth_time',T],['birth_place_ref',P]].map(([key,ref])=>({key,ref}))
  const tables={
    [D]:{a:row({aliases:['live'],height:'height',birth_time:'born',birth_place_ref:'place'}),b:row({aliases:[]})},
    [L]:{live:child('aliases',{text_value:'渡鸦'}),old:child('aliases',{text_value:'旧名'})},
    [Q]:{height:child('height',{value:172,unit_ref:'cm'})},
    [T]:{born:child('birth_time',{calendar_ref:'spring',year:5})},
    [U]:{cm:row({label:'厘米'}),m:row({label:'米'})},
    [C]:{spring:row({label:'春'}),other:row({label:'冬'})},
    [P]:{place:row({name:'北岸'})},
    M_CALENDAR_MONTHS:{one:row({calendar_ref:'spring',days:30})}
  }
  return {local_revision:1,state:{tables,runtime:{scope},schema:{[D]:{fields}}},journal:{scope,entries:[]}}
}
function change(before,edit){
  const next=structuredClone(before),n=++next.local_revision
  edit(next.state.tables)
  next.journal.entries.push({uid:'m'+n,signature:'s'+n,revision:n,
    pre_turn_snapshot:{inverse_patch:inversePatch(before.state,next.state)}})
  return next
}
const start=b=>dossierDependencies('owner',b,changedSharedDossiers)
test('native text directory ignores a list-only edit. Extended scope marks its parent without refreshing retired rows',()=>{
  const b=fixture(),advance=start(b)
  const active=change(b,t=>t[L].live.values.text_value='青洲')
  assert.deepEqual(changedSharedDossiers(b,active),new Set())
  assert.deepEqual(advance('owner',active),new Set(['a']))
  const old=change(active,t=>t[L].old.values.text_value='旧名二')
  assert.deepEqual(advance('owner',old),new Set())
})
test('reparenting, undo and later child-only edits track both sides of the active selection',()=>{
  const b=fixture(),advance=start(b)
  const moved=change(b,t=>{
    t[D].a.values.aliases=[]
    t[D].b.values.aliases=['live']
    t[L].live.values.owner_row_uuid='b'
  })
  assert.deepEqual(advance('owner',moved),new Set(['a','b']))
  const renamed=change(moved,t=>t[L].live.values.text_value='青洲')
  assert.deepEqual(advance('owner',renamed),new Set(['b']))
  const back={...b,local_revision:renamed.local_revision+1}
  assert.deepEqual(advance('owner',back),new Set(['a','b']))
  assert.deepEqual(advance('owner',change(back,t=>t[L].live.values.text_value='新名')),new Set(['a']))
})
test('quantity, time, unit, calendar, month and birth place affect the source person only',()=>{
  for(const [table,id,field,value] of [[Q,'height','value',0],[T,'born','year',3],[U,'cm','label','厘米二'],
    [C,'spring','label','新历'],['M_CALENDAR_MONTHS','one','days',31],[P,'place','name','南岸']]){
    const b=fixture(),next=change(b,t=>t[table][id].values[field]=value)
    assert.deepEqual(start(b)('owner',next),new Set(['a']))
  }
})
test('a changed unit rebinds dependants. A month moving away still touches its former calendar',()=>{
  const b=fixture(),advance=start(b)
  const meters=change(b,t=>t[Q].height.values.unit_ref='m')
  assert.deepEqual(advance('owner',meters),new Set(['a']))
  const cm=change(meters,t=>t[U].cm.values.label='公分')
  assert.deepEqual(advance('owner',cm),new Set())
  const m=change(cm,t=>t[U].m.values.label='公尺')
  assert.deepEqual(advance('owner',m),new Set(['a']))
  assert.deepEqual(advance('owner',change(m,t=>t.M_CALENDAR_MONTHS.one.values.calendar_ref='other')),new Set(['a']))
})
test('deleting a parent refreshes it. A dangling selected row, malformed owner or missing journal retires the index',()=>{
  const b=fixture(),removed=change(b,t=>delete t[D].a)
  assert.deepEqual(start(b)('owner',removed),new Set(['a']))
  for(const edit of [t=>delete t[L].live,t=>delete t[L].live.values.owner_field,
    t=>t[L].live.values.owner_row_uuid='ghost',t=>t[L].old.values.owner_row_uuid='ghost']){
    assert.equal(start(b)('owner',change(b,edit)),null)
  }
  const next=change(b,t=>t[L].live.values.text_value='新名')
  delete next.journal.entries[0].pre_turn_snapshot
  assert.equal(start(b)('owner',next),null)
})
test('changed owner, branch, rules, metadata or schema invalidate instead of publishing stale IDs',()=>{
  for(const edit of [n=>n.journal.scope.branch_ref='fork',n=>n.state.runtime.scope={...n.journal.scope,session_ref:'new'},
    n=>n.journal.entries[0].pre_turn_snapshot.inverse_patch=[{path:['schema',T]}],
    n=>n.journal.entries[0].pre_turn_snapshot.inverse_patch=[{path:['tables','M_UNIT_RATIOS','r']}]]){
    const b=fixture(),next=change(b,t=>t[L].live.values.text_value='新名')
    const advance=start(b)
    assert.equal(advance('sibling',next),null)
    assert.equal(advance('owner',next),null)
    edit(next)
    assert.equal(start(b)('owner',next),null)
  }
  const b=fixture()
  b.state.tables.X_RECORD_META={record:row({table_id:L,record_id:'live'})}
  assert.equal(start(b)('owner',change(b,t=>t.X_RECORD_META.record.values.deleted=true)),null)
})
test('calendar formula identity and storage identity can differ',()=>{
  const b=fixture()
  b.state.tables[C].spring.values.calendar_id='logical'
  b.state.tables[T].born.values.calendar_ref='logical'
  const next=change(b,t=>t[C].spring.values.calendar_id='new')
  assert.deepEqual(start(b)('owner',next),new Set(['a']))
})
test('native Matrix sample detects an edit to a selected language without following its retired sibling',async()=>{
  const {worlds}=await import('./sample.mjs')
  const {bundle}=worlds().source
  bundle.journal={scope:bundle.state.runtime.scope,entries:[]}
  const advance=start(bundle)
  const next=change(bundle,t=>t[L].a.values.text_value='新词')
  assert.deepEqual(changedSharedDossiers(bundle,next),new Set())
  assert.deepEqual(advance('owner',next),new Set(['person']))
  assert.deepEqual(advance('owner',change(next,t=>t[L].past.values.text_value='旧词')),new Set())
})
