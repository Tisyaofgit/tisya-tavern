import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {genesisForms,readGenesisSheet} from '../engine/genesis-forms.mjs'
import {worldlineFormSchemas} from '../engine/worldline-schema.mjs'
import {worldlinePackAsWorkshop} from '../engine/worldline-package.mjs'
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs'
import {sample} from '../engine/atelier/genesis-panel.js'
import {modules,families} from '../engine/atelier/genesis-catalog.mjs'
import {recordOpinion,opinion,citeOpinions,basisFor,discussionStats,registerSheet,newDraft,cell,sheet,review,revise,confirmCore,archive,parseChanges,stageChanges,applyChanges,toPerson,summary} from '../engine/atelier/genesis.mjs'
import {atlas} from '../engine/atelier/atlas.mjs'
import {setup} from '../engine/atelier/studio.js'
import {planWorkshop,resumeWorkshop} from '../engine/workshop-store.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
const secret='CANARY_PRIVATE_DRAFT'
const setupForms=()=>{
 const schema=Object.fromEntries([...catalog.tables,...worldlineFormSchemas(sample)].map(t=>[t.id,t]))
 return genesisForms({schema},[sample])
}
const {forms,tags}=setupForms()
function draft(id='P01'){
 const d=registerSheet(newDraft(id),forms)
 for(const k of ['plan','tags','unique','anchor'])revise(d,k,'方案'+k)
 d.notes.push('保留原话。');confirmCore(d)
 if(id.startsWith('P')){revise(d,'name','苏荷');review(d,'name','pass')}
 return d
}
test('all 68 modules have distinct author fields and reviewable editions',()=>{
 assert.equal(modules.length,68);assert.equal(new Set(modules.map(m=>m.id)).size,68)
 assert.deepEqual(Object.keys(families).map(p=>modules.filter(m=>m.id.startsWith(p)).length),[10,8,6,8,8,7,7,8,6])
 const library=[]
 for(const {id} of modules){
  const d=draft(id),k=id+'_0'
  assert.ok(sheet(d).some(f=>f.key===k))
  revise(d,k,'示例');review(d,k,'pass')
  const edition=archive(d,library,true)
  assert.ok(edition.fields.some(f=>f.part===id))
  assert.equal(edition.values[k],'示例')
 }
 assert.equal(library.length,68)
})
test('uses real form owners, 100 author fields and four tag fields, all three repeatable archives',()=>{
 const d=draft()
 d.linked=[2,1,1]
 const rows=sheet(d)
 assert.equal(rows.filter(f=>f.owner==='cells'||f.owner==='tags').length,104)
 assert.equal(rows.filter(f=>f.owner==='archive').length,63)
 assert.equal(new Set(rows.map(r=>r.key)).size,rows.length)
 assert.ok(tags.length>400)
 const {result}=readGenesisSheet('【人物原点档案／1】\n3：旧名\n5：L2\n【人物秘密金库／2】\n4：失准的秤',forms,rows)
 assert.deepEqual({...result},{name:'旧名',true_name_lock:'L2',r0_1_name:'失准的秤'})
 assert.throws(()=>readGenesisSheet('【人物秘密金库／3】\n4：新',forms,rows))
 assert.throws(()=>readGenesisSheet('【人物原点档案／1】\n4 显示名称：新',forms,rows))
 assert.throws(()=>readGenesisSheet('【人物原点档案／1】\n1：内部编号',forms,rows))
 const preview=stageChanges(d,result);assert.equal(preview.length,2)
 applyChanges(d,preview)
 assert.equal(cell(d,'name').value,'苏荷')
 for(const k of ['r0_1_name','true_name_lock'])review(d,k,'pass')
 const book=archive(d,[],true),p=toPerson(book,0)
 assert.equal(p.linked[0][0].name,'失准的秤')
 assert.equal(p.values.name,'苏荷');assert.deepEqual(p.visible,[])
})
test('rejected corrections preserve decisions and the source quote, staged replay cannot overwrite approval',()=>{
 const d=draft(),library=[]
 revise(d,'diction','大大咧咧');cell(d,'diction').note='给一个她独有的说法'
 cell(d,'diction').motif='钟点';cell(d,'diction').tags=[tags[0]]
 review(d,'diction','return')
 assert.throws(()=>review(d,'diction','pass'))
 assert.throws(()=>archive(d,library,true))
 const {changes,ignored}=parseChanges(d,'name：别的名字\ndiction：说坏消息先报时\nvoice：新增\n__proto__：x',true)
 assert.equal(ignored,3);assert.equal(changes.length,1)
 applyChanges(d,changes,true);assert.throws(()=>applyChanges(d,changes,true))
 assert.throws(()=>archive(d,library,true))
 review(d,'diction','pass')
 const edition=archive(d,library,true)
 review(d,'diction','draft');revise(d,'diction','改名')
 assert.equal(edition.values.diction,'说坏消息先报时')
 assert.deepEqual(edition.draft.notes,['保留原话。'])
 assert.equal(edition.draft.cells.diction.history[0].note,'给一个她独有的说法')
 assert.equal(edition.draft.cells.diction.tags[0].id,tags[0].id)
})
test('YAML worldline registration, required and typed fields, revocation does not erase previous editions',async()=>{
 const r=await createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:worldlinePackAsWorkshop(sample),enabled:true}])
 assert.equal(r.draft.worldlinePacks.length,1)
 const d=draft(),ext=forms.find(f=>f.pack)
 d.extras=[{part:'P05',id:ext.id}]
 const k=ext.id+'.shift',n=ext.id+'.rounds'
 assert.throws(()=>archive(d,[],true))
 revise(d,k,'日班');assert.throws(()=>review(d,k,'pass'))
 revise(d,k,'晚班');review(d,k,'pass')
 revise(d,n,'1.2');assert.throws(()=>review(d,n,'pass'))
 revise(d,n,'0');review(d,n,'pass')
 const item=archive(d,[],true)
 registerSheet(d,forms.filter(f=>!f.pack))
 assert.throws(()=>archive(d,[],true),/停用/)
 assert.equal(item.values[k],'晚班')
})
test('art and voice remain text-only, unapproved content is not part of the accepted values',()=>{
 const d=draft();d.media.push('portrait','voicePrompt')
 revise(d,'portrait','中文描述');assert.throws(()=>review(d,'portrait','pass'))
 revise(d,'portrait','One adult, full body.');review(d,'portrait','pass')
 revise(d,'voicePrompt','Warm tone, measured delivery.');review(d,'voicePrompt','pass')
 revise(d,'diction',secret);review(d,'diction','omit')
 const x=archive(d,[],true)
 assert.doesNotMatch(JSON.stringify(x.values),/CANARY/)
 assert.equal(x.values.voicePrompt,'Warm tone, measured delivery.')
 assert.equal(toPerson(x,0).values.portrait,undefined)
})
test('branch-local drafts are not in prompt manifest. Correct CAS fence, same-version no-op and restore',()=>{
 const db={contextKey:'c',revision:0,state:{tables:{},runtime:{scope:{branch_ref:'a'}}}}
 const progress={atlas:setup(atlas()),game:{ok:true}}
 const commit=task=>{for(const {tableId,recordId,values} of task.patch.changes)(db.state.tables[tableId]??={})[recordId]={values};db.revision++}
 progress.atlas.genesis={drafts:{P01:{motif:secret}}}
 const task=planWorkshop(db,null,progress);commit(task)
 const rows=task.patch.changes.filter(x=>x.values.payload.includes(secret));assert.equal(rows.length,1)
 assert.equal(JSON.parse(rows[0].values.payload).drafts.P01.motif,secret)
 assert.throws(()=>planWorkshop(db,null,progress))
 const one=resumeWorkshop(db)
 assert.equal(planWorkshop(db,one.version,one.progress),null)
 db.state.runtime.scope.branch_ref='b'
 const two=resumeWorkshop(db);assert.equal(two.progress.atlas.genesis,undefined)
 two.progress.atlas.genesis={drafts:{}}
 commit(planWorkshop(db,two.version,two.progress))
 db.state.runtime.scope.branch_ref='a'
 assert.equal(resumeWorkshop(db).progress.atlas.genesis.drafts.P01.motif,secret)
})
test('diagnostics only include fixed codes and counts',()=>{
 for(const stage of ['empty','collecting','unavailable','timeout','error','available']){
  const flow={stage,genesis:{stage,code:secret,forms:4,files:1,passed:5,returned:2,source:secret}}
  const report=safeRuntimeInspection({workshop:{stage,flow}})
  assert.deepEqual(report.genesis,{stage,code:'OK',forms:4,files:1,passed:5,returned:2})
  assert.doesNotMatch(JSON.stringify(report),/CANARY/)
 }
 assert.equal(summary(draft()).passed,5)
})

test('native creation workbench keeps its columns and typed records; other modules can select the existing place table',()=>{
 const d=draft('W03')
 const t=forms.find(t=>t.id==='T_STATIC_PLACES')
 d.extras.push({id:t.id,part:d.id})
 const k=t.id+'.name'
 revise(d,k,'辛德拉港');review(d,k,'pass')
 const v=archive(d,[],true)
 assert.equal(v.records.find(x=>x.tableId===t.id).values.name,'辛德拉港')
 const work=v.records.find(x=>x.tableId==='T_SYS_GENESIS_WORKBENCH').values
 assert.equal(work.proposal,'方案plan')
 assert.equal(work.core_anchors,'方案anchor')
 assert.equal(work.mode,'定稿审阅')
 assert.equal(work.module_id,'W03')
 assert.equal(work.finalized_ptr,v.uid)
})
test('branch switching after load invalidates a manuscript save even if the chat key is unchanged',async()=>{
 const {workshopSession}=await import('../engine/workshop-store.mjs')
 const db={contextKey:'c',revision:0,state:{tables:{},runtime:{scope:{branch_ref:'a'}}}}
 let writes=0
 const s=workshopSession({live:()=>true,read:async()=>db,commit:async()=>{writes++}})
 await s.load()
 db.state.runtime.scope.branch_ref='b'
 await assert.rejects(s.save({atlas:{genesis:{}}}),{code:'WORKSHOP_CONFLICT'})
 assert.equal(writes,0)
})

test('editing an enum on page two keeps batch approval scoped to that page and handles pending work',async t=>{
 const {Window}=await import('happy-dom')
 const {genesisPanel}=await import('../engine/atelier/genesis-panel.js')
 const win=new Window()
 t.after(()=>{win.close();delete globalThis.window;delete globalThis.confirm})
 globalThis.window=win;globalThis.confirm=()=>true
 const d=draft(),root=win.document.body,book={drafts:{P01:d},active:'P01',library:[]}
 const panel=genesisPanel({root,get:()=>({genesis:book}),options:{genesis:async()=>({forms,tags}),current:()=>true,changed(){}},toast(){}})
 await panel.open()
 const use=s=>root.querySelector(s)
 const press=op=>use('[data-g="'+op+'"]').click()
 const choose=(s,v)=>{const el=use(s);el.value=v;for(const type of ['input','change'])el.dispatchEvent(new win.Event(type,{bubbles:true}))}
 choose('[data-sel="part"]','P06')
 choose('[data-edit="v:diction"]','未审原话')
 const id=forms.find(x=>x.pack).id
 press('extra:'+id)
 choose('select[data-edit$=".shift"]','晚班')
 press('batch')
 assert.equal(cell(d,id+'.shift').status,'pass')
 assert.equal(cell(d,'diction').status,'draft')
 press('tab:check');press('archive')
 assert.equal(use('[data-sel="filter"]').value,'open')
 assert.equal(use('[data-edit="v:diction"]').value,'未审原话')
 assert.equal(book.library.length,0)
 panel.dispose()
})
test('disposed registry lookups never reopen or persist an obsolete draft',async()=>{
 const {genesisPanel}=await import('../engine/atelier/genesis-panel.js')
 const root={addEventListener(){}},a={}
 let reply
 const panel=genesisPanel({root,get:()=>a,options:{genesis:()=>new Promise(resolve=>reply=resolve),current:()=>true}})
 const pending=panel.open()
 const html=root.innerHTML
 panel.dispose();reply({forms,tags});await pending
 assert.equal(root.innerHTML,html);assert.equal(a.genesis,undefined)
})

test('G01 equal answers have stable occurrences and distinct origins, only selected fields can cite them',()=>{
 const d=draft()
 recordOpinion(d,secret,'discuss',2)
 recordOpinion(d,secret,'core')
 assert.equal(d.approved,false)
 assert.equal(opinion(d,1).source,'原记录')
 assert.equal(opinion(d,2).source,'讨论点选 C')
 assert.equal(opinion(d,3).source,'核心手写')
 assert.throws(()=>citeOpinions(d,'anchor',[1]))
 review(d,'anchor','draft')
 const saved=structuredClone(d)
 for(const ids of [[0],[4],[2,2],['1'],[null]])assert.throws(()=>citeOpinions(d,'anchor',ids))
 assert.throws(()=>citeOpinions(d,'name',[1]))
 assert.deepEqual(d,saved)
 citeOpinions(d,'anchor',[3,2])
 assert.deepEqual(basisFor(d,d.cells.anchor).map(x=>x.n),[2,3])
 assert.ok(!JSON.stringify(d.cells.anchor).includes(secret))
 d.notes[1]='已变化'
 assert.equal(basisFor(d,d.cells.anchor),null)
 assert.throws(()=>confirmCore(d),/原话依据/)
 citeOpinions(d,'anchor',[])
 confirmCore(d)
 assert.equal(d.approved,true)
})
test('G01 stale or invalid later fields never half-confirm earlier ones, omission clears active evidence',()=>{
 const d=registerSheet(newDraft('W01'),forms)
 recordOpinion(d,secret,'discuss')
 for(const k of ['plan','tags','unique','anchor','open'])revise(d,k,'本稿'+k)
 citeOpinions(d,'open',[1])
 revise(d,'open','变化后')
 const before=structuredClone(d)
 assert.throws(()=>confirmCore(d),/原话依据/)
 assert.deepEqual(d,before)
 review(d,'open','omit')
 assert.equal(d.cells.open.basis,undefined)
 revise(d,'anchor','待定')
 assert.throws(()=>confirmCore(d))
 assert.equal(d.cells.plan.status,'draft')
 revise(d,'anchor','已补齐')
 confirmCore(d)
 assert.equal(d.cells.open.status,'omit')
})
test('G01 module fields survive actual workshop save, version fork and branch isolation',()=>{
 const d=draft('G01')
 recordOpinion(d,secret,'core')
 confirmCore(d)
 revise(d,'G01_2','取舍');citeOpinions(d,'G01_2',[2]);review(d,'G01_2','pass')
 const library=[],edition=archive(d,library,true)
 assert.ok(!JSON.stringify([edition.values,edition.records]).includes(secret))
 const db={contextKey:'c',revision:0,state:{tables:{},runtime:{scope:{branch_ref:'main'}}}}
 const progress={atlas:setup(atlas()),game:{ok:true}}
 progress.atlas.genesis={active:'G01',drafts:{G01:d},library}
 const plan=planWorkshop(db,null,progress)
 for(const {tableId,recordId,values} of plan.patch.changes)(db.state.tables[tableId]??={})[recordId]={values}
 db.revision++
 const saved=resumeWorkshop(structuredClone(db)).progress.atlas.genesis.library[0].draft
 const next=registerSheet(structuredClone(saved),forms)
 review(next,'G01_2','draft');revise(next,'G01_2','另改一版')
 citeOpinions(next,'G01_2',[1]);review(next,'G01_2','pass')
 assert.equal(basisFor(saved,saved.cells.G01_2)[0].text,secret)
 assert.equal(basisFor(next,next.cells.G01_2.history.at(-1))[0].text,secret)
 assert.equal(basisFor(next,next.cells.G01_2)[0].n,1)
 next.notes[0]='改错'
 assert.throws(()=>archive(next,library,true),/原话依据/)
 assert.equal(library.length,1)
 db.state.runtime.scope.branch_ref='fork'
 assert.equal(resumeWorkshop(db).progress.atlas.genesis,undefined)
})
test('G01 diagnostic reports stale references without text, source numbers, or draft metadata',()=>{
 const d=draft('G01')
 revise(d,'G01_0',secret);citeOpinions(d,'G01_0',[1]);revise(d,'G01_0','改稿')
 const discussion={...discussionStats(d),source:secret,code:secret}
 for(const stage of ['available','empty','error','collecting','unavailable','timeout']){
  const report=safeRuntimeInspection({workshop:{stage,flow:{stage,genesis:{stage,discussion}}}})
  assert.deepEqual(report.genesisDiscussion,{stage,code:'GENESIS_BASIS_STALE',opinions:1,cited:0,stale:1})
  assert.ok(!JSON.stringify(report).includes(secret))
 }
})
