import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {genesisForms} from '../engine/genesis-forms.mjs'
import {genesisMessages,genesisReply} from '../engine/genesis-ai.mjs'
import {modules,objectParts,catalog as blueprints} from '../engine/atelier/genesis-catalog.mjs'
import {registerSheet,newDraft,groups,partSpec,partEnabled,setPartEnabled,selectForm,previewTemplate,compositionStats,
 selectedRows,stageChanges,applyChanges,revise,review,archive,confirmCore,actor,toPerson} from '../engine/atelier/genesis.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

const registry=genesisForms({schema:Object.fromEntries(catalog.tables.map(t=>[t.id,t]))})
const marker='PRIVATE_OBJECT_MANUSCRIPT'
function draft(id){
 const d=registerSheet(newDraft(id),registry.forms)
 for(const k of ['plan','tags','unique','anchor'])revise(d,k,k)
 confirmCore(d)
 return d
}
const partRows=d=>selectedRows(d).filter(r=>objectParts.has(r.part))
test('P01–P10 use original addresses in each O draft, with no character or tag records',()=>{
 assert.equal(modules.length,68)
 const keys=modules.filter(m=>m.id[0]==='P').map(m=>m.id)
 assert.deepEqual([...objectParts.keys()],keys)
 for(const key of keys)assert.equal(blueprints.get(key).labels.length,objectParts.get(key).labels.length)
 const actorDraft=draft('P01')
 assert.equal(partSpec(actorDraft,'P01').labels[0],'核心选择')
 assert.equal(partRows(actorDraft).filter(r=>r.table==='T_CHAR_DOSSIER').length,100)
 for(const {id} of modules.filter(m=>m.id.startsWith('O'))){
  const d=draft(id)
  assert.deepEqual(groups(d),[id]);assert.equal(partRows(d).length,0)
  for(const key of keys.toReversed())setPartEnabled(d,key,true)
  setPartEnabled(d,'P01',true)
  assert.deepEqual(groups(d),[id,...keys])
  const rows=partRows(d)
  assert.equal(rows.length,30);assert.equal(new Set(rows.map(r=>r.key)).size,30)
  assert.equal(rows[0].label,'成立的关键')
  assert(!rows.some(r=>r.table||r.owner||r.attachment))
  const batch=stageChanges(d,Object.fromEntries(rows.map(r=>[r.key,'内容'+r.key])))
  assert.equal(batch.length,30);applyChanges(d,batch)
  for(const r of rows)review(d,r.key,'pass')
  const edition=archive(d,[],true)
  assert.equal(edition.id,id);assert(!actor(edition));assert.throws(()=>toPerson(edition,0),/GENESIS_ID/)
  assert(edition.records.every(r=>r.tableId==='T_SYS_GENESIS_WORKBENCH'))
  const copy=registerSheet(structuredClone(edition.draft),registry.forms)
  assert.deepEqual(partRows(copy),rows)
  assert.throws(()=>genesisMessages({d,stage:'profile',registry}),/请选择人物写作阶段/)
  assert.throws(()=>genesisReply({d,stage:'profile',registry,raw:''}),/请选择人物写作阶段/)
 }
 assert.throws(()=>setPartEnabled(draft('W01'),'P01',true),/GENESIS_PART/)
})
test('object scope changes suspend the draft, reject stale edits and never carry excluded text into an edition',()=>{
 const d=draft('O04'),other=draft('O03')
 for(const o of [d,other])setPartEnabled(o,'P01',true)
 const edit=stageChanges(d,{P01_0:marker})
 assert.throws(()=>applyChanges(other,edit),/GENESIS_STALE/)
 setPartEnabled(d,'P01',false)
 assert.throws(()=>applyChanges(d,edit),/GENESIS_STALE/)
 assert.equal(partEnabled(d,'P01'),false)
 setPartEnabled(d,'P01',true);applyChanges(d,edit)
 review(d,'P01_0','pass');revise(d,'O04_0','普通物品');review(d,'O04_0','pass')
 setPartEnabled(d,'P01',false)
 assert(!d.cells.P01_0);assert.equal(d.pausedCells.P01_0.status,'pass')
 assert(!JSON.stringify(archive(d,[],true)).includes(marker))
 const copy=registerSheet(JSON.parse(JSON.stringify(d)),registry.forms)
 setPartEnabled(copy,'P01',true)
 assert.equal(copy.cells.P01_0.value,marker);assert.equal(copy.cells.P01_0.status,'pass')
 assert.equal(archive(copy,[],true).values.P01_0,marker)
})
test('extras stay on the object main part and inspection exposes only selection counts',()=>{
 const d=draft('O02')
 const f=registry.forms.find(f=>f.extra&&!f.phone&&!f.part&&f.id!=='T_CHAR_HISTORY')
 assert(f);setPartEnabled(d,'P01',true)
 assert.throws(()=>selectForm(d,f.id,1,'P01'),/GENESIS_PART/)
 selectForm(d,f.id,1,d.id)
 const source={draft:{extras:structuredClone(d.extras)}}
 assert.throws(()=>previewTemplate(d,source,'P01'),{code:'GENESIS_COMPOSITION'})
 setPartEnabled(d,'P01',false)
 assert(selectedRows(d).some(r=>r.table===f.id&&r.part===d.id))
 setPartEnabled(d,'P01',true);revise(d,'P01_0',marker)
 const composition=compositionStats(d)
 assert.equal(composition.objectParts,1)
 const report=safeRuntimeInspection({workshop:{stage:'available',flow:{stage:'available',genesis:{stage:'available',composition}}}})
 assert.equal(report.genesisComposition.objectParts,1)
 assert(!JSON.stringify(report).includes(marker))
})
