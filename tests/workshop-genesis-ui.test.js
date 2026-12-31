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
async function fixture(t,api={},approved=false,atlasSources,definitions=registry){
 const win=new Window(),root=win.document.body
 globalThis.window=win;globalThis.confirm=()=>true
 const d=registerSheet(newDraft(),registry.forms)
 if(approved){for(const [k,v] of Object.entries(core))revise(d,k,v);confirmCore(d)}
 const book={active:'P01',drafts:{P01:d},library:[]}
 const errors=[],calls=[]
 const options={atlasSources,genesis:async()=>definitions,changed(){},current:()=>true,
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
test('pin picker locates one canonical tag by its old ID and merges earlier checks only on adoption',async t=>{
 const {set,click,get,d,errors}=await fixture(t)
 d.mind={use:true,base:[],owner:[],pins:[['character','style.restrained'],['character','persona.restrained']]}
 click('pins')
 set('[data-mind-query]','style.restrained')
 const choices=get('[data-hits]').querySelectorAll('.gs-match')
 assert.equal(choices.length,1)
 assert.match(choices[0].textContent,/✓ 克制/)
 assert.equal(d.mind.pins.length,2)
 set('[data-mind-query]','放纵')
 assert.match(get('[data-hits]').textContent,/放纵/)
 click('who:relation')
 set('[data-mind-query]','幼驯染')
 assert.equal(get('[data-hits]').querySelectorAll('.gs-match').length,1)
 get('[data-hits] .gs-match').click()
 click('applyMind')
 assert.deepEqual(d.mind.pins,[['character','persona.restrained'],['relation','relation.childhood']])
 assert.deepEqual(errors,[])
})
test('coordinate preview uses real axes and registry, leaving without adoption discards trial',async t=>{
 const {set,click,get,d,errors}=await fixture(t)
 click('tune');set('[data-meter="1"]','75');set('[data-meter="2"]','65')
 set('[data-for-whom]','旧友');click('showPins')
 const i=registry.tags.findIndex(x=>x.id==='voice.honorific')
 click('pin:'+i)
 assert.ok(get('[data-trace]').textContent.includes(registry.tags[i].label))
 assert.ok(get('[data-trace]').textContent.includes(registry.tags[i].tendency))
 set('[data-mind-query]',registry.tags[i].tendency)
 assert.ok(get('[data-hits]').textContent.includes(registry.tags[i].label))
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
test('G06 rehearsal resets proof on interruptions and person changes, preserves original data and never sends',async t=>{
 const {book,root,click,panel,d,set,get,calls,errors}=await fixture(t,{},true)
 revise(d,'diction','<em>只看这栏</em>');revise(d,'choice_cost','不可带入')
 const g=book.drafts.G06=registerSheet(newDraft('G06'),registry.forms)
 for(const [k,v]of Object.entries(core))revise(g,k,v)
 confirmCore(g)
 revise(g,'G06_1','场内用语：蓝线\n<script>不要执行</script>')
 revise(g,'G06_2','用语出处：<i>这次排练</i>')
 revise(g,'G06_3','平常：早\n入场：蓝线，来\n打断：借过\n复接：蓝线，走\n退场：再见')
 book.active='G06';await panel.open()
 const snap=JSON.stringify(book)
 click('rehearse')
 const tick=()=>{for(const key of ['channel','listener','signal'])get('[data-proof="'+key+'"]').checked=true}
 assert(!root.textContent.includes('蓝线'))
 click('scene:enter');assert.equal(panel.report().scene.blocked,1)
 tick();click('scene:enter')
 assert(root.textContent.includes('蓝线，来'));assert(!root.querySelector('script'))
 click('scene:pause');assert(!root.textContent.includes('蓝线'))
 click('scene:resume');assert.equal(panel.report().scene.blocked,2)
 tick();click('scene:resume');assert(root.textContent.includes('蓝线，走'))
 set('[data-scene-person]','P01');assert(!root.textContent.includes('蓝线'))
 assert(root.textContent.includes('<em>只看这栏</em>'));assert(!root.textContent.includes('不可带入'))
 tick();click('scene:enter');click('scene:end')
 assert(!root.querySelector('[data-proof]'));assert(!root.textContent.includes('蓝线'))
 assert(!root.querySelector('[data-g="scene:resume"]'))
 assert(root.textContent.includes('<i>这次排练</i>'));assert(!root.querySelector('i'))
 click('scene:restart');assert.equal(panel.report().scene.moves,0)
 tick();click('scene:enter');click('closeScene')
 assert.equal(panel.report().scene,null)
 assert.equal(JSON.stringify(book),snap);assert.deepEqual(errors,[]);assert.equal(calls.length,0)
 click('rehearse');get('[data-g="scene:enter"]')
 click('locateScene:G06_2');assert.match(get('[data-edit="v:G06_2"]').placeholder,/复接：/)
 click('rehearse');revise(g,'G06_0','变更')
 tick();click('scene:enter');assert.equal(panel.report().scene,null)
 assert(root.textContent.includes('请重新开始试演'))
 click('closeScene');click('rehearse');panel.dispose()
 assert.equal(panel.report().scene,null)
})

test('G07 per-field comparison is disposable, advice needs preview and selection, locks stay locked',async t=>{
 const {d,book,panel,click,set,get,root,calls}=await fixture(t)
 click('tab:core');set('[data-edit="v:trial"]','门口等了三十四分钟')
 set('[data-edit="note:trial"]','原有意见')
 const before=JSON.stringify(book)
 click('reviseView:trial')
 set('[data-alternate]','<img src=x>三十四分钟 PRIVATE_RAW')
 click('checkRevision')
 assert.equal(panel.report().revision.numbers,1)
 assert(!root.querySelector('img'))
 set('[data-direction]','2');set('[data-avoid]','听错约定');set('[data-retain]','保留人称');set('[data-frame]','相同开头')
 click('makeRevision')
 assert.match(get('[data-advice]').value,/作证/)
 assert(!get('[data-advice]').value.includes('PRIVATE_RAW'))
 assert.equal(JSON.stringify(book),before)
 set('[data-advice]','只写这一句');click('takeRevision')
 assert.equal(d.cells.trial.note,'原有意见\n只写这一句')
 assert.equal(d.cells.trial.status,'draft')
 assert.equal(panel.report().revision,null)
 click('pass:trial');click('reviseView:trial')
 assert(!root.querySelector('[data-avoid]'))
 click('closeRevision')
 assert.equal(calls.length,0)
})
test('G07 revision is scoped, stale text cannot receive advice, the scratch comparison never returns on reopen',async t=>{
 const {panel,d,click,set,root,get,errors}=await fixture(t)
 click('tab:core');set('[data-edit="v:trial"]','草稿甲')
 click('reviseView:trial');set('[data-alternate]','私有对照')
 click('makeRevision');set('[data-edit="v:trial"]','草稿乙');click('takeRevision')
 assert.match(errors.at(-1),/本栏已变/)
 assert.equal(d.cells.trial.note,'')
 click('closeRevision');click('reviseView:trial')
 assert.equal(get('[data-alternate]').value,'')
 set('[data-avoid]','重复结构');click('makeRevision');set('[data-retain]','另有内容')
 assert(get('[data-revision-preview]').hidden)
 click('tab:discuss');assert(!root.querySelector('[data-alternate]'))
 assert.equal(panel.report().revision,null)
})
test('G07 partial model repair keeps only the outstanding selection and no automatic resend',async t=>{
 let packet
 const {click,get,set,d,panel,calls,root}=await fixture(t,{
  prepare:async(d,stage,keys)=>{packet=keys;return {messages:[{role:'user',content:'试改'}],ready:true,stage,keys,target:'示例'}},
  reply:async()=>({values:{name:'新名',diction:'短句',trial:'拒绝越栏'}})
 },true)
 for(const [k,v] of [['name','旧名'],['diction','短句']])revise(d,k,v)
 click('tab:check');set('[data-sel="filter"]','open')
 for(const k of ['name','diction'])get('[data-mark="'+k+'"]').click()
 set('[data-edit="batchNote"]','分开修改');click('returnMarked')
 click('prepare:repair');await tick()
 set('[data-edit="raw"]','离线测试');click('importRaw');await tick()
 assert.equal(root.querySelectorAll('[data-candidate]').length,1)
 assert.equal(panel.report().revision.waiting,1)
 assert.match(root.textContent,/仍待返修/)
 set('[data-edit="raw"]','替换原答')
 assert(get('[data-g="adoptAI"]').disabled)
 assert.equal(panel.report().revision,null)
 click('adoptAI');assert.equal(d.cells.name.status,'return')
 click('importRaw');await tick()
 click('adoptAI')
 assert.equal(d.cells.name.status,'review')
 assert.equal(d.cells.diction.status,'return')
 assert(get('[data-mark="diction"]').checked)
 click('prepare:repair');await tick()
 assert.deepEqual(packet,['diction']);assert.equal(calls.length,0)
})

const checkedPacket=async()=>({ready:true,tracked:true,limit:20,target:'<b>模型</b>',messages:[{role:'user',content:'临时试写'}],
 exposure:{writable:1,frozen:2,references:1,opinions:2,core:3,groups:[{title:'人物原点档案',fields:[{row:73,label:'措辞'}]}]}})
test('G08 field list, budget rejection, local recovery and receipt stay separate',async t=>{
 let attempts=0
 const {panel,set,root,click,d}=await fixture(t,{prepare:checkedPacket,
  send:async()=>{attempts++;throw Error('所选上下文超出输入预算')}})
 click('prepare:discuss');await tick()
 assert.match(root.textContent,/73 · 措辞/)
 assert.match(root.textContent,/已过稿只读 2 栏/)
 assert(!root.querySelector('.gs-index b b'))
 const before=JSON.stringify(d)
 click('dispatch');await tick()
 assert.equal(attempts,1)
 assert.equal(panel.report().calls,0);assert(panel.report().commission.blocked)
 assert.match(root.textContent,/未提交生成请求/);assert.doesNotMatch(root.textContent,/已发起一次/)
 assert(!root.querySelector('[data-g="dispatch"]'))
 set('[data-edit="raw"]','自己拿回的内容');click('importRaw');await tick()
 assert(panel.report().commission.review);assert(panel.report().commission.local)
 assert.equal(JSON.stringify(d),before);assert.equal(attempts,1)
 click('cancelRequest');assert.equal(panel.report().commission,null)
})
test('G08 after dispatch, losing the result never switches routes or issues another request',async t=>{
 let attempts=0
 const {panel,root,click,set,d}=await fixture(t,{prepare:checkedPacket,send:async(p,s,o)=>{
  attempts++;o.check();o.issued();throw Error('PRIVATE_FAILURE')
 }})
 click('prepare:discuss');await tick();click('dispatch');await tick()
 const report=panel.report()
 assert.equal(report.calls,1);assert(report.commission.issued&&!report.commission.received)
 assert.match(root.textContent,/未确认生成结果/);assert.doesNotMatch(root.textContent,/PRIVATE_FAILURE/)
 assert(!root.querySelector('[data-g="dispatch"]'))
 set('[data-edit="raw"]','找回原答');click('importRaw');await tick()
 assert.equal(d.discussion,'')
 assert.equal(attempts,1);assert(panel.report().commission.local)
 click('adoptAI');assert.equal(d.discussion,'试场');assert.equal(panel.report().commission,null)
})
test('G08 the active draft is rechecked after preparing the request, before the last submit boundary',async t=>{
 let issue,network=0
 const {panel,click,d,root}=await fixture(t,{prepare:checkedPacket,send:async(p,s,o)=>{
  await new Promise(r=>{issue=r})
  o.check();o.issued();network++;return 'too late'
 }})
 click('prepare:discuss');await tick();click('dispatch')
 d.motif='手稿已变';issue();await tick()
 assert.equal(network,0);assert.equal(panel.report().calls,0);assert.match(root.textContent,/稿件已变化/)
 panel.dispose();assert.equal(panel.report().commission,null)
})
test('G08 response received but rejected at review never offers a second send',async t=>{
 const {click,panel,root,get}=await fixture(t,{prepare:checkedPacket,send:async(p,s,o)=>{o.issued();return '待修原答'},
  reply:async()=>{throw Error('本栏未通过')}})
 click('prepare:discuss');await tick();click('dispatch');await tick()
 const {commission}=panel.report()
 assert(commission.received&&!commission.review)
 assert(!root.querySelector('[data-g="dispatch"]'))
 assert.equal(get('[data-edit="raw"]').value,'待修原答')
 click('importRaw');await tick()
 assert.equal(panel.report().calls,1)
 assert.match(root.textContent,/没有再次请求/)
})
test('G08 unified report releases counts, flags and fixed codes only through six states',async()=>{
 const {safeRuntimeInspection}=await import('../inspection-report.js')
 for(const stage of ['available','empty','timeout','error','collecting','unavailable']){
  const commission={confirmed:true,issued:true,tracked:true,raw:secret,target:secret,exposure:{source:secret},
   writable:2,frozen:5,references:1,fields:[secret]}
  const read=()=>safeRuntimeInspection({workshop:{stage,flow:{stage,genesis:{stage,commission}}}})
  const report=read()
  assert(!JSON.stringify(report).includes(secret))
  assert.equal(report.genesisCommission.stage,stage)
  assert.equal(report.genesisCommission.code,'GENESIS_UNCONFIRMED')
  assert.equal(report.genesisCommission.frozen,5)
  commission.blocked=true;assert.equal(read().genesisCommission.code,'GENESIS_PREVENTED')
  commission.blocked=false;commission.received=true;commission.review=true
  assert.equal(read().genesisCommission.code,'GENESIS_REVIEW')
 }
})
test('G08 close generation and count on one preview, review imported responses, reset only on another preview',async t=>{
 let count=0,revoked=0
 const {click,panel,set,root,get,calls}=await fixture(t,{prepare:checkedPacket,localOnly:()=>{revoked++},measure:async()=>{count++}})
 click('prepare:discuss');await tick()
 const oldSend=get('[data-g="dispatch"]'),oldCount=get('[data-g="measure"]')
 click('localOnly')
 assert(panel.report().commission.localOnly)
 assert.equal(revoked,1)
 assert(!root.querySelector('[data-g="dispatch"],[data-g="measure"]'))
 root.append(oldSend,oldCount)
 oldSend.click();oldCount.click();await tick()
 assert.equal(count,0);assert.equal(calls.length,0)
 set('[data-edit="raw"]','可读的本地稿');click('importRaw');await tick()
 assert(panel.report().commission.review)
 click('cancelRequest');assert.equal(panel.report().commission,null)
 click('prepare:discuss');await tick()
 get('[data-g="dispatch"]');get('[data-g="measure"]')
 assert(!panel.report().commission.localOnly)
})
for(const sent of [false,true])test('G08 timeout '+(sent?'after':'before')+' dispatch ignores late results and leaves no retry',async t=>{
 let expire,finish
 const {panel,click,root,d}=await fixture(t,{prepare:checkedPacket,send:async(p,s,o)=>{
  if(sent)o.issued()
  return new Promise(resolve=>{finish=resolve})
 }})
 click('prepare:discuss');await tick()
 const native=setTimeout
 t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>{
  if(ms===300000){expire=fn;return}
  return native(fn,ms,...args)
 })
 click('dispatch');expire();await tick()
 assert.equal(panel.report().calls,+sent)
 assert.match(root.textContent,sent?/可能计费/:/未提交生成请求/)
 assert(!root.querySelector('[data-g="dispatch"]'))
 finish('late');await tick()
 assert.equal(d.discussion,'');assert(!panel.report().commission.review)
})

test('L04 name comparison stays local, sees only selected roles, clears on edits and never changes a draft',async t=>{
 const {root,get,click,set,d,book,calls,panel}=await fixture(t,{},true)
 book.library.push({id:'P01',title:'陈知雨',uid:'one',values:{plan:'a'}},{id:'P01',title:'唐知雨',uid:'two',values:{plan:'b'}})
 d.refs.push('one')
 set('[data-edit="v:name"]','林知雨')
 assert.match(get('[data-name-hints]').textContent,/陈知雨/)
 assert.doesNotMatch(get('[data-name-hints]').textContent,/唐知雨/)
 const original=structuredClone(book)
 set('[data-name-current]','罗澄、林轩')
 set('[data-name-prior]','骆晨、赵轩、<img src=x>')
 assert.match(get('[data-name-hints]').textContent,/赵轩/)
 assert.equal(get('[data-name-hints]').querySelector('img'),null)
 assert(!JSON.stringify(panel.report()).includes('赵轩'))
 assert(panel.report().names.hits>=2)
 set('[data-name-prior]','')
 assert.doesNotMatch(get('[data-name-hints]').textContent,/赵轩/)
 assert.deepEqual(book,original);assert.deepEqual(calls,[])
 click('tab:check');assert.equal(get('[data-name-current]').value,'')
 assert.match(get('[data-name-hints]').textContent,/陈知雨/)
 click('tab:file');set('[data-edit="v:name"]','林晓燕')
 assert.doesNotMatch(get('[data-name-hints]').textContent,/陈知雨/)
})
test('L04 imported name gets a hint before adoption and changing the raw answer clears it',async t=>{
 const {root,get,click,set,d,book,calls}=await fixture(t,{reply:async()=>({values:{name:'周晨'}})},true)
 d.atlasPeople=['周辰']
 click('prepare:profile');await tick()
 set('[data-edit="raw"]','input');click('importRaw');await tick()
 assert.match(get('[data-name-hints]').textContent,/周辰/);assert(!d.cells.name?.value)
 set('[data-name-prior]','PRIVATE')
 set('[data-edit="raw"]','changed')
 assert(!root.querySelector('[data-name-review]'));assert(!JSON.stringify(book).includes('PRIVATE'));assert.deepEqual(calls,[])
})

test('L07 public export starts empty, omits a private title, and uses only the confirmed checked text',async t=>{
 const {root,click,get,book,errors}=await fixture(t);
 const d=registerSheet(newDraft('L07'),registry.forms);
 const field={key:'trial',label:'告示',part:'core'};
 d.cells.trial={status:'pass',value:'进场按号排队'};
 d.cells.plan={status:'pass',value:'PRIVATE_PLAN'};
 book.library.push({uid:'V1',id:'L07',title:'PRIVATE_NAME',values:{trial:d.cells.trial.value,plan:'PRIVATE_PLAN'},draft:d,
  fields:[field,{key:'plan',part:'core',label:'提案'}]});
 const win=root.ownerDocument.defaultView;let blob;
 win.URL.createObjectURL=b=>{blob=b;return 'blob:fake'};
 win.HTMLAnchorElement.prototype.click=()=>{};
 click('tab:library');click('view:V1');
 get('details.gs-card').open=true;
 assert.equal(root.querySelectorAll('[data-book-field]:checked').length,0);
 click('exportPages');assert(!blob);assert.match(errors.at(-1),/勾选/);
 get('[data-book-title]').value='本场';
 get('[data-book-field="0"]').checked=true;
 globalThis.confirm=()=>false;click('exportPages');assert(!blob);
 globalThis.confirm=()=>true;click('exportPages');assert(blob,errors.join(' '));
 const text=await blob.text(),rows=Object.values(JSON.parse(text).entries);
 assert.equal(rows.length,1);assert(rows[0].disable);assert.match(rows[0].comment,/本场/);
 assert.equal(rows[0].content,'进场按号排队');assert(!text.includes('PRIVATE_'));
});

test('object manuscript selects P01, pauses and resumes it, then forks on the same object with no character controls',async t=>{
 const {click,get,set,book,root,calls}=await fixture(t)
 click('blueprint');click('group:O');click('open:O04')
 for(const [k,v] of Object.entries(core))set('[data-edit="v:'+k+'"]',v)
 click('confirm')
 assert.equal(root.querySelectorAll('[data-part]').length,10)
 assert.equal(root.querySelectorAll('[data-part]:checked').length,0)
 get('[data-part="P01"]').click()
 assert.equal(get('[data-sel="part"]').value,'P01')
 assert(root.textContent.includes('换成同类后'))
 assert(!root.querySelector('[data-sel="attached"],[data-g^="prepare:"],[data-edit="v:name"]'))
 set('[data-edit="v:P01_0"]',secret);click('batch')
 get('[data-part="P01"]').click()
 assert.equal(get('[data-sel="part"]').value,'O04')
 assert(!root.querySelector('[data-edit="v:P01_0"]'))
 get('[data-part="P01"]').click()
 assert.equal(get('[data-edit="v:P01_0"]').value,secret)
 click('tab:check');click('archive')
 assert.equal(book.library[0].id,'O04')
 assert(!root.querySelector('[data-g="exportEdition"],[data-g="enroll"],[data-g="apply"]'))
 click('fork')
 assert.equal(book.active,'O04')
 assert(get('[data-part="P01"]').checked)
 set('[data-sel="part"]','P01')
 click('edit:P01_0');set('[data-edit="v:P01_0"]','另一版')
 assert.equal(book.drafts.O04.cells.P01_0.value,'另一版')
 assert.equal(book.library[0].values.P01_0,secret)
 click('blueprint')
 assert(get('[data-g="open:O04"]').parentElement.textContent.includes('1 份定稿'))
 click('group:P')
 assert(!get('[data-g="open:P01"]').parentElement.textContent.includes('1 份定稿'))
 assert.equal(calls.length,0)
})

test('variation starts with an empty trial, scopes sources and never persists its prompts or protected excerpts',async t=>{
 const {book,d,get,root,click,set,calls,panel,errors}=await fixture(t)
 click('tab:core')
 set('[data-edit="v:plan"]','这份原稿留着给另一栏对读。')
 book.library.push({uid:'V1',title:'已选',values:{trial:'夜晚港口有人换班。'}},{uid:'V2',title:'隐私',values:{trial:secret}})
 d.refs=['V1']
 const before=JSON.stringify(book)
 click('reviseView:trial')
 assert(!root.textContent.includes('隐私'))
 const start=get('[data-routes]').textContent;click('nextRoutes')
 assert.notEqual(get('[data-routes]').textContent,start)
 set('[data-sibling-version]','0');assert.equal(get('[data-alternate]').value,d.cells.plan.value)
 set('[data-edition-version]','V1');assert.equal(get('[data-sibling-version]').value,'')
 assert.equal(get('[data-alternate]').value,'夜晚港口有人换班。')
 click('checkRevision');assert.match(get('[data-repeat]').textContent,/待写/)
 set('[data-protect]','临时备注');assert.equal(get('[data-repeat]').textContent,'')
 click('closeRevision')
 assert.equal(JSON.stringify(book),before);assert.equal(calls.length,0);assert.deepEqual(errors,[])
 assert.equal(panel.report().revision,null)
})
test('variation can compare within one field. Render evidence as text, discard on edit and allow a refrain',async t=>{
 const {d,get,click,set,root,panel,calls}=await fixture(t)
 click('tab:core')
 const line='这是一句重复说明<img src=x>。'
 set('[data-edit="v:trial"]',line.repeat(2));click('reviseView:trial');click('checkRevision')
 assert.match(get('[data-repeat]').textContent,/第2句/);assert(!root.querySelector('img'))
 assert.equal(panel.report().revision.repeats,1)
 set('[data-protect]',line);click('checkRevision')
 assert.equal(panel.report().revision.repeats,0);assert(!get('[data-repeat]').textContent.includes('img'))
 assert.equal(d.cells.trial.note,'')
 assert.equal(calls.length,0)
})
test('AI candidates can be checked in place, before adoption and with no prior draft or extra dispatch',async t=>{
 const line='重复的这一句应当由作者决定。'
 const {d,set,get,click,calls,book}=await fixture(t,{reply:async()=>({body:'',values:{...core,trial:line.repeat(2)}})})
 click('tab:core');click('prepare:core');await tick()
 set('[data-edit="raw"]','读入候选');click('importRaw');await tick()
 const before=JSON.stringify(book)
 const row=[...get('#genesis').querySelectorAll('[data-new-text]')].find(x=>x.textContent.includes(line))
 assert(row)
 const box=row.parentElement.querySelector('[data-compare]')
 assert.equal(box.querySelector('div').textContent,'')
 box.open=true
 box.dispatchEvent(new box.ownerDocument.defaultView.Event('toggle'))
 assert.match(box.textContent,/本栏内重复/)
 assert.equal(JSON.stringify(book),before)
 assert(!d.cells.trial?.value);assert.equal(calls.length,0)
})

test('draft controls follow the registered coordinate groups when a fifth view is added',async t=>{
 const extra={id:'axis.town',label:'城镇',poles:['东','西','南','北']}
 const definitions={...registry,axes:[...registry.axes,extra]}
 const {click,set,d,errors}=await fixture(t,{project:()=>({trace:[]})},false,undefined,definitions)
 click('tune');click('axis:4');click('who:character');set('[data-meter="0"]','60');click('applyMind')
 assert.equal(d.mind.owner[4],'character')
 assert.deepEqual(d.mind.base[4],{东:60})
 assert.deepEqual(errors,[])
})
