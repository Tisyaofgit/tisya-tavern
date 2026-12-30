// Baseline f3469974. Synthetic Matrix host, in-memory compare-and-swap, no live chat.
// Counts Runtime.set dispatches separately from actual business changes and storage commits.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
if(!process.argv[2])throw Error('Expected path to product checkout with npm ci')
const root=resolve(process.argv[2],'engine')
const load=name=>import(pathToFileURL(resolve(root,name+'.mjs')).href)
const catalog=JSON.parse(readFileSync(resolve(root,'catalog.json'),'utf8'))
const {createMatrixHost}=await load('host')
const {baseline}=await load('config')
const {genesisForms}=await load('genesis-forms')
const {newDraft,registerSheet,confirmCore,revise,review,archive}=await load('atelier/genesis')
const {atlas,displayName}=await load('atelier/atlas')
const {names}=await load('atelier/design')
const {openingDraft}=await load('atelier/actor-opening')
const {setup}=await import(pathToFileURL(resolve(root,'atelier/studio.js')).href)
const {planWorkshop,worldEditions}=await load('workshop-store')
const {workshopActors}=await load('workshop-actors')
const {worldAtlasData}=await load('world-atlas-data')
const {worldCast,castFields,personImportPatch,personEditPatch}=await load('atlas-transfer')
const {characterDossierId}=await load('character-identity')
const {Runtime}=await load('runtime')

const disk=new Map()
let commits=0
const storage={
  get:async id=>structuredClone(disk.get(id)),
  set:async(id,value)=>disk.set(id,structuredClone(value)),
  commit:async(id,expected,value)=>{
    if((disk.get(id)?.local_revision??0)!==expected)return false
    commits++
    disk.set(id,structuredClone(value))
    return true
  }
}
const context={chatId:'demo',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},
  saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}}
const launch=()=>createMatrixHost({manualReview:true,getContext:()=>context,
  getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  storage,loadCatalog:async()=>catalog,persistSettings:async()=>true,persistMetadata:async()=>true})
const h=launch()
await h.ensureBound({syncArchive:false})
const db=await h.readDatabase()
const draft=registerSheet(newDraft(),genesisForms(db.state).forms)
for(const k of ['plan','anchor','unique','tags'])revise(draft,k,'测试'+k)
confirmCore(draft)
for(const [k,v] of Object.entries({name:'青洲',true_name:'HIDDEN_VALUE',height:'一米八'})){
  revise(draft,k,v);review(draft,k,'pass')
}
const edition=archive(draft,[],true)
const progress={atlas:setup(atlas()),game:{ok:true}}
progress.atlas.genesis={active:'P01',drafts:{P01:draft},library:[edition]}
const {patch,version}=planWorkshop(db,null,progress)
const source=await h.commitDatabase(patch)
const selected={contextKey:db.contextKey,uid:edition.uid,record:1,version,book:worldEditions(source).book}
const fields=s=>castFields(s,worldCast(s,selected)[0])
const imported=personImportPatch(source,fields(source))
assert.ok(!JSON.stringify(imported).includes('HIDDEN_VALUE'))
const id=imported.changes[0].recordId
const p='T_CHAR_DOSSIER',e='T_SYS_ENTITIES'
const persons=s=>worldAtlasData(s).rows.filter(x=>x.type==='person')
const first=await h.commitDatabase(imported)
assert.equal(characterDossierId(first.state,id),id)
assert.throws(()=>personImportPatch(first,fields(first)),/同名/)
const local=setup(atlas())
const slot={k:'guest',slot:names[1]}
local.team[1]=openingDraft(local.team,1,null,{profile:workshopActors(first.state,id)}).next
assert.equal(displayName(local,slot),'青洲')
const edit=personEditPatch(first,id,{name:'白洲'})
const stale=personEditPatch(first,id,{name:'白洲'})
assert.notEqual(stale.operationId,edit.operationId)
const start=commits
const renamed=await h.commitDatabase(edit)
assert.equal(commits-start,1)
const again=await h.commitDatabase(edit)
assert.equal(again.receipt.replayed,true)
await assert.rejects(h.commitDatabase(stale),{code:'SAVE_CONFLICT'})
assert.equal(commits-start,1)
assert.equal(persons(renamed).filter(r=>r.title==='白洲').length,1)
assert.equal(workshopActors(renamed.state,id).name,'白洲')
assert.equal(displayName(local,slot),'青洲')
local.team[1]=openingDraft(local.team,1,null,{profile:workshopActors(renamed.state,id)}).next
assert.equal(displayName(local,slot),'白洲')
assert.equal(renamed.state.tables[e][id].states.name,'derived')
assert.equal(renamed.state.tables[e][id].values.name,'白洲')
assert.equal(worldCast(renamed,selected)[0].name,'青洲')
const other=personImportPatch(renamed,fields(renamed))
assert.notEqual(other.changes[0].recordId,id)
const two=await h.commitDatabase(other)
assert.equal(persons(two).length,2)
const long='洲'.repeat(25)
const longEdit=personEditPatch(two,id,{name:long})
const counts={nameSets:0,derivedSets:0,unchangedDerived:0}
const set=Runtime.prototype.set
let saved
try{
  Runtime.prototype.set=function(target,value,state,...rest){
    if(this.activeOperation===longEdit.operationId&&target[2]==='name'){
      if(target[0]===p)counts.nameSets++
      if(target[0]===e&&state==='derived'){
        counts.derivedSets++
        if(this.record(e,target[1]).values.name===value)counts.unchangedDerived++
      }
    }
    return set.call(this,target,value,state,...rest)
  }
  const prev=commits
  saved=await h.commitDatabase(longEdit)
  assert.equal(commits-prev,1)
}finally{Runtime.prototype.set=set}
assert.deepEqual(counts,{nameSets:1,derivedSets:2,unchangedDerived:1})
const cold=launch()
await cold.ensureBound({syncArchive:false})
const after=await cold.readDatabase()
for(const snap of [saved,after]){
  assert.equal(persons(snap).length,2)
  assert.ok(persons(snap).some(r=>r.title===long))
  assert.equal(snap.state.tables[e][id].values.name,long)
  assert.equal(workshopActors(snap.state).some(x=>x.id===id),false)
  assert.throws(()=>workshopActors(snap.state,id),{code:'ACTOR_DATA'})
}
console.log({importRows:imported.changes.length,renameCommits:1,replayCommits:0,staleRejected:true,
  mapDraftCopiedOnce:true,peopleAfterSecondImport:2,...counts,atlasHasLong:true,workshopHasLong:false,coldConfirmed:true})
