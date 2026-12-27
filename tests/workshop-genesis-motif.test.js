import test from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import catalog from '../engine/catalog.json' with {type:'json'}
import {worldlineFormSchemas} from '../engine/worldline-schema.mjs'
import {genesisForms} from '../engine/genesis-forms.mjs'
import {genesisMessages} from '../engine/genesis-ai.mjs'
import {genesisPanel} from '../engine/atelier/genesis-panel.js'
import {newDraft,registerSheet,selectForm,selectedRows,confirmCore,revise,review,archive,assignMotif,motifReview,cell,setPartEnabled} from '../engine/atelier/genesis.mjs'
import {exportPersonEdition} from '../engine/atelier/genesis-transfer.mjs'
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
function manuscript(id='G03'){
 const d=registerSheet(newDraft(id),forms)
 for(const k of ['plan','tags','unique','anchor'])revise(d,k,'稿件'+k)
 confirmCore(d)
 if(id==='P01')pass(d,'name','演出者')
 return d
}
function pass(d,k,v){revise(d,k,v);review(d,k,'pass')}
const keys=[ids.up+'.call',ids.up+'.2.call',ids.down+'.call']
const draft=()=>{
 const d=manuscript()
 selectForm(d,ids.up,2);selectForm(d,ids.down,1)
 return d
}
const mark='PRIVATE_MOTIF'
const stats=d=>motifReview(d).stats
test('G03 share one hint across registered groups, keeping each existing instruction, status, note and tags',()=>{
 const d=draft(),[a,b,c]=keys
 revise(d,b,'停在台阶上')
 Object.assign(cell(d,a),{motif:'灯牌\n换手时',tags:[{id:'tag'}]})
 cell(d,b).note='给下一版'
 assert.equal(assignMotif(d,keys,' 灯牌 '),2)
 assert.equal(d.cells[a].motif,'灯牌\n换手时')
 assert.deepEqual(d.cells[a].tags,[{id:'tag'}])
 assert.equal(d.cells[b].note,'给下一版')
 assert.equal(d.cells[b].status,'draft')
 assert.equal(d.cells[c].status,'empty')
 const before=structuredClone(d)
 assert.equal(assignMotif(d,keys,'灯牌'),0)
 assert.deepEqual(stats(d),{themes:1,fields:3,unfilled:2,echoes:0})
 assert.equal(motifReview(d).groups[0].items[0].use,'换手时')
 assert.deepEqual(d,before)
})
test('G03 mixed requests never leave partial assignments or create cells on failure',()=>{
 const d=draft(),[a,b,c]=keys
 cell(d,c).motif='另一个'
 for(const [list,v] of [[[a,c],mark],[[a,b,b],mark],[[a,'gone'],mark],[[a,ids.up+'.delay'],mark],[[a,'plan'],mark],[[a],' '],[[a],'两\n行'],[[a],'字'.repeat(601)],[[],mark]]){
  const before=structuredClone(d)
  assert.throws(()=>assignMotif(d,list,v));assert.deepEqual(d,before)
 }
 pass(d,b,'独自上台')
 assert.throws(()=>assignMotif(d,[a,b],mark),/锁定/)
 assert.equal(d.cells[a],undefined)
 review(d,'G03_1','omit')
 assert.throws(()=>assignMotif(d,[a,'G03_1'],mark),/锁定/)
})
test('G03 identical sentences flag all participants only within the same motif and stay approvable',()=>{
 const d=draft()
 assignMotif(d,keys,'灯牌')
 for(const [i,k] of keys.entries())revise(d,k,i?'不 关灯。':' 不   关灯。 ')
 assert.equal(stats(d).echoes,3)
 cell(d,keys[1]).motif='门'
 assert.equal(stats(d).echoes,2)
 revise(d,keys[1],'不关灯。')
 const old=structuredClone(d)
 assert.equal(motifReview(d).groups.length,2);assert.deepEqual(d,old)
 for(const k of keys)review(d,k,'pass')
 assert.equal(archive(d,[],true).values[keys[2]],'不 关灯。')
 review(d,keys[2],'draft')
 d.cells[keys[2]].motif='另一件事'
 assert.equal(d.cells[keys[2]].history.at(-1).motif,'灯牌')
 assert.equal(stats(d).echoes,0)
})
test('G03 an omitted, paused or disabled field is absent, then returns by its original key',()=>{
 const d=draft()
 assignMotif(d,keys,mark)
 selectForm(d,ids.up,1)
 assert.equal(stats(d).fields,2)
 assert.throws(()=>assignMotif(d,[keys[1]],mark))
 selectForm(d,ids.up,2)
 assert.equal(stats(d).fields,3)
 const p=manuscript('P01')
 assignMotif(p,['P03_0','P03_1'],mark)
 review(p,'P03_1','omit')
 assert.equal(stats(p).fields,1)
 setPartEnabled(p,'P03',false)
 assert.equal(stats(p).fields,0)
 setPartEnabled(p,'P03',true)
 assert.equal(stats(p).fields,1)
})
test('G03 profile and repair use the existing per-row hints, never phone or hidden hints in the comparison',()=>{
 const d=manuscript('P01')
 selectForm(d,ids.up,2)
 selectForm(d,'X_PHONE_DIRECTORY',1)
 const phone=selectedRows(d).find(x=>x.phone).key
 assert.throws(()=>assignMotif(d,[phone],'手机'))
 cell(d,phone).motif='PRIVATE_PHONE'
 assignMotif(d,keys.slice(0,2),mark)
 const preset=pairedPreset({task:'tableGenesis',configuration:{world:defaultWorld()}})
 const send=(stage,keys=[])=>genesisMessages({d,stage,keys,registry,preset}).map(x=>x.content).join('\n')
 assert.equal(send('profile').split(mark).length-1,2)
 assert.equal(stats(d).fields,2)
 assert.ok(!JSON.stringify(motifReview(d)).includes('PRIVATE_PHONE'))
 const k=keys[1]
 revise(d,k,'留在走廊');d.cells[k].note='换动作';review(d,k,'return')
 assert.equal(send('repair',[k]).split(mark).length-1,1)
 selectForm(d,ids.up,1)
 assert.equal(send('profile').split(mark).length-1,1)
})
test('G03 a personal edition retains hints for its author only',()=>{
 const d=manuscript('P01')
 assignMotif(d,['diction'],mark)
 pass(d,'diction','先用一个短问句把话递给旁边的人。')
 const item=archive(d,[],true)
 assert.equal(item.draft.cells.diction.motif,mark)
 for(const x of [exportPersonEdition(item),JSON.stringify(item.records),JSON.stringify(item.values)])assert.ok(!x.includes(mark))
})
test('G03 report contains only numbers and a fixed warning across diagnostic stages',()=>{
 const d=draft()
 assignMotif(d,keys,mark)
 for(const k of keys)revise(d,k,'PRIVATE_LINE')
 const before=structuredClone(d)
 for(const stage of ['collecting','error','timeout','empty','available','unavailable']){
  const flow={stage,genesis:{stage,motifs:{...stats(d),value:mark,code:mark}}}
  const report=safeRuntimeInspection({workshop:{stage,flow}})
  assert.deepEqual(report.genesisMotifs,{stage,code:'GENESIS_MOTIF_ECHO',themes:1,fields:3,unfilled:0,echoes:3})
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/)
 }
 assert.deepEqual(d,before)
})
test('G03 panel shares across pages, edits by key, reviews without HTML injection and jumps to the original group',async t=>{
 const win=new Window(),root=win.document.body,d=draft()
 selectForm(d,ids.colon,4)
 const id=ids.colon+'.4.act:one',k=keys[0],name='<i>信封</i>'
 const context={genesis:{active:'G03',drafts:{G03:d},library:[]}}
 let live=true
 const notes=[]
 globalThis.window=win
 const panel=genesisPanel({root,get:()=>context,options:{genesis:async()=>registry,current:()=>live,changed(){}},toast:m=>notes.push(m)})
 t.after(()=>{panel.dispose();win.close();delete globalThis.window})
 await panel.open()
 const q=s=>root.querySelector(s),click=k=>q('[data-g="'+k+'"]').click()
 const fill=(k,v)=>{const n=q('[data-edit="'+k+'"]');n.value=v;n.dispatchEvent(new win.Event('input',{bubbles:true}))}
 const check=k=>q('[data-mark="'+k+'"]').click()
 click('tab:check');check(k);click('nextPage');check(id)
 fill('motifName',name);live=false;click('shareMotif')
 assert.equal(d.cells[k],undefined)
 live=true;click('shareMotif')
 assert.equal(d.cells[k].motif,name)
 assert.equal(d.cells[id].motif,name)
 click('motifs');assert.equal(q('i'),null)
 click('locateMotif:'+id);fill('motif:'+id,name+'\n只递给一个人');fill('v:'+id,'留给我')
 click('motifs');assert.match(root.textContent,/只递给一个人/)
 click('locateMotif:'+k);fill('v:'+k,'留给我')
 assert.equal(panel.report().motifs.echoes,2)
 click('motifs');assert.match(root.textContent,/与本组其他栏文字相同/)
 assert.equal(q('[data-edit="v:'+id+'"]'),null)
})
test('G03 full 24 groups keep independent hints, stably ordered with distant repeats',()=>{
 const d=manuscript()
 selectForm(d,ids.up,24)
 const rows=selectedRows(d).filter(r=>r.table===ids.up&&r.column==='call')
 assert.equal(rows.length,24)
 const keys=rows.map(x=>x.key)
 assignMotif(d,[...keys].reverse(),'门铃')
 for(let i=0;i<keys.length;i++)revise(d,keys[i],i===23?'第 1 响':'第 '+(i+1)+' 响')
 const list=motifReview(d).groups[0].items
 assert.deepEqual(list.map(r=>r.key),keys)
 assert.deepEqual(list.filter(r=>r.echo).map(r=>r.key),[keys[0],keys[23]])
 selectForm(d,ids.up,12)
 assert.equal(stats(d).echoes,0)
 selectForm(d,ids.up,24)
 assert.equal(stats(d).echoes,2)
})
