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
