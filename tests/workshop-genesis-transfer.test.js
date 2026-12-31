import test from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import catalog from '../engine/catalog.json' with {type:'json'}
import {worldlineFormSchemas} from '../engine/worldline-schema.mjs'
import {genesisForms} from '../engine/genesis-forms.mjs'
import {newDraft,registerSheet,review,revise,confirmCore,archive,selectForm,setPartEnabled,formCount,partEnabled} from '../engine/atelier/genesis.mjs'
import {genesisPanel,sample} from '../engine/atelier/genesis-panel.js'
import {exportPersonEdition,previewPersonEdition,emptyPersonDraft} from '../engine/atelier/genesis-transfer.mjs'
const forms=(packs=[])=>genesisForms({schema:Object.fromEntries([...catalog.tables,...packs.flatMap(worldlineFormSchemas)].map(t=>[t.id,t]))},packs)
const registry=forms([sample]),plain=forms()
const canary='PRIVATE_DISCUSSION_CANARY'
function fixture(){
 const d=registerSheet(newDraft(),registry.forms)
 d.source=d.discussion=d.motif=d.pendingNote=canary
 d.notes.push(canary);d.refs.push(canary)
 d.mind={use:true,base:[{外放:70},{},{},{}],owner:['character','relation','relation','relation'],counterpart:'甲',pins:[['character','voice.terse']]}
 for(const k of ['plan','anchor','unique','tags'])revise(d,k,'成稿'+k)
 confirmCore(d)
 setPartEnabled(d,'P07',false)
 const form=registry.forms.find(f=>f.pack)
 for(const [id,n] of [[form.id,1],['T_CHAR_ANCHORS',2],['X_SOCIAL_ACCOUNTS',2],['X_PHONE_DIRECTORY',1],['voicePrompt',1]])selectForm(d,id,n)
 for(const [k,v] of Object.entries({name:'海风',diction:'紧凑',[form.id+'.shift']:'早班','X_SOCIAL_ACCOUNTS.2.name':'网名二','X_PHONE_DIRECTORY.phone_number':'虚构','voicePrompt':'a firm voice'})){
  revise(d,k,v);review(d,k,'pass')
 }
 d.cells.name.history.push({value:canary,note:canary})
 return archive(d,[],true)
}
test('edition is a data-only projection, retaining opt-ins and review status without private working notes',()=>{
 const text=exportPersonEdition(fixture())
 assert.equal(text.includes(canary),false)
 const {draft:d,phone,skipped,missing,records,name}=previewPersonEdition(text,registry)
 assert.equal(name,'海风');assert.ok(records>=4);assert.equal(phone,true)
 assert.deepEqual(missing,[]);assert.equal(skipped,0)
 assert.equal(formCount(d,'X_SOCIAL_ACCOUNTS'),2)
 assert.equal(formCount(d,'T_CHAR_ANCHORS'),2)
 assert.equal(formCount(d,'voicePrompt'),1)
 assert.equal(partEnabled(d,'P07'),false)
 assert.equal(d.cells['X_SOCIAL_ACCOUNTS.2.name'].value,'网名二')
 assert.equal(d.mind.base[0].外放,70)
 assert.equal(d.approved,false);assert.equal(emptyPersonDraft(d),false)
 assert.ok(Object.values(d.cells).every(x=>x.status==='review'&&x.history.length===0))
 const noPack=previewPersonEdition(text,plain)
 assert.deepEqual(noPack.missing,[registry.forms.find(f=>f.pack).id])
 assert.equal(noPack.skipped,1)
 assert.equal(noPack.draft.cells.name.value,'海风')
})
test('old pins and pole spellings survive an edition import once per owner',()=>{
 const payload=JSON.parse(exportPersonEdition(fixture()))
 payload.mind.pins=[['character','style.restrained'],['character','克制'],['relation','plot.childhood_sweethearts'],['relation','幼驯染']]
 payload.mind.base[3]={克制:65}
 const {draft,skipped}=previewPersonEdition(JSON.stringify(payload),registry)
 assert.equal(skipped,0)
 assert.deepEqual(draft.mind.pins,[['character','persona.restrained'],['relation','relation.childhood']])
 assert.deepEqual(draft.mind.base[3],{冲突自制:65})
 payload.mind.base[3].冲突自制=35
 assert.throws(()=>previewPersonEdition(JSON.stringify(payload),registry),/不同读数/)
})
test('never execute or accept unregistered input, invalid counts, namespaced keys or enum values',()=>{
 const payload=JSON.parse(exportPersonEdition(fixture()))
 const read=values=>previewPersonEdition(JSON.stringify({...payload,values:[...payload.values,...values]}),registry)
 for(const key of ['constructor','__proto__','name'])assert.throws(()=>read([[key,'x']]))
 assert.throws(()=>read([['X_SOCIAL_ACCOUNTS.visibility','自创']]))
 assert.throws(()=>read([['X_SOCIAL_ACCOUNTS.follower_count','-1']]))
 assert.throws(()=>previewPersonEdition(JSON.stringify({...payload,forms:[['X_SOCIAL_ACCOUNTS',9]]}),registry))
 const unknown=read([['unregistered','<script>']])
 assert.equal(unknown.skipped,1)
 assert.equal(unknown.draft.cells.unregistered,undefined)
})
test('file input stages an edition, rejects overwrites, and confirms missing registration explicitly',async t=>{
 const win=new Window(),root=win.document.body
 globalThis.window=win
 const book={drafts:{},active:'P01',library:[]}
 const panel=genesisPanel({root,get:()=>({genesis:book}),options:{current:()=>true,changed(){},genesis:async()=>plain},toast(){}})
 t.after(()=>{panel.dispose();win.close();delete globalThis.window})
 await panel.open()
 const use=s=>root.querySelector(s)
 const choose=async()=>{
  const input=use('[data-edition]')
  Object.defineProperty(input,'files',{value:[new win.File([exportPersonEdition(fixture())],'demo.json')]})
  input.dispatchEvent(new win.Event('change',{bubbles:true}))
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 await choose()
 assert.match(root.textContent,/可能有私人住址/)
 assert.match(root.textContent,/YAML/)
 assert.equal(emptyPersonDraft(book.drafts.P01),true)
 const adopt=()=>use('[data-g="importEdition"]').click()
 const old=book.drafts.P01
 old.motif='另有新稿';adopt()
 assert.equal(book.drafts.P01,old)
 old.motif='';adopt()
 assert.equal(book.drafts.P01.cells.name.value,'海风')
 assert.equal(book.drafts.P01.cells.name.status,'review')
 assert.equal(book.library.length,0)
 use('[data-g="tab:discuss"]').click()
 assert.equal(use('[data-edition]'),null)
})

test('G01 edition export keeps private citations in the author copy only',async()=>{
 const {recordOpinion,citeOpinions,basisFor}=await import('../engine/atelier/genesis.mjs')
 const d=registerSheet(newDraft(),plain.forms)
 recordOpinion(d,canary,'core',0)
 for(const key of ['plan','anchor','unique','tags'])revise(d,key,'公开'+key)
 citeOpinions(d,'anchor',[1]);confirmCore(d)
 for(const k of ['name','diction']){revise(d,k,'书店');review(d,k,'pass')}
 const item=archive(d,[],true),raw=exportPersonEdition(item)
 assert.equal(basisFor(item.draft,item.draft.cells.anchor)[0].text,canary)
 assert.doesNotMatch(raw,/PRIVATE_DISCUSSION|noteOrigins|basis|stamp/)
 assert.equal(previewPersonEdition(raw,plain).draft.notes.length,0)
})

async function fullEdition(t,calibrate=true){
 const {selectedRows,problem,summary}=await import('../engine/atelier/genesis.mjs')
 const {canRepairDossierField,createGenesisAI}=await import('../engine/genesis-ai.mjs')
 const {pairedPreset}=await import('../tables/paired-preset.js')
 const {defaultWorld}=await import('../config/core.js')
 const src=registerSheet(newDraft(),plain.forms)
 for(const k of ['plan','anchor','unique','tags','trial','open','alternatives','writing_risks'])revise(src,k,'已定核心')
 confirmCore(src)
 for(const row of selectedRows(src)){
  if(row.table!=='T_CHAR_DOSSIER'||!canRepairDossierField(row))continue
  const value=[...(row.options||[]),'旧稿','2000-01-02','1','true','day','unknown'].find(v=>!problem(row.key,v,row))
  assert(value,row.key)
  revise(src,row.key,value);review(src,row.key,'pass')
 }
 const edition=archive(src,[],true),text=exportPersonEdition(edition)
 const win=new Window(),root=win.document.body,book={drafts:{},active:'P01',library:[edition]}
 globalThis.window=win
 const events=[],errors=[],note='新设定，紧张时会重复一句话。'
 const preset=pairedPreset({task:'tableGenesis',configuration:{world:defaultWorld()}})
 const host={taskPreset:()=>preset,prepareGenesis:messages=>{
  events.push(messages);return {target:'本地',ready:false}
 }}
 const api=createGenesisAI({read:async()=>plain,current:()=>true,host})
 const panel=genesisPanel({root,get:()=>({genesis:book}),options:{current:()=>true,changed(){},genesisAI:api,genesis:async()=>plain},toast:m=>errors.push(m)})
 t.after(()=>{panel.dispose();win.close();delete globalThis.window})
 const tick=()=>new Promise(r=>setTimeout(r,0))
 const find=s=>root.querySelector(s)
 const get=s=>{const el=find(s);assert.ok(el,s+' / '+errors.slice(-1));return el}
 const click=k=>get('[data-g="'+k+'"]').click()
 const set=(k,v)=>{const n=get('[data-edit="'+k+'"]');n.value=v;n.dispatchEvent(new win.Event('input',{bubbles:true}))}
 await panel.open()
 const file=get('[data-edition]')
 Object.defineProperty(file,'files',{value:[new win.File([text],'edition.json')]})
 file.dispatchEvent(new win.Event('change',{bubbles:true}));await tick()
 click('importEdition')
 const d=book.drafts.P01
 if(calibrate){set('pendingNote',note);click('record')}
 click('confirm')
 // As in the reported case, all 91 populated fields have passed, but the
 // author-only fields still look empty to the general draft summary.
 for(const [k,c] of Object.entries(d.cells))if(c.status==='review')review(d,k,'pass')
 click('tab:file')
 assert.equal(summary(d).passed,91);assert(summary(d).empty>0)
 const choose=k=>get('[data-supplement="'+k+'"]').click()
 const paste=async cells=>{
  set('raw','<reply><body>1. 原答。</body><extra><cells>【人物原点档案】\n'+cells+'</cells><vars/></extra><archive/><proposals/><actions/></reply>')
  click('importRaw');await tick()
 }
 return {d,root,api,events,errors,click,set,note,tick,get,find,choose,paste,panel,unchanged:()=>assert.equal(exportPersonEdition(edition),text)}
}
test('G08A imported 91-column edition with calibration previews selected additions and changes only adopted cells',async t=>{
 const {d,root,events,click,find,get,choose,tick,paste,panel,note,unchanged}=await fullEdition(t)
 assert.match(root.textContent,/没有可由 AI 补写的空栏/)
 assert(!find('[data-g="prepare:profile"]'))
 assert(!find('[data-supplement="trial"],[data-supplement="true_name_lock"],[data-supplement="character_tag_ids"]'))
 const before=JSON.stringify(d)
 choose('diction');choose('name');click('prepare:supplement');await tick()
 assert.equal(events.length,1);assert(JSON.stringify(events[0]).includes(note))
 assert.equal(panel.report().commission.writable,2)
 assert.match(root.textContent,/73 · 措辞/)
 assert.equal(JSON.stringify(d),before)
 await paste('73：先重复问题再回答。')
 assert.equal(get('[data-candidate]').checked,true)
 assert.equal(JSON.stringify(d),before);click('cancelRequest');assert.equal(JSON.stringify(d),before)
 choose('diction');choose('name');click('prepare:supplement');await tick()
 await paste('3：不采用的改名\n73：先重复问题再回答。')
 assert.equal(root.querySelectorAll('[data-candidate]').length,2)
 for(const el of root.querySelectorAll('[data-candidate]'))if(el.closest('.gs-card').textContent.includes('不采用的改名'))el.checked=false
 click('adoptAI')
 const old=JSON.parse(before)
 assert.deepEqual(d.cells.name,old.cells.name)
 assert.equal(d.cells.diction.value,'先重复问题再回答。');assert.equal(d.cells.diction.status,'review')
 assert.equal(d.cells.diction.history.at(-1).status,'pass')
 assert.equal(d.cells.diction.history.at(-1).value,old.cells.diction.value)
 for(const k of Object.keys(old.cells))if(k!=='diction')assert.deepEqual(d.cells[k],old.cells[k])
 assert.equal(d.round,old.round+1);assert.deepEqual(d.notes,[note]);unchanged()
})
test('G08A imported full edition without calibration offers the core page, with no request or automatic unlock',async t=>{
 const {d,click,root,events,find,get,set,unchanged}=await fullEdition(t,false)
 assert(!find('[data-g="prepare:profile"]'))
 assert.match(root.textContent,/没有可由 AI 补写的空栏/)
 get('[data-supplement-core]').click()
 set('pendingNote','补设定');click('record');click('confirm')
 get('[data-supplement="diction"]')
 assert.equal(d.cells.diction.status,'pass');assert.equal(events.length,0);unchanged()
})
test('G08A existing and blank targets stay separate, omitted and hand-only rows cannot be granted',async t=>{
 const {d,click,find,choose,tick,events,root,paste,get,panel,unchanged}=await fullEdition(t)
 review(d,'name','draft');revise(d,'name','')
 review(d,'emotion_pattern','omit')
 click('tab:file')
 assert(!find('[data-supplement="name"],[data-supplement="emotion_pattern"]'))
 click('prepare:profile');await tick()
 assert.equal(panel.report().commission.writable,1)
 click('cancelRequest')
 const before=JSON.stringify(d)
 const fake=window.document.createElement('input')
 fake.type='checkbox';fake.checked=true;fake.dataset.supplement='emotion_pattern';root.append(fake)
 click('prepare:supplement');await tick();assert.equal(events.length,1);fake.remove()
 choose('diction');click('prepare:supplement');await tick()
 await paste('3：越栏改名');assert(!find('[data-g="adoptAI"]'))
 assert.equal(JSON.stringify(d),before)
 await paste('73：改句尾')
 get('[data-candidate]')
 d.motif='另有修改';click('adoptAI')
 assert.equal(d.cells.diction.status,'pass');assert.equal(d.cells.diction.value,'旧稿')
 assert.equal(events.length,2);unchanged()
})
test('G08A edits after drawing are rechecked, search preserves selection, reviewing an imported field needs no prior approval',async t=>{
 const {d,root,click,events,get,find,tick,paste,unchanged}=await fullEdition(t)
 review(d,'diction','draft')
 revise(d,'diction','')
 click('tab:file')
 const el=get('[data-g="prepare:profile"]')
 revise(d,'diction','补录的待审值','review')
 el.click();await tick()
 assert(!find('[data-g="prepare:profile"]'));assert.equal(events.length,0)
 const search=get('[data-supplement-search]')
 const query=v=>{search.value=v;search.dispatchEvent(new window.Event('input',{bubbles:true}))}
 query('措辞')
 const target=get('[data-supplement="diction"]')
 target.click();query('没有对应栏')
 assert(get('[data-supplement="diction"]').checked)
 click('prepare:supplement');await tick()
 assert.equal(events.length,1)
 await paste('73：新设定')
 click('adoptAI')
 assert.equal(d.cells.diction.status,'review')
 assert.equal(d.cells.diction.history.at(-1).value,'补录的待审值')
 assert.equal(d.cells.diction.history.at(-1).status,'review')
 assert.equal(root.querySelector('[data-g="dispatch"]'),null);unchanged()
})

test('a fifth registered axis survives authoring exchange without accepting undeclared coordinates',()=>{
 const item=fixture()
 item.draft.mind.base.push({东:60})
 item.draft.mind.owner.push('character')
 const text=exportPersonEdition(item)
 const extension={...registry,axes:[...registry.axes,{id:'axis.town',label:'城镇',poles:['东','西','南','北']}]}
 const result=previewPersonEdition(text,extension)
 assert.deepEqual(result.draft.mind.base[4],{东:60})
 assert.throws(()=>previewPersonEdition(text,registry))
})
