import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewVariation as review,routeQuestions} from '../engine/creative-variation.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

test('same draft finds full and lightly restated sentences without treating numbers as paragraphs',()=>{
 const x=review('1 码头的缆绳都被雨淋湿了。\n2 小狗还在睡！\n3 码头的缆绳，都被雨淋湿了。\n4 码头的缆绳昨晚都被雨淋湿了。')
 assert.deepEqual(x.within.map(y=>[y.kind,y.a.n,y.b.n]),[['同句',1,3],['近句',1,4]])
 assert(!x.same&&!x.across.length)
 const z=review('他每天回来得很晚。他每天写一页日记。他每天晚上出去散步。')
 assert.deepEqual(z.openings,[{head:'他每天',lines:[1,2,3]}])
 assert.equal(review('姐。姐。姐。').within.length,0)
})
const one='临时换班，老王拍下仓单。邻居想拿去当广告。小王摇头。'
const two='今天接班的人抄下了封面。旅馆要把它改成挂画。掌柜不肯。'
test('ordered actions can coincide even with different vocabulary. A single scene or reversed list is insufficient',()=>{
 const x=review(two,one)
 assert.equal(x.phrases.length,0)
 assert.deepEqual(x.parallel.map(y=>y.label),['换手','索取或转用','挡回'])
 for(const other of ['今天临时换班。晚上拍下合影。','摇头。改作别的。接班。','接班，拍下合影，改成挂画。','老王来上班。小王来上班。'])assert.equal(review(other,one).parallel.length,0)
 assert.equal(review(one+two).loop.length,3)
 assert.equal(review(one).loop.length,0)
 assert.deepEqual(review(one,two,'临时换班\n接班').parallel.map(x=>x.label),['留一份','索取或转用','挡回'])
 assert.equal(review(one,two,'临时换班\n接班\n拍下').parallel.length,0)
})
test('across fields, keep factual fragments separate from duplicate sentences and exclude intentional callbacks',()=>{
 const a='昨天经过落星谷。灯塔准时亮起红色警示灯。'
 const x=review(a,'今天经过落星谷！灯塔准时亮起红色警示灯。')
 assert.equal(x.across.at(-1).kind,'同句')
 assert.equal(x.places.find(y=>y.word==='灯塔准时亮起红色警示灯').b.n,2)
 const y=review(a,a,'经过落星谷\n灯塔准时亮起红色警示灯')
 assert(!y.places.length&&!y.across.length&&!y.phrases.length)
 const z=review('东南西北保留甲乙丙丁','东南西北甲乙丙丁','保留')
 assert(!z.phrases.length&&!z.same)
 assert.equal(review('启航以前打开南门。'.repeat(2),'','启航以前打开南门。').within.length,0)
})
test('counts, limits, stable questions and optional callback without retained analysis',()=>{
 const s='风筝飞走了。'.repeat(1700)
 const x=review(s+'东',s+'西')
 assert(x.partial&&!x.same&&x.within.length<=4&&x.places.length<=8)
 const v=review('',one)
 assert.deepEqual(routeQuestions(v),routeQuestions(v))
 assert.notDeepEqual(routeQuestions(v,1),routeQuestions(v))
 assert.deepEqual(review('').cues,[])
 const revision={compared:true,repeats:2,paths:1,details:'PRIVATE'}
 const out=safeRuntimeInspection({workshop:{stage:'available',flow:{stage:'available',genesis:{stage:'available',revision}}}})
 assert.equal(out.genesisRevision.paths,1);assert.equal(out.genesisRevision.repeats,2)
 assert(!JSON.stringify(out).includes('PRIVATE'))
})

test('finds a repeated clause inside one sentence without matching overlapping windows, and varies by field',()=>{
 const one='远处的小船准时进港'
 assert.equal(review(one+'，'+one+'。').within.length,1)
 assert.equal(review('今夜'+one+'才有饭吃。直到听说'+one+'才睡着。').within.length,1)
 assert(!review('哈'.repeat(10)).within.length)
 assert.notDeepEqual(routeQuestions(review(''),0,'P01'),routeQuestions(review(''),0,'P02'))
})

test('short props count even once on each side, punctuation cannot invent a prop',()=>{
 const x=review('小明买了煤油灯。清风，纸鸢。','老李点着煤油灯。清风纸鸢。')
 assert(x.places.some(y=>y.word==='煤油灯'))
 assert(!x.places.some(y=>y.word==='清风纸鸢'))
 assert(!review('买了煤油灯。','点着煤油灯。','煤油灯').places.length)
})
