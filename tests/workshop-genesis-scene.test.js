import test from 'node:test'
import assert from 'node:assert/strict'
import {rehearsal} from '../engine/atelier/genesis-scene.mjs'
import {createGenesisAI} from '../engine/genesis-ai.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

const evidence={signal:true,channel:true,listener:true}
const sample=['先问','场内用语：专称\n只限本场','平常：未开场\n入场：核对座次\n打断：旁人开口\n复接：重新报数\n退场：封存',
 '平常：晚上好\n入场：专称，到你\n打断：借过\n复接：专称，快来\n退场：明天见']

test('G06 requires all three current facts on both entry and resume, never on pause or shutdown',()=>{
 for(let mask=0;mask<8;mask++){
  const s=rehearsal(sample),ok=mask===7
  const flags=Object.fromEntries(Object.keys(evidence).map((x,i)=>[x,!!(mask&(1<<i))]))
  assert.equal(s.move('enter',flags),ok)
  assert.equal(s.read().active,ok)
  if(!ok)assert(s.move('enter',evidence))
  assert(s.move('pause'))
  assert.equal(s.read().language,'')
  assert(!s.move('enter',evidence))
  assert(!s.move('resume'))
  assert.equal(s.move('resume',flags),ok)
  assert.equal(s.read().language,ok?sample[1]:'')
  assert(s.move('end'))
  assert.deepEqual(s.read(),{name:'退场',active:false,language:'',example:'明天见'})
  for(const kind of ['resume','enter','pause','end','reset'])assert(!s.move(kind,evidence))
  assert.equal(s.read().active,false)
 }
})
test('G06 rejects unknown, inherited and string flags, never infers proof or mutates fields',()=>{
 const cells=Object.freeze([...sample]),s=rehearsal(cells)
 for(const flags of [Object.create(evidence),{},...['true','1',1,null,undefined].map(signal=>({...evidence,signal}))])
  assert(!s.move('enter',flags))
 assert(s.move('end'));assert.deepEqual(cells,sample)
 const open=rehearsal(cells)
 assert(open.move('enter',evidence));assert(!open.move('resume',evidence))
 for(let i=0;i<5;i++){
  assert(open.move('pause'));assert(!open.move('resume',{...evidence,listener:false}))
  assert(open.move('resume',evidence))
 }
 assert.deepEqual(open.stats(),{samples:5,signals:5,bleeds:0,blocked:6,moves:11})
 assert(open.move('end'))
})
test('G06 only reads unambiguous labelled lines, suppresses out-of-place examples and leaves free text intact',()=>{
 const s=rehearsal(['','场内用语：专称\n场内用语：ABC','入场: a\n入场：b\n未知：c',
  '平常：专 称\n打断：ＡＢＣ\r\n退场：专\u200b称\n复接：a\n复接：b'])
 assert.equal(s.stats().signals,0);assert.equal(s.stats().samples,3)
 assert.deepEqual(s.notes().bleed,['平常','打断','退场'])
 assert.equal(s.read().example,'')
 assert(s.move('enter',evidence));assert(s.move('pause'));assert.equal(s.read().example,'')
 assert(s.move('end'));assert.equal(s.read().example,'')
 const free=rehearsal(['','旧规则','昨日退场：一','随笔里说平常：二'])
 assert(!free.notes().marked);assert.equal(free.stats().samples,0)
 assert(free.move('enter',evidence));assert.equal(free.read().language,'旧规则')
})
test('G06 reads current language and diction labels only, never custom preference bodies',()=>{
 const prefs=createGenesisAI({current:()=>true,preferences:()=>({playDefaults:{choices:{S07:'S07-A'}},
  story:{play:{choices:{N11:'N11-A',S07:'custom:PRIVATE'}}}})})
 const display=JSON.stringify(prefs.portrayalPreferences())
 assert.match(display,/主语言与对白翻译/);assert.match(display,/用词与语感","自定义选项/)
 assert.doesNotMatch(display,/PRIVATE|雅谑双关|LANG:=/)
})
test('G06 diagnostic across lifecycle stages has counts and fixed codes only',()=>{
 for(const stage of ['collecting','error','timeout','empty','available','unavailable']){
  const scene={signals:4,samples:3,bleeds:1,blocked:2,moves:5,person:'PRIVATE',fields:'PRIVATE'}
  const safe=()=>safeRuntimeInspection({workshop:{stage,flow:{stage,genesis:{stage,scene}}}})
  assert.deepEqual(safe().genesisScene,{stage,signals:4,samples:3,bleeds:1,blocked:2,moves:5,code:'GENESIS_SCENE_BLEED'})
  assert(!JSON.stringify(safe()).includes('PRIVATE'))
  scene.bleeds=0;assert.equal(safe().genesisScene.code,'GENESIS_SCENE_BLOCKED')
 }
})
test('G06 retained provenance stays in author notes only, with no guessed origin or duplicate labels',()=>{
 const s=rehearsal(['','临时用语','用语出处：这回排练\n平常：刚见面',''])
 assert.deepEqual(s.notes().signals,{平常:'刚见面'})
 assert.equal(s.stats().signals,1)
 assert(s.move('enter',evidence));assert(s.move('end'))
 assert.equal(s.notes().origin,'这回排练')
 assert.equal(s.read().language,'')
 assert(!JSON.stringify(s.read()).includes('排练'))
 for(const cues of ['旧稿没有标记','用语出处：甲\n用语出处：乙'])
  assert.equal(rehearsal(['','',cues,'']).notes().origin,'')
})
