import test from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import {createMatrixHost} from '../engine/host.mjs'
import {baseline} from '../engine/config.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}
import {genesisForms} from '../engine/genesis-forms.mjs'
import {newDraft,registerSheet,setPartEnabled,confirmCore,revise,review,archive} from '../engine/atelier/genesis.mjs'
import {exportPersonEdition} from '../engine/atelier/genesis-transfer.mjs'
import {atlas} from '../engine/atelier/atlas.mjs'
import {setup} from '../engine/atelier/studio.js'
import {planWorkshop,resumeWorkshop,worldEditions} from '../engine/workshop-store.mjs'
import {workshopActors} from '../engine/workshop-actors.mjs'
import {worldAtlasData} from '../engine/world-atlas-data.mjs'
import {worldCast,castFields,fileCast,editablePerson,personEditPatch,personImportPatch,readDossierPeople} from '../engine/atlas-transfer.mjs'
import {mountWorldDrawer} from '../engine/world-drawer.mjs'
import {safeDataInspection} from '../inspection-report.js'
import {characterDossierId} from '../engine/character-identity.mjs'
import {initializeState} from '../engine/materials.mjs'
const person='T_CHAR_DOSSIER',secret='NEVER_COPY_THIS'
function seed(){
 const state=initializeState(catalog,{world_ref:'world',session_ref:'chat',branch_ref:'main'})
 const registry=genesisForms(state),draft=registerSheet(newDraft(),registry.forms)
 for(const k of ['plan','anchor','unique','tags'])revise(draft,k,'设定'+k)
 confirmCore(draft)
 for(const [k,v]of Object.entries({name:'沙洲',true_name:secret,public_identity:'船工',diction:'缓慢',height:'一米八'})){
  revise(draft,k,v);review(draft,k,'pass')
 }
 const edition=archive(draft,[],true)
 const progress={atlas:setup(atlas()),game:{ok:true}}
 progress.atlas.team[2].values.name='原有试演'
 progress.atlas.genesis={active:'P01',drafts:{P01:draft},library:[edition]}
 const db={contextKey:'test',revision:1,state}
 return {progress,db,registry,edition}
}
function fixture(){
 const disk=new Map(),files=new Map()
 const ctx={chatId:'trip',characterId:0,chatMetadata:{world_info:'原剧情书'},chat:[],extensionSettings:{},saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}}
 const storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v)),
  commit:async(k,r,v)=>{if((disk.get(k)?.local_revision??0)!==r)return false;disk.set(k,structuredClone(v));return true}}
 const books={listBooks:async()=>[...files.keys()],readBook:async k=>structuredClone(files.get(k)),writeBook:async(k,v)=>{files.set(k,structuredClone(v))}}
 const launch=()=>createMatrixHost({manualReview:true,getContext:()=>ctx,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>catalog,storage,archiveBooks:books,persistSettings:async()=>true,persistMetadata:async()=>true})
 return {launch,files,ctx}
}
test('existing team, reviewed edition and JSON use the same public fields. Scope changes do not fall back to another world',()=>{
 const {progress,db,registry,edition}=seed(),{patch,version}=planWorkshop(db,null,progress)
 for(const c of patch.changes)(db.state.tables[c.tableId]??={})[c.recordId]={values:c.values}
 const listed=worldCast(db),item=listed[0],target={contextKey:db.contextKey,uid:edition.uid,record:1,version,book:worldEditions(db).book}
 assert.equal(worldCast(db,target)[0].name,'沙洲');assert.equal(listed.length,5)
 assert.equal(listed[3].name,'原有试演')
 const rows=castFields(db,item)
 assert.deepEqual(castFields(db,fileCast(exportPersonEdition(edition),registry)[0]),rows)
 assert.deepEqual(rows.map(x=>x.key).sort(),['diction','height','name','public_identity'])
 assert(!JSON.stringify(rows).includes(secret))
 assert.throws(()=>worldCast(db,{...target,version:'old'}))
 db.state.runtime.scope.branch_ref='else'
 assert.deepEqual(worldCast(db),[]);assert.throws(()=>worldCast(db,target))
})
test('confirmed import and edits survive Matrix replay and world book readback without copying the team or changing player',async()=>{
 const {launch,files,ctx}=fixture(),h=launch(),{progress}=seed()
 await h.ensureBound({syncArchive:false})
 const initial=await h.readDatabase(),binding=h.config.read().story.userBinding
 await h.commitDatabase(planWorkshop(initial,null,progress).patch)
 const before=await h.readDatabase(),rows=castFields(before,worldCast(before)[0])
 const patch=personImportPatch(before,rows),id=patch.changes[0].recordId
 const live=await h.commitDatabase(patch)
 assert.equal(characterDossierId(live.state,id),id)
 assert.equal(workshopActors(live.state,id).public_identity,'船工')
 assert.throws(()=>personImportPatch(live,rows),/同名/)
 const input=editablePerson(live,id)
 assert(input.some(f=>f.key==='height.0'),JSON.stringify(input.filter(f=>f.value)))
 for(const k of ['true_name','current_thought','row_uuid','archive_links','identity_ref'])assert.throws(()=>personEditPatch(live,id,{[k]:'X'}))
 assert.throws(()=>personEditPatch(live,id,{name:'重复'},{database:true,dossierId:id}))
 const change=personEditPatch(live,id,{name:'沙洲乙',diction:'先报水位','height.0':'一米八一'})
 const done=await h.commitDatabase(change)
 const result=await h.verifyArchive()
 assert.equal(result.status,'saved');assert.equal(result.revision,done.revision)
 assert(!files.has('原剧情书'));assert.equal(ctx.chatMetadata.world_info,'原剧情书')
 const saved=await readDossierPeople(files.get(result.name),'another')
 assert(saved.some(d=>d.名称==='沙洲乙'&&d.档案.some(f=>f.内容==='先报水位')))
 assert(!JSON.stringify(saved).includes(secret))
 const fresh=launch();await fresh.ensureBound({syncArchive:false});const after=await fresh.readDatabase()
 assert.equal(after.state.tables[person][id].values.diction,'先报水位')
 assert.equal(workshopActors(after.state,id).name,'沙洲乙')
 const people=worldAtlasData(after).rows.filter(x=>x.type==='person')
 assert.equal(people.filter(x=>x.title==='沙洲乙').length,1)
 assert.equal(people.find(x=>x.title==='沙洲乙').v.height,'一米八一')
 assert.equal(resumeWorkshop(after).progress.atlas.genesis.library[0].title,'沙洲')
 assert.deepEqual(fresh.config.read().story.userBinding,binding)
})
test('world workshop and atlas share one import flow. A failed sync retries only the book and editing retains the original ID',async()=>{
 const w=new Window(),doc=w.document,{launch}=fixture(),h=launch()
 await h.ensureBound({syncArchive:false})
 let db=await h.commitDatabase(planWorkshop(await h.readDatabase(),null,seed().progress).patch),writes=0,syncs=0
 const read=async()=>db,commit=async(p,guard)=>{guard();writes++;return db=await h.commitDatabase(p)}
 const service={read,commit,archiveName:'试演存档',sync:async guard=>{guard();if(!syncs++)throw Error('OFFLINE');return h.verifyArchive()}}
 const drawer=mountWorldDrawer(doc,{workspace:{report:()=>({})},readAtlasSnapshot:read,workshopService:service,atlasTransfer:()=>service})
 const get=s=>doc.querySelector('.tw-atlas')?.shadowRoot?.querySelector(s),op=x=>'[data-transfer="'+x+'"]'
 const wait=async s=>{for(let i=0;i<200;i++){if(get(s)&&!get(s).closest('[inert]'))return get(s);await new Promise(r=>setTimeout(r,5))}assert.fail(s+' '+get('main')?.textContent.slice(-220))}
 const hit=async s=>(await wait(op(s))).click()
 try{
  await drawer.open('workshop')
  doc.querySelector('[data-workshop=dossier]').click()
  const sel=await wait('main select')
  assert.equal(sel.options.length,5);assert.match(sel.textContent,/原有试演/)
  await hit('selectLocal');await wait(op('publish'))
  assert.doesNotMatch(get('main').textContent,/NEVER_COPY/);assert.match(get('main').textContent,/试演存档/)
  await hit('publish');await wait(op('retryBook'))
  const id=Object.keys(db.state.tables[person]).find(k=>db.state.tables[person][k].values.name==='沙洲')
  assert.ok(id);assert.equal(writes,1)
  const report=safeDataInspection({worldAtlas:drawer.report().atlas})
  assert.doesNotMatch(JSON.stringify(report),/沙洲|船工|NEVER_COPY/)
  await hit('retryBook');await hit('view')
  assert.equal(syncs,2);assert.equal(writes,1)
  ;(await wait('[data-edit-person]')).click()
  const picker=await wait('main select')
  const field=get('[data-edit-value]')
  field.value='改名甲';field.oninput()
  picker.value='1';picker.onchange()
  const second=get('[data-edit-value]')
  second.value='改写乙';second.oninput()
  await hit('editPreview');await wait(op('commitLocal'))
  assert.match(get('main').textContent,/核对 2 处修改/)
  await hit('commitLocal');await wait('[data-edit-person]')
  assert.equal(writes,2);assert.equal(syncs,2)
  assert.ok(Object.values(db.state.tables[person][id].values).includes('改名甲'))
  ;(await wait('[data-edit-person]')).click()
  await hit('cancelEdit');await wait('[data-edit-person]')
  assert.equal(writes,2)
 }finally{drawer.invalidate();await w.happyDOM.abort()}
})

test('a P01 on a non-person edition reopens in its world without registering an extra person',()=>{
 const {progress,db,registry}=seed(),d=registerSheet(newDraft('O04'),registry.forms)
 for(const k of ['plan','anchor','unique','tags'])revise(d,k,'物件'+k)
 confirmCore(d);setPartEnabled(d,'P01',true)
 revise(d,'P01_0',secret);review(d,'P01_0','pass')
 const book=progress.atlas.genesis
 book.active=d.id;book.drafts[d.id]=d
 const item=archive(d,book.library,true)
 const {patch,version}=planWorkshop(db,null,progress)
 for(const c of patch.changes)(db.state.tables[c.tableId]??={})[c.recordId]={values:c.values}
 const loaded=resumeWorkshop(db).progress.atlas.genesis
 assert.equal(loaded.library.length,2)
 assert.equal(loaded.drafts.O04.cells.P01_0.value,secret)
 assert.equal(loaded.library[1].draft.id,'O04')
 assert.equal(worldCast(db).length,5);assert.equal(worldCast(db)[0].name,'沙洲')
 assert.throws(()=>worldCast(db,{contextKey:db.contextKey,uid:item.uid,record:1,version,book:worldEditions(db).book}))
 assert.throws(()=>exportPersonEdition(item))
})
