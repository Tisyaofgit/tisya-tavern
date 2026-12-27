import test from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import catalog from '../engine/catalog.json' with {type:'json'}
import {worldlineFormSchemas} from '../engine/worldline-schema.mjs'
import {genesisForms,readGenesisSheet} from '../engine/genesis-forms.mjs'
import {genesisMessages,genesisReply} from '../engine/genesis-ai.mjs'
import {genesisPanel} from '../engine/atelier/genesis-panel.js'
import {newDraft,registerSheet,selectForm,formCount,selectedRows,confirmCore,revise,review,archive,previewTemplate,applyTemplate,compositionStats} from '../engine/atelier/genesis.mjs'
import {exportPersonEdition,previewPersonEdition} from '../engine/atelier/genesis-transfer.mjs'
import {pairedPreset} from '../tables/paired-preset.js'
import {defaultWorld} from '../config/core.js'
import {safeRuntimeInspection} from '../inspection-report.js'
const form=(id,label,fields=[{id:'call',label:'口令',type:'text',required:true},{id:'delay',label:'延迟',type:'integer'}])=>({id,label,fields})
const pack={format:'tisya.worldline-pack/1',id:'tour',name:'排练',version:'1.0.0',forms:[
 form('up','台上'),form('down','台下'),form('similar','台上'),
 form('clash','冲突',[{id:'line',label:'第一栏',type:'text'},{id:'2.line',label:'第二栏',type:'text'}]),
 form('colon','备注',[{id:'act:one',label:'第一幕',type:'text'}]),
 ...['甲','乙'].map((name,i)=>form('enum'+i,'剧目'+name,[{id:'kind',label:'班次',type:'enum',options:['早',name]}]))
]}
const registry=genesisForms({schema:Object.fromEntries([...catalog.tables,...worldlineFormSchemas([pack])].map(t=>[t.id,t]))},[pack])
const {forms}=registry,ids=Object.fromEntries(forms.filter(f=>f.pack).map(f=>[f.local,f.id]))
function manuscript(id='G02'){
 const d=registerSheet(newDraft(id),forms)
 for(const k of ['plan','tags','unique','anchor'])revise(d,k,'稿件'+k)
 confirmCore(d)
 if(id==='P01')pass(d,'name','演出者')
 return d
}
function pass(d,k,v){revise(d,k,v);review(d,k,'pass')}
const parse=(d,s)=>readGenesisSheet(s,forms,selectedRows(d)).result
const privateText='PRIVATE_TEMPLATE_TEXT'
test('G02 active forms resolve repeated labels using table, group and original row',()=>{
 const d=manuscript()
 selectForm(d,ids.up,2);selectForm(d,ids.down,1)
 const values=parse(d,'【台上／1】\n3 口令：向前\n【台下】\n3 口令：抬手\n【台上／2】\n3 口令：回头\n4 延迟：0')
 assert.deepEqual({...values},{[ids.up+'.call']:'向前',[ids.down+'.call']:'抬手',[ids.up+'.2.call']:'回头',[ids.up+'.2.delay']:'0'})
 assert.throws(()=>parse(d,'【台上／3】\n3 口令：空'))
 assert.throws(()=>parse(d,'【台上／2】\n1：越权'))
 for(const [k,v] of Object.entries(values))pass(d,k,v)
 const edition=archive(d,[],true)
 assert.deepEqual(edition.records.find(f=>f.tableId===ids.up&&f.group===2).values,{call:'回头',delay:0})
})
test('G02 conflicts fail atomically for homonyms, overlapping group keys and incompatible enums',()=>{
 const d=manuscript()
 selectForm(d,ids.up,1);selectForm(d,ids.clash,1);selectForm(d,ids.enum0,1)
 const saved=structuredClone(d)
 for(const [id,n] of [[ids.similar,1],[ids.clash,2],[ids.enum1,1]]){
  assert.throws(()=>selectForm(d,id,n),{code:'GENESIS_COMPOSITION'})
  assert.deepEqual(d,saved)
 }
 assert.throws(()=>selectForm(d,ids.up,25))
 assert.deepEqual(d,saved)
})
test('G02 each active group enforces required fields and can resume a paused review without leaking it',()=>{
 const d=manuscript(),id=ids.up
 selectForm(d,id,2);pass(d,id+'.call','第一句')
 assert.throws(()=>archive(d,[],true),/口令/)
 assert.throws(()=>review(d,id+'.2.call','omit'))
 pass(d,id+'.2.call',privateText)
 selectForm(d,id,1)
 assert.doesNotMatch(JSON.stringify(archive(d,[],true)),/PRIVATE_TEMPLATE/)
 selectForm(d,id,2)
 assert.equal(d.cells[id+'.2.call'].value,privateText)
 assert.equal(d.cells[id+'.2.call'].status,'pass')
})
test('G02 preview merges by maximum, keeps placement and copies no source text, phone or other content',()=>{
 const d=manuscript('P01'),base=manuscript('P01')
 selectForm(d,ids.up,1,'P02');selectForm(d,ids.down,3,'P03')
 pass(d,ids.up+'.call','已有内容')
 selectForm(base,ids.up,2);selectForm(base,ids.down,1);selectForm(base,'X_PHONE_DIRECTORY',1)
 for(const k of [ids.up+'.call',ids.up+'.2.call',ids.down+'.call','X_PHONE_DIRECTORY.phone_number'])pass(base,k,privateText)
 const source=archive(base,[],true),saved=structuredClone(d),p=previewTemplate(d,source,'P06')
 assert.deepEqual(d,saved)
 assert.deepEqual(p.changes.map(x=>[x.current,x.total,x.part]),[[1,2,'P02'],[3,3,'P03']])
 applyTemplate(d,source,'P06',p)
 assert.deepEqual(d.cells,saved.cells)
 assert.doesNotMatch(JSON.stringify([p,d]),/PRIVATE_TEMPLATE|X_PHONE_DIRECTORY/)
 assert.throws(()=>applyTemplate(d,source,'P06',p),/STALE/)
 const repeated=previewTemplate(d,source,'P06')
 applyTemplate(d,source,'P06',repeated)
 assert.equal(d.extras.length,2);assert.equal(formCount(d,ids.down),3)
})
test('G02 missing table or final conflict leaves all target selections and paused cells intact',()=>{
 const d=manuscript(),base=manuscript()
 selectForm(d,ids.down,1);pass(d,ids.down+'.call',privateText);selectForm(d,ids.down,0)
 selectForm(d,ids.up,1)
 selectForm(base,ids.down,1);selectForm(base,ids.similar,1)
 const saved=structuredClone(d)
 assert.throws(()=>previewTemplate(d,{draft:base},'G02'),/同名表/)
 assert.deepEqual(d,saved)
 selectForm(base,ids.similar,0)
 const p=previewTemplate(d,{draft:base},'G02')
 assert.equal(p.restored,1)
 registerSheet(d,forms.filter(f=>f.id!==ids.down))
 assert.throws(()=>applyTemplate(d,{draft:base},'G02',p),/未启用/)
 assert.deepEqual(d,saved)
 registerSheet(d,forms);applyTemplate(d,{draft:base},'G02',p)
 assert.equal(d.cells[ids.down+'.call'].value,privateText)
})
test('G02 actual profile and repair preserve original numbering and reject a different owner or disabled group',()=>{
 const d=manuscript('P01'),id=ids.up
 selectForm(d,id,3)
 const preset=pairedPreset({task:'tableGenesis',configuration:{world:defaultWorld()}})
 const send=(stage,keys)=>genesisMessages({d,stage,keys,registry,preset}).map(x=>x.content).join('\n')
 const answer=(k,stage='profile',keys=[],owner='cells')=>{
  const group='【台上／'+k+'】\n3 口令：向前'
  const raw='<reply><body>1 试排</body><extra><cells>'+(owner==='cells'?group:'')+'</cells><vars/></extra><archive>'+(owner==='archive'?group:'')+'</archive><proposals/><actions/></reply>'
  return genesisReply({d,stage,keys,registry,raw}).values
 }
 const f=forms.find(f=>f.id===id),wrong=f.owner==='archive'?'cells':'archive'
 assert.match(send('profile'),/台上／3/)
 assert.equal(answer(2,'profile',[],f.owner)[id+'.2.call'],'向前')
 assert.throws(()=>answer(2,'profile',[],wrong))
 const k=id+'.2.call'
 revise(d,k,'换一版');d.cells[k].note='改一下';review(d,k,'return')
 const text=send('repair',[k])
 assert.ok(text.includes('台上／2')&&!text.includes('台上／3'))
 assert.throws(()=>answer(1,'repair',[k],f.owner))
 assert.equal(answer(2,'repair',[k],f.owner)[k],'向前')
 selectForm(d,id,1)
 assert.doesNotMatch(send('profile'),/台上／2|换一版/)
 assert.throws(()=>answer(2,'profile',[],f.owner))
})
test('G02 existing person edition format round trips repeated pack entries',()=>{
 const d=manuscript('P01')
 selectForm(d,ids.up,2,'P03')
 pass(d,ids.up+'.call','第一句');pass(d,ids.up+'.2.call','第二句')
 const exported=exportPersonEdition(archive(d,[],true))
 const {draft:read}=previewPersonEdition(exported,registry)
 assert.equal(formCount(read,ids.up),2)
 assert.equal(read.cells[ids.up+'.2.call'].value,'第二句')
 assert.equal(read.extras[0].part,'P03')
})
test('G02 diagnostics expose counts and fixed codes without content',()=>{
 const d=manuscript()
 selectForm(d,ids.up,2);registerSheet(d,forms.filter(f=>f.id!==ids.up))
 const composition=compositionStats(d)
 for(const stage of ['empty','available','error','unavailable','timeout','collecting']){
  const flow={stage,genesis:{stage,composition:{...composition,code:privateText,value:privateText}}}
  const report=safeRuntimeInspection({workshop:{stage,flow}})
  assert.deepEqual(report.genesisComposition,{stage,code:'GENESIS_FORM_MISSING',forms:1,groups:2,missing:1})
  assert.ok(!JSON.stringify(report).includes(privateText))
 }
})
test('G02 real panel previews, cancels, borrows, resizes and edits a field with a colon',async t=>{
 const win=new Window(),root=win.document.body,source=manuscript(),target=manuscript('W03')
 selectForm(source,ids.colon,2)
 pass(source,ids.colon+'.act:one',privateText)
 const library=[]
 archive(source,library,true)
 const book={active:'W03',drafts:{W03:target},library}
 const errors=[],prompts=[]
 let allow=false
 globalThis.window=win
 globalThis.confirm=m=>{prompts.push(m);return allow}
 const panel=genesisPanel({root,get:()=>({genesis:book}),options:{genesis:async()=>registry,current:()=>true,changed(){}},toast:m=>errors.push(m)})
 t.after(()=>{panel.dispose();win.close();delete globalThis.window;delete globalThis.confirm})
 await panel.open()
 const click=k=>root.querySelector('[data-g="'+k+'"]').click()
 const fill=(attr,k,v)=>{
  const n=root.querySelector('['+attr+'="'+k+'"]')
  n.value=v
  for(const type of ['input','change'])n.dispatchEvent(new win.Event(type,{bubbles:true}))
 }
 click('borrow')
 assert.equal(target.extras.length,0)
 assert.ok(prompts[0].includes('0 → 2 组')&&!prompts[0].includes(privateText))
 allow=true;click('borrow')
 const key=ids.colon+'.2.act:one'
 assert.equal(formCount(target,ids.colon),2)
 assert.equal(target.cells[key],undefined)
 fill('data-edit','v:'+key,'演出前');click('pass:'+key)
 assert.equal(target.cells[key].status,'pass')
 fill('data-repeat',ids.colon,'1')
 assert.equal(target.cells[key],undefined)
 click('borrow')
 assert.match(prompts.at(-1),/恢复本稿暂停的 1 栏/)
 assert.equal(target.cells[key].value,'演出前')
 assert.equal(target.cells[key].status,'pass')
 assert.deepEqual(errors,[])
 assert.equal(panel.report().composition.groups,2)
})
test('G02 prevents a literal title from borrowing a numbered heading',()=>{
 const d=manuscript(),row=forms.find(f=>f.id===ids.down)
 registerSheet(d,forms.map(f=>f===row?{...f,title:'台上／2'}:f))
 assert.throws(()=>selectForm(d,ids.down,1),{code:'GENESIS_COMPOSITION'})
 assert.deepEqual(d.extras,[])
})
