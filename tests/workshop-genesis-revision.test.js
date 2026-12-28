import test from 'node:test'
import assert from 'node:assert/strict'
import {repeatedDetails,repairReview,revisionAdvice,directions} from '../engine/atelier/genesis-revision.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
import {newDraft,registerSheet,selectedRows,revise,review,confirmCore,parseChanges,applyChanges} from '../engine/atelier/genesis.mjs'
import {genesisForms} from '../engine/genesis-forms.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}
const {forms}=genesisForms({schema:Object.fromEntries(catalog.tables.map(t=>[t.id,t]))})

test('G07 compares literal evidence, without treating a shared name or an empty text as a verdict',()=>{
 const x=repeatedDetails('阿宁坐在台阶上，一直等了二十一分钟。','他先站起身，等了二十一分钟。')
 assert.deepEqual(x.numbers,['二十一分钟']);assert(!x.same)
 assert.deepEqual(repeatedDetails('阿宁掉头','阿宁往前'),{same:false,numbers:[],phrases:[]})
 assert(!repeatedDetails('!!!','??').same)
 assert(repeatedDetails('Ａ BC，明天见','abc明天见').same)
 assert.deepEqual(repeatedDetails('３９小时','绕了39小时').numbers,['39小时'])
 assert.deepEqual(repeatedDetails('在门口停留片刻才敲门','在门口停留，片刻才敲门').phrases,['在门口停留片刻才'])
 const cap='abcdefgh'.repeat(1000)
 assert(repeatedDetails(cap,cap).phrases.length<=6)
})
test('G07 avoids an old sequence only when specified and separates protected facts from optional framing',()=>{
 const cross=directions.map((x,i)=>revisionAdvice(i,'重合安排','必要事实','反复的画面'))
 assert.equal(new Set(cross).size,directions.length)
 for(const note of cross)for(const w of ['重合安排','必要事实','反复的画面'])assert.equal(note.split(w).length,2)
 assert.doesNotMatch(revisionAdvice(1),/上一稿|本轮避开/)
 assert.throws(()=>revisionAdvice(99))
})
test('G07 four original slots, a partial return, unchanged text, locks and a stale preview',()=>{
 const d=registerSheet(newDraft('G07'),forms)
 for(const k of ['plan','anchor','unique','tags'])revise(d,k,'实写')
 confirmCore(d)
 for(let i=0;i<4;i++){
  const k='G07_'+i
  revise(d,k,'原来的第'+i+'段')
  d.cells[k].note='需要新证据'
  review(d,k,['pass','return','return','omit'][i])
 }
 const {changes}=parseChanges(d,'G07_0：不应改\nG07_1：第一稿新值\nG07_2：原来的第2段\nG07_3：不应改',true)
 const keys=['G07_0','G07_1','G07_2','G07_3']
 assert.deepEqual(changes.map(x=>x.key),['G07_1'])
 assert.deepEqual(repairReview(d,selectedRows(d),keys,changes).waiting,['错误样例'])
 const before=structuredClone(d)
 d.cells.G07_1.note='刚改了意见'
 assert.throws(()=>applyChanges(d,changes,true),/STALE/)
 assert.equal(d.round,0)
 d.cells.G07_1.note=before.cells.G07_1.note
 applyChanges(d,changes,true)
 assert.equal(d.cells.G07_1.status,'review')
 assert.equal(d.cells.G07_1.history.at(-1).value,'原来的第1段')
 for(const k of ['G07_0','G07_2','G07_3'])assert.deepEqual(d.cells[k],before.cells[k])
})
test('G07 diagnostic does not include text or handles and observes all inspection states',()=>{
 for(const stage of ['collecting','available','empty','timeout','unavailable','error']){
  const revision={waiting:1,candidates:3,compared:true,numbers:1,phrases:1,label:'PRIVATE',note:'PRIVATE'}
  const read=()=>safeRuntimeInspection({workshop:{stage,flow:{stage,genesis:{stage,revision}}}})
  assert.deepEqual(read().genesisRevision,{stage,code:'GENESIS_REVISION_PENDING',compared:true,same:false,waiting:1,candidates:3,numbers:1,phrases:1})
  assert(!JSON.stringify(read()).includes('PRIVATE'))
  revision.waiting=0;assert.equal(read().genesisRevision.code,'GENESIS_REVISION_DETAIL')
  revision.same=true;assert.equal(read().genesisRevision.code,'GENESIS_REVISION_SAME')
 }
})

import {nameReview} from '../engine/atelier/genesis-revision.mjs'
test('L04 scoped name review flags near readings and recycled given names, not shared surnames or kinship prefixes',()=>{
 const {hits}=nameReview(['许霖','李闻','赵晓宁'],['徐林','张闻','刘晓宁','李元','赵晓兰'])
 assert.deepEqual(hits.map(x=>x.reason),['读音可能相近','末字相同','换姓后名字相同'])
 assert.equal(nameReview(['Ari','金老师','陈晓春'],['ＡＲＩ','韩老师','陈晓华']).hits.length,1)
 assert.equal(nameReview(['金然','金冉']).hits.length,1)
 const rows=Array.from({length:100},(_,i)=>'role'+i)
 assert.deepEqual([nameReview(rows,rows).hits.length,nameReview(rows,rows).partial],[8,true])
 for(const stage of ['collecting','available','empty','timeout','unavailable','error']){
  const names={hits:3,partial:true,source:'PRIVATE',name:'PRIVATE',code:'PRIVATE'}
  const report=safeRuntimeInspection({workshop:{stage,flow:{stage,genesis:{stage,names}}}})
  assert.deepEqual(report.genesisNames,{stage,code:'GENESIS_NAMES_REVIEW',hits:3,partial:true})
  assert(!JSON.stringify(report).includes('PRIVATE'))
 }
})

test('L08 two-character calls retain the clue without guessing a surname',()=>{
 assert.deepEqual(nameReview(['小莹'],['夏莹','安影']).hits.map(x=>x.reason),['末字相同','末字读音相近']);
 assert.equal(nameReview(['小莹'],['小莹']).hits[0].reason,'同名或同一人');
});
