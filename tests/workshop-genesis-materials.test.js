import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceSections,planSections} from '../engine/atelier/genesis-materials.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

test('G04 bounded whole paragraphs, all terms, source order, exclusions, pins and duplicates',()=>{
 const parts=sourceSections('ＡＢ 码\r\n \r\n码\n\n长'.replace('长','长'.repeat(12000)+'ab 码')+'\n\n码Ab\n\n码Ab\n\n无关\n\n甲')
 const options={query:'码 aB',skip:[1],pins:[6],budget:7}
 const p=planSections(parts,options)
 assert.equal(p.text,'ＡＢ 码\n\n甲')
 assert.deepEqual(p.states,['hit','skip','wait','wait','duplicate','miss','pin'])
 const next=planSections(parts,{...options,done:[0]})
 assert.equal(next.text,'码Ab\n\n甲')
 assert.equal(p.canAdvance,true)
 assert.equal(next.canAdvance,false)
 assert.equal(next.states[4],'duplicate')
 assert.equal(planSections(parts,{...options,done:[4,0]}).text,'甲')
 assert.equal(planSections(parts,{query:'空空'}).text,'')
 assert.equal(planSections(parts,{pins:[1,6],budget:3}).text,'')
 assert.equal(planSections(['🌟'],{budget:1}).text,'')
 assert.equal(planSections(['🌟'],{budget:2}).length,2)
 assert.equal(planSections(parts).text.length,parts.filter((v,i)=>i!==4).join('\n\n').length)
})
test('G04 rejects unsafe ranges, conflicting selection and invalid budgets',()=>{
 for(const budget of ['0','1.2',-1,Infinity,'1e2',1e24,'abc'])assert.throws(()=>planSections(['a'],{budget}))
 for(const opt of [{skip:[2]},{done:[-1]},{pins:[0],skip:[0]}])assert.throws(()=>planSections(['a'],opt))
})
test('G04 six diagnostic stages only release counters and fixed capacity status',()=>{
 for(const stage of ['collecting','error','timeout','empty','available','unavailable']){
  const materials={over:true,checked:true,tokens:29,limit:27,selected:2,characters:10,waiting:1,units:30,query:'PRIVATE_WORD',key:'PRIVATE_KEY'}
  const flow={stage,genesis:{stage,materials}}
  const report=safeRuntimeInspection({workshop:{stage,flow}})
  assert.deepEqual(report.genesisMaterials,{stage,code:'GENESIS_INPUT_LIMIT',checked:true,tokens:29,limit:27,selected:2,characters:10,waiting:1,units:30})
  assert(!JSON.stringify(report).includes('PRIVATE'))
 }
})
