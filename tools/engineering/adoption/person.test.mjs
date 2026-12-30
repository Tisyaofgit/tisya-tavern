import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sample,api,D,E,scope,step} from './planner-fixture.mjs'
import {planPeople,livePeople} from './person.mjs'
import {previewObjects} from '../identity/operations.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'

const review={code:'ADOPTION_REVIEW'},stale={code:'ADOPTION_STALE'},denied={code:'ADOPTION_DENIED'}
function fixture(){
 const f=sample()
 const base={api,owner:'local',scope,current:()=>true,principal:'editor',token:'head'}
 const options={...base,state:f.rt.data,access:f.access}
 const access={...f.access,grant:()=>true}
 const build=(steps=[step],args={})=>planPeople({...options,...args},steps)
 const pin=async()=>({token:base.token,snapshot:{state:f.rt.data,revision:1},detached:()=>false})
 const preview=(s=step)=>previewObjects({...base,pin,access:()=>access},{intentRef:'work',steps:[s]})
 return {...f,build,preview,access,base}
}

test('same edition is a no-op, local-only edits survive and source-only fields update individually',()=>{
 const f=fixture()
 f.rt.set([D,f.id,'voice',[]],'沉默')
 const one=f.plan(2,{name:'青洲',voice:'低声'})
 assert.equal(one.changes.length,0)
 assert.deepEqual(one.review.items[0].outcomes,{name:'same',voice:'local'})
 const two=f.plan(3,{name:'白洲',voice:'低声'})
 assert.deepEqual(two.changes[0].values,{name:'白洲'})
 f.seed(two)
 assert.equal(f.rt.record(D,f.id).values.voice,'沉默')
 assert.throws(()=>f.plan(3,{name:'白洲',voice:'其他'}),stale)
 assert.throws(()=>f.plan(1,{name:'青洲'}),stale)
 assert.equal(f.plan(4,{name:'白洲',voice:'低声'}).changes.length,0)
})

test('simultaneous identical edits advance only the field proof, without duplicating prose in metadata',()=>{
 const f=fixture()
 f.rt.set([D,f.id,'voice',[]],'春风')
 const one=f.plan(2,{name:'青洲',voice:'春风'})
 assert.equal(one.review.items[0].outcomes.voice,'agreed')
 assert.deepEqual(one.changes[0].values,{})
 assert.doesNotMatch(JSON.stringify(one.changes[0].metadata),/春风|低声|青洲/)
 f.seed(one)
 assert.equal(f.plan(2,{name:'青洲',voice:'春风'}).changes.length,0)
})

test('a disputed field stops a batch. A decision covers this field and only this owner, version and source',async()=>{
 const f=fixture()
 f.rt.set([D,f.id,'voice',[]],'当地')
 f.select(2,{name:'青洲',voice:'来源'})
 const blocked=f.build([{...step,copy:'second'},step])
 assert.equal(blocked.blocked,true)
 assert.deepEqual(blocked.changes,[])
 const pending=await f.preview()
 assert.equal(pending.status,'review')
 assert.equal(pending.unit,undefined)
 assert.doesNotMatch(JSON.stringify(pending),/当地|来源|青洲/)
 const detail=await pending.compare(0)
 assert.deepEqual(detail,[{key:'voice',result:'conflict',local:'当地',source:'来源'}])
 detail[0].local='修改预览'
 assert.equal((await pending.compare(0))[0].local,'当地')
 const {proof}=pending.review.items[0]
 const request={...step,decision:{proof,fields:{voice:'source'}}}
 for(const args of [{token:'other'},{owner:'elsewhere'},{principal:'someone'}])
  assert.throws(()=>f.build([request],args),stale)
 assert.throws(()=>f.build([{...step,decision:{proof,fields:{name:'source'}}}]),review)
 const selected=f.build([request])
 assert.deepEqual(selected.changes[0].values,{voice:'来源'})
 const keep=f.build([{...step,decision:{proof,fields:{voice:'local'}}}])
 assert.deepEqual(keep.changes[0].values,{})
 f.seed(keep)
 assert.equal(f.rt.record(D,f.id).values.voice,'当地')
 assert.equal(f.build().changes.length,0)
 f.select(3,{name:'青洲',voice:'新版'})
 await assert.rejects(pending.compare(0),stale)
 assert.throws(()=>f.build([request]),stale)
})

test('omitted, explicit clear, formula, unknown and restricted fields are different cases',()=>{
 const f=fixture()
 assert.deepEqual(f.plan(2,{name:'青洲'}).changes,[])
 assert.throws(()=>f.plan(2,{name:'青洲',voice:null}),denied)
 const access={...f.access,clear:()=>true}
 const cleared=f.build([step],{access})
 assert.deepEqual(cleared.changes[0].states,{voice:'cleared'})
 assert.deepEqual(cleared.changes[0].values,{voice:null})
 assert.equal(livePeople({...access,clear:()=>false},cleared.leases),false)
 f.seed(cleared)
 assert.equal(f.rt.record(D,f.id).states.voice,'cleared')
 assert.equal(f.build([step],{access}).changes.length,0)
 for(const values of [{name:null},{name:'青洲',voice:'?'},{name:'青洲',life_stage:'幼年'},
  {name:'青洲',true_name:'CANARY'},{name:'青洲',public_identity:'CANARY'},{name:'青洲',voice:'!'}])
  assert.throws(()=>f.plan(3,values),review)
 f.rt.record(D,f.id).formulas.voice='assigned'
 assert.throws(()=>f.plan(3,{name:'青洲',voice:'高声'}),review)
})

test('the same source read is shared across explicit copies. A duplicate request cannot create another person',()=>{
 const f=fixture()
 f.select(1,{name:'青洲',voice:'低声'})
 let reads=0
 const access={...f.access,profile:()=>{reads++;return f.access.profile()}}
 const copy={...step,copy:'other'}
 const extra=f.build([step,copy],{access})
 assert.equal(reads,1)
 assert.deepEqual(extra.review.items.map(i=>i.action),['reuse','create'])
 assert.equal(extra.changes.length,3)
 f.seed(extra)
 assert.equal(f.build([step,copy]).changes.length,0)
 assert.equal(Object.keys(f.rt.rows(D)).length,2)
 assert.equal(Object.keys(f.rt.rows(E)).length,2)
 assert.throws(()=>f.build([step,step]),review)
 assert.throws(()=>f.build([{...copy,copy:''}]),review)
 assert.throws(()=>f.build([{...step,fields:{name:'伪造'}}]),review)
})

test('a prior native shared import, an unavailable target, missing coverage and a forged copy are not proof',async()=>{
 const f=fixture()
 const access={...f.access,coverage:()=>false}
 assert.throws(()=>f.build([step],{access}),denied)
 assert.throws(()=>f.build([step],{access:{...f.access,target:()=>false}}),denied)
 f.access.grant=(_,s)=>!s.copy
 await assert.rejects(f.preview({...step,copy:'manual'}),{code:'IDENTITY_DENIED'})
 f.rt.newRecord(D,{name:'青洲'},api.SHARED_CHARACTER_PREFIX+step.sourceKey)
 assert.throws(()=>f.build([{...step,copy:'another'}]),review)
 const g=fixture()
 g.rt.record(D,g.id).values.entity_ref='other'
 g.rt.record(D,g.id).states.entity_ref='known'
 assert.throws(()=>g.build(),review)
})

test('current source proof and target access are required even to compare, review objects hold no source text',async()=>{
 const f=fixture()
 f.select(2,{name:'青洲',voice:'CANARY'})
 const proposal=await f.preview()
 assert.equal(proposal.status,'ready')
 assert.doesNotMatch(JSON.stringify(proposal),/CANARY/)
 f.access.target=()=>false
 await assert.rejects(proposal.compare(0),denied)
 f.access.target=()=>true
 f.access.live=()=>false
 await assert.rejects(proposal.compare(0),denied)
})

test('unified inspection whitelists intake checks, handles stale reads, timeout and unavailable probes',async()=>{
 const {collectInspectionReport,safeDataInspection}=await import(pathToFileURL(resolve(process.env.TISYA_PRODUCT,'inspection-report.js')))
 let live=true,obtain=()=>null
 const inspect=async(raw,timeout=500)=>{
  const readData=diagnosticReader({safeDataInspection,obtain,current:()=>live,options:{},api,
   adoptions:{report:()=>raw}})
  const data=(await collectInspectionReport({readData,timeout})).data
  assert.doesNotMatch(JSON.stringify(data),/CANARY|青洲|sourceKey/)
  return data
 }
 for(const [checks,errors,status] of [[0,0,'empty'],[1,0,'available'],[3,1,'error'],[1,3,'error']]){
  const result=await inspect({checks,errors,private:'CANARY',sourceKey:'青洲'})
  assert.equal(result.report.adoptions.status,status)
 }
 assert.equal((await inspect(null)).report.adoptions.status,'unavailable')
 const deferred=Promise.withResolvers()
 obtain=()=>deferred.promise
 assert.equal((await inspect(null,5)).status,'timeout')
 deferred.resolve(null)
 obtain=()=>{live=false;return null}
 assert.equal((await inspect(null)).report.adoptions,undefined)
})
