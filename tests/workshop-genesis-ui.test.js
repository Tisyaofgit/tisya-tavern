import test from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import catalog from '../engine/catalog.json' with {type:'json'}
import {genesisForms} from '../engine/genesis-forms.mjs'
import {project} from '../engine/genesis-ai.mjs'
import {genesisPanel} from '../engine/atelier/genesis-panel.js'
import {newDraft,registerSheet,revise,confirmCore} from '../engine/atelier/genesis.mjs'
const registry=genesisForms({schema:Object.fromEntries(catalog.tables.map(t=>[t.id,t]))})
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
const secret='PRIVATE_SOURCE_FOR_TEST'
const core={plan:'设计',tags:'克制',unique:'特有的决定',anchor:'日常'}
async function fixture(t,api={},approved=false,atlasSources){
 const win=new Window(),root=win.document.body
 globalThis.window=win;globalThis.confirm=()=>true
 const d=registerSheet(newDraft(),registry.forms)
 if(approved){for(const [k,v] of Object.entries(core))revise(d,k,v);confirmCore(d)}
 const book={active:'P01',drafts:{P01:d},library:[]}
 const errors=[],calls=[]
 const options={atlasSources,genesis:async()=>registry,changed(){},current:()=>true,
  genesisAI:{project,
   prepare:async(d,stage,keys,batch)=>({messages:[{role:'user',content:'<b>'+d.source+'</b>'}],target:'示例',ready:true,stage,keys,batch}),
   send:async p=>{calls.push(p);return '示例回答'},
   reply:async(d,stage,keys,raw)=>({
    choices:[{type:'选项',text:'向前一步',source:'承认一个小失误'}],
    body:stage==='discuss'?'试场':'',
    values:stage==='core'?core:stage==='profile'?{name:'示例',diction:'短句'}:stage==='repair'?{name:'新名',diction:'长句'}:{}}),
   ...api}}
 const panel=genesisPanel({root,get:()=>({genesis:book}),options,toast:m=>errors.push(m),leave(){}})
 t.after(()=>{panel.dispose();win.close();delete globalThis.window;delete globalThis.confirm})
 const get=s=>{const node=root.querySelector(s);assert.ok(node,'未找到 '+s+' / '+errors.join(' '));return node}
 const click=k=>get('[data-g="'+k+'"]').click()
 const set=(s,v)=>{const el=get(s);el.value=v;for(const type of ['input','change'])el.dispatchEvent(new win.Event(type,{bubbles:true}))}
 await panel.open()
 return {set,get,click,d,panel,book,root,calls,errors}
}

test('four stages preview before send, import, vote, per-role scope and review multiple fields',async t=>{
 const {set,get,click,d,book,calls,errors,panel,root}=await fixture(t)
 set('[data-edit="source"]',secret)
 click('prepare:discuss');await tick()
 assert.equal(calls.length,0)
 assert.equal(get('pre').textContent,'<b>'+secret+'</b>')
 assert.equal(root.querySelector('pre b'),null)
 set('[data-edit="raw"]','导入')
 click('importRaw');await tick()
 click('adoptAI');click('vote:0')
 assert.equal(d.discussion,'试场');assert.deepEqual(d.notes,['向前一步'])
 click('tab:core');set('[data-edit="pendingNote"]','自写的一句');click('record')
 click('prepare:core');await tick();click('dispatch');await tick()
 assert.equal(calls.length,1);assert.equal(d.cells.plan,undefined)
 click('adoptAI');click('confirm')
 assert.equal(d.approved,true);assert.equal(d.cells.core_personality_tags.value,core.tags)
 assert.equal(d.cells.irreplaceable_choice.status,'pass')
 assert.equal(get('[data-scope]').open,true)
 get('[data-part="P07"]').click()
 get('[data-form="X_PHONE_DIRECTORY"]').click()
 set('[data-count="X_SOCIAL_ACCOUNTS"]','2')
 assert.ok(d.excludedParts.includes('P07'))
 assert.equal(d.extras.find(x=>x.id==='X_SOCIAL_ACCOUNTS').count,2)
 click('prepare:profile');await tick();click('dispatch');await tick();click('adoptAI')
 get('[data-mark="name"]').click();get('[data-mark="diction"]').click()
 set('[data-edit="batchNote"]','改成另一种说法')
 click('returnMarked')
 assert.equal(d.cells.name.status,'return')
 click('prepare:repair');await tick();click('dispatch');await tick();click('adoptAI')
 assert.deepEqual(calls[2].keys,['name','diction'])
 get('[data-mark="name"]').click();get('[data-mark="diction"]').click()
 click('approveMarked')
 assert.equal(d.cells.name.value,'新名');assert.equal(d.cells.diction.status,'pass')
 assert.equal(d.cells.name.history[0].note,'改成另一种说法')
 assert.equal(JSON.stringify([book,panel.report()]).includes(secret),false)
 set('[data-sel="draft"]','P01.1')
 assert.equal(book.drafts['P01.1'].extras.length,0)
 assert.deepEqual(errors,[])
})
test('coordinate preview uses real axes and registry, leaving without adoption discards trial',async t=>{
 const {set,click,get,d,errors}=await fixture(t)
 click('tune');set('[data-meter="1"]','75');set('[data-meter="2"]','65')
 set('[data-for-whom]','旧友');click('showPins')
 const i=registry.tags.findIndex(x=>x.id==='voice.honorific')
 click('pin:'+i)
 assert.ok(get('[data-trace]').textContent.includes(registry.tags[i].label))
 click('applyMind')
 assert.deepEqual(d.mind.base[0],{外放:75,迂回:65})
 assert.deepEqual(d.mind.pins,[['character','voice.honorific']])
 click('tune');click('clearAxis');click('cancelMind')
 assert.equal(d.mind.base[0].外放,75);assert.deepEqual(errors,[])
})
test('stale previews never send and late answers cannot cross a draft switch',async t=>{
 let finish
 const {set,click,get,d,calls,book,root}=await fixture(t,{send:()=>new Promise(r=>finish=r)})
 click('prepare:discuss');await tick();d.notes.push('刚刚修改')
 click('dispatch');await tick()
 assert.equal(calls.length,0);assert.equal(finish,undefined)
 click('cancelRequest');click('prepare:discuss');await tick()
 click('dispatch');set('[data-sel="draft"]','P01.1')
 const initial=root.innerHTML
 finish('旧回复');await tick()
 assert.equal(root.innerHTML,initial)
 assert.equal(book.drafts['P01.1'].discussion,'')
 assert.equal(get('[data-edit="source"]').value,'')
})
test('mixed empty and complete fields never partially pass',async t=>{
 const {click,get,d,errors}=await fixture(t,{},true)
 revise(d,'P01_0','有内容')
 click('tab:check');get('[data-mark="P01_0"]').click();get('[data-mark="P01_1"]').click()
 click('approveMarked')
 assert.equal(d.cells.P01_0.status,'draft');assert.equal(errors.length,1)
})

test('manual replies use the live registered archive and workbench rows end to end with no connection',async t=>{
 const {createGenesisAI}=await import('../engine/genesis-ai.mjs')
 const {pairedPreset}=await import('../tables/paired-preset.js')
 const {defaultWorld}=await import('../config/core.js')
 const preset=pairedPreset({task:'tableGenesis',configuration:{world:defaultWorld()}})
 const host={taskPreset:()=>preset,prepareGenesis:()=>({target:'仅导入',ready:false})}
 const api=createGenesisAI({read:async()=>registry,current:()=>true,host})
 const {set,get,click,root,d,book,errors}=await fixture(t,api)
 const raw=async(stage,cells='',choices='')=>{
  click('prepare:'+stage);await tick()
  assert.equal(root.querySelector('[data-g="dispatch"]'),null)
  assert.ok(root.textContent.includes('[GENESIS.DESIGN]'))
  const text='<reply><body>1. 试写。</body><extra><cells>'+cells+'</cells><vars/></extra><archive/><proposals/><actions>'+choices+'</actions></reply>'
  set('[data-edit="raw"]',text)
  click('importRaw');await tick();click('adoptAI')
 }
 const choices='取舍|留下|换来一处落脚地\n取舍|离开|失去落脚地'
 set('[data-edit="source"]',secret)
 await raw('discuss','',choices);click('vote:0');click('tab:core')
 await raw('core','【创世命题工作台】\n10：先看日常\n18：日子要过得去\n【人物原点档案】\n45：谨慎\n93：不交钥匙',choices)
 click('confirm')
 get('[data-form="X_PHONE_DIRECTORY"]').click()
 await raw('profile','【人物原点档案】\n3：甲\n73：言简意赅\n【手机 · 人物联络档案】\n7：000-虚构')
 get('[data-mark="diction"]').click()
 get('[data-mark="X_PHONE_DIRECTORY.phone_number"]').click()
 set('[data-edit="batchNote"]','发言和联络号一起换')
 click('returnMarked')
 await raw('repair','【人物原点档案】\n73：只说半句\n【手机 · 人物联络档案】\n7：111-虚构')
 click('markPage');click('approveMarked');click('archive')
 assert.deepEqual(errors,['已收入工坊定稿库，请点保存'])
 assert.equal(book.library.length,1)
 const item=book.library[0]
 assert.deepEqual(d.notes,['留下'])
 assert.equal(item.values.diction,'只说半句')
 assert.equal(item.values['X_PHONE_DIRECTORY.phone_number'],'111-虚构')
 assert.equal(JSON.stringify(item).includes(secret),false)
})

test('atlas copies only selected reader text, keeps names separate and never clips long source material',async t=>{
 const items=[{group:'世界观',title:'河谷'},{group:'关联人物',title:'苏荷'},{group:'关联人物',title:'不选'}]
 const copy=async selected=>selected?selected.map(x=>'档案 '+x.title):items
 const {set,get,click,d,calls,root}=await fixture(t,{},false,copy)
 const input='[data-edit="source"]',raw='长'.repeat(30000)
 assert.equal(get(input).hasAttribute('maxlength'),false)
 set(input,raw)
 for(let i=0;i<2;i++){
  click('atlas');await tick()
  get('[data-atlas="0"]').click();get('[data-atlas="1"]').click()
  click('atlasCopy');await tick()
 }
 assert.equal(get(input).value,raw+'\n\n档案 河谷\n\n档案 苏荷')
 assert.deepEqual(d.atlasPeople,['苏荷'])
 click('unrefAtlas:0')
 assert.deepEqual(d.atlasPeople,[])
 assert.equal(get(input).value,raw+'\n\n档案 河谷')
 assert.equal(calls.length,0)
 assert.ok(!root.innerHTML.includes('不选'))
})

test('G01 a correction reopens the decision without erasing approved fields or accepting unfinished notes',async t=>{
 const {d,set,click,root,errors}=await fixture(t,{},true)
 click('tab:core')
 set('[data-edit="pendingNote"]','只改这一处')
 click('record')
 assert.equal(d.approved,false)
 assert.equal(d.cells.plan.status,'pass')
 assert.equal(root.querySelector('[data-g="tab:file"]').disabled,true)
 set('[data-edit="pendingNote"]','还有半句')
 click('confirm')
 assert.match(errors.at(-1),/记下原话/)
 assert.equal(d.approved,false)
 set('[data-edit="pendingNote"]','')
 click('confirm')
 assert.equal(d.approved,true)
})

test('G01 votes, manual quotes, field edits and the old ruling remain distinct in the panel',async t=>{
 const {set,get,click,d,root,errors,panel}=await fixture(t)
 click('prepare:discuss');await tick()
 set('[data-edit="raw"]','本地');click('importRaw');await tick()
 click('adoptAI');click('vote:0');click('tab:core')
 for(const [k,v] of Object.entries(core))set('[data-edit="v:'+k+'"]',v)
 click('basis:plan')
 get('[data-opinion="1"]').click();click('cite:plan')
 click('confirm')
 assert.equal(d.approved,true)
 click('tab:core')
 set('[data-edit="pendingNote"]','<b>只留半步</b>');click('record')
 click('edit:plan');set('[data-edit="v:plan"]','半步')
 click('confirm')
 assert.match(errors.pop(),/原话依据/)
 click('basis:plan')
 get('[data-opinion="2"]').click();click('cite:plan')
 click('confirm')
 assert.equal(d.approved,true)
 click('tab:core')
 const card=get('[data-cell="plan"]')
 assert.match(card.textContent,/第 1 句 · 讨论点选 A/)
 assert.match(card.textContent,/第 2 句 · 核心手写/)
 assert.equal(card.querySelector('.gs-quote b'),null)
 assert.deepEqual(panel.report().discussion,{opinions:2,cited:1,stale:0})
 set('[data-sel="draft"]','P01.2')
 assert.equal(root.innerHTML.includes('只留半步'),false)
 assert.deepEqual(panel.report().discussion,{opinions:0,cited:0,stale:0})
 assert.deepEqual(errors,[])
})

const sourceBox='[data-edit="source"]',budgetBox='[data-edit="materialBudget"]'
test('G04 edits temporary material only, restores, and cannot apply stale selections',async t=>{
 const {set,get,click,root,book,calls,panel,errors}=await fixture(t)
 const full='首\n\n甲\n\n乙\n\n'+secret
 set(sourceBox,full)
 click('materials');set(budgetBox,'4');click('matApply')
 assert.match(errors.pop(),/重新计算/)
 click('matPlan');click('matApply')
 assert.equal(get(sourceBox).value,'首\n\n甲');assert(get(sourceBox).readOnly)
 click('materials');click('matNext');click('matCancel')
 assert.equal(get(sourceBox).value,'首\n\n甲')
 click('materials');click('matNext');click('matApply')
 assert.equal(get(sourceBox).value,'首\n\n乙')
 assert.equal(panel.report().materials.selected,2)
 click('prepare:discuss');await tick()
 assert(!root.textContent.includes(secret));assert.match(root.textContent,/临时语料采用 2 段/)
 click('cancelRequest')
 set('[data-sel="draft"]','P01.1')
 assert.equal(get(sourceBox).value,'')
 set('[data-sel="draft"]','P01')
 click('matRestore')
 assert.equal(get(sourceBox).value,full);assert(!get(sourceBox).readOnly)
 assert(!JSON.stringify([book,panel.report()]).includes(secret))
 click('materials');click('matApply');click('map');await panel.open()
 assert.equal(get(sourceBox).value,'')
 assert.equal(calls.length,0)
})
test('G04 pins associated people, refuses torn references and retains complete locked paragraphs',async t=>{
 const items=[{group:'关联人物',title:'苏荷'}]
 const {set,get,click,root,d,errors}=await fixture(t,{},false,async selected=>selected?['苏荷\n\n附记']:items)
 set(sourceBox,'原题\n\n略')
 click('atlas');await tick();get('[data-atlas="0"]').click();click('atlasCopy');await tick()
 click('materials');set(budgetBox,'2');click('matPlan')
 assert(get('[data-g="matApply"]').disabled)
 assert.equal(root.querySelector('[data-g="matSkip:2"]'),null)
 assert.equal(root.querySelector('[data-g="matSkip:3"]'),null)
 set(budgetBox,'10');click('matPlan');click('matApply')
 assert.equal(get(sourceBox).value,'原题\n\n苏荷\n\n附记')
 assert.deepEqual(d.atlasPeople,['苏荷'])
 click('matRestore');set(sourceBox,'苏荷改稿');click('materials')
 assert.match(errors.pop(),/重新选取/)
})
test('G04 review and paging keep the source escaped and never send an empty selection',async t=>{
 const {set,get,click,root,calls}=await fixture(t)
 set(sourceBox,Array.from({length:14},(_,i)=>'<img title="'+i+'">').join('\n\n'))
 click('materials');click('matMore')
 assert.equal(root.querySelector('img'),null)
 click('matPin:10');click('matPrev');click('matPin:0')
 set('[data-edit="materialQuery"]','找不到');click('matPlan')
 click('matMore');click('matPin:10')
 assert(get('[data-g="matApply"]').disabled)
 click('matReset');click('matPin:1');click('matApply')
 assert.equal(get(sourceBox).value,'<img title="1">')
 assert.equal(calls.length,0)
})
const readyPacket=async d=>({messages:[{role:'user',content:d.source}],limit:40,ready:true})
test('G04 manual count excludes sends, blocks overage, allows remeasurement and one dispatch',async t=>{
 let n=0
 const {click,set,panel,root,calls}=await fixture(t,{prepare:readyPacket,measure:async()=>({count:++n===1?41:40,limit:40})})
 set(sourceBox,secret);click('prepare:discuss');await tick()
 assert.equal(n,0);click('measure');await tick()
 assert.equal(panel.report().calls,0);assert(panel.report().materials.over)
 assert(!root.querySelector('[data-g="dispatch"]'));assert(root.querySelector('[data-g="importRaw"]'))
 click('measure');await tick()
 assert.equal(panel.report().materials.tokens,40);assert.equal(calls.length,0)
 click('dispatch');await tick()
 assert.equal(calls.length,1);assert.equal(panel.report().calls,1)
 assert(!root.querySelector('[data-g="measure"]'))
})
test('G04 failure and late measures do not write, send or reveal errors',async t=>{
 let resolve,n=0
 const {click,panel,root,calls}=await fixture(t,{prepare:readyPacket,measure:async()=>{
  if(!n++)throw Error(secret)
  return new Promise(done=>{resolve=done})
 }})
 click('prepare:discuss');await tick();click('measure');await tick()
 assert(panel.report().materials.failed)
 assert(!root.querySelector('[data-g="dispatch"]'));assert(!root.textContent.includes(secret))
 click('measure');click('cancelRequest')
 resolve({count:44,limit:40});await tick()
 assert.equal(panel.report().materials.checked,false);assert.equal(calls.length,0)
})

test('G05 panel compares selected manuscripts locally and locates the source without copying or passing it',async t=>{
 const {click,set,get,root,d,book,panel,calls}=await fixture(t,{portrayalPreferences:()=>[['跟随','镜头名称']]},true)
 const other=book.drafts['P01.1']=registerSheet(newDraft(),registry.forms)
 for(const x of [d,other]){
  revise(x,'diction','<img src=x>'+secret)
  revise(x,'current_thought','NEVER_THOUGHT')
 }
 const before=JSON.stringify(book)
 click('portrayal')
 assert.equal(panel.report().portrayal.subjects,1)
 set('[data-portrayal="1"]','P01.1')
 click('roleTab:1')
 assert.equal(panel.report().portrayal.echoes,1)
 assert.match(root.textContent,/镜头名称/);assert.match(root.textContent,/同栏文字相同/)
 assert(!root.textContent.includes('NEVER_THOUGHT'));assert(!root.querySelector('img'))
 assert(!JSON.stringify(panel.report()).includes(secret));assert.equal(JSON.stringify(book),before)
 click('locateRole:diction')
 assert.equal(get('[data-edit="v:diction"]').value,'<img src=x>'+secret)
 set('[data-edit="v:diction"]','改过')
 click('portrayal');set('[data-portrayal="1"]','P01.1')
 assert.equal(panel.report().portrayal.echoes,0)
 click('closeRole')
 assert.equal(panel.report().portrayal,null)
 assert.equal(other.cells.diction.value,'<img src=x>'+secret)
 assert.equal(calls.length,0)
})
test('G05 author workspace reads two chosen dossiers and navigates back to the G05 text without granting a reference',async t=>{
 const {book,panel,click,set,get,calls}=await fixture(t)
 const g=book.drafts.G05=registerSheet(newDraft('G05'),registry.forms)
 for(const [k,v]of Object.entries(core))revise(g,k,v)
 revise(g,'trial','<script>仅本场</script>')
 confirmCore(g)
 book.active='G05'
 await panel.open()
 click('portrayal')
 assert.equal(panel.report().portrayal.subjects,0)
 assert.equal(get('[data-g="locateRole:trial"]').parentElement.querySelector('p').textContent,'<script>仅本场</script>')
 set('[data-portrayal="0"]','P01')
 click('roleTab:2');click('locateRole:G05_2')
 assert.equal(get('[data-edit="v:G05_2"]').value,'')
 assert.deepEqual(g.refs,[]);assert.equal(calls.length,0)
 click('portrayal');click('roleTab:4');click('locateRole:G05_3')
 get('[data-edit="v:G05_3"]')
})
test('G05 trial stays on the core page and a locked trial stays locked',async t=>{
 const {panel,get,click,d}=await fixture(t)
 revise(d,'trial','原场')
 click('portrayal');click('roleTab:4');click('locateRole:trial')
 assert.equal(get('[data-edit="v:trial"]').value,'原场')
 for(const [k,v]of Object.entries(core))revise(d,k,v)
 confirmCore(d)
 await panel.open()
 click('portrayal');click('roleTab:4');click('locateRole:trial')
 assert(get('[data-edit="v:trial"]').readOnly)
})
