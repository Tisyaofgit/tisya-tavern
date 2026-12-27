import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {genesisForms} from '../engine/genesis-forms.mjs'
import {newDraft,registerSheet,revise,review,confirmCore,archive,setPartEnabled} from '../engine/atelier/genesis.mjs'
import {portrayalSources,comparePortrayal} from '../engine/atelier/genesis-portrayal.mjs'
import {createGenesisAI} from '../engine/genesis-ai.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

const {forms}=genesisForms({schema:Object.fromEntries(catalog.tables.map(t=>[t.id,t]))})
const slots=['主控','同行一','同行二','同行三']
function draft(v){
 const d=registerSheet(newDraft(),forms)
 for(const k of ['plan','tags','unique','anchor','trial'])revise(d,k,'PRIVATE_'+k+v)
 confirmCore(d)
 for(const [k,val] of Object.entries({name:'同名',judgment_method:'证据'+v,diction:'词'+v,narrative_perspective:'所见'+v,current_thought:'NEVER_THOUGHT',true_name:'NEVER_NAME'})){
  revise(d,k,val);review(d,k,'pass')
 }
 return d
}
const book=()=>({active:'P01',drafts:{P01:draft(1),'P01.1':draft(2),G05:newDraft('G05')},library:[]})
const compare=(b,ids=['P01','P01.1'])=>comparePortrayal(portrayalSources(b,slots),ids,forms)
const exposed=r=>JSON.stringify(r.sections)
test('G05 active lead fields and trial only, NFC and whitespace matches stay within one original column',()=>{
 const b=book()
 b.drafts.P01.cells.diction.value='e\u0301   词'
 b.drafts['P01.1'].cells.diction.value='é\n词'
 b.drafts['P01.1'].cells.judgment_method.value='所见1'
 b.drafts.P01.cells.diction.history=[{value:'NEVER_HISTORY'}]
 b.drafts.P01.cells.diction.note='NEVER_NOTE'
 b.drafts.P01.cells['cast.2.diction']={status:'pass',value:'NEVER_OTHER'}
 const before=structuredClone(b),r=compare(b)
 assert.deepEqual(r.stats,{subjects:2,filled:8,paired:4,echoes:1})
 assert.match(exposed(r),/PRIVATE_trial2/)
 assert.doesNotMatch(JSON.stringify(r),/NEVER|PRIVATE_anchor/)
 assert.deepEqual(b,before)
})
test('G05 omission, disabled parts, single speaker, reinstatement and draft status',()=>{
 const b=book(),d=b.drafts.P01
 setPartEnabled(d,'P06',false)
 assert.doesNotMatch(exposed(compare(b)),/词1/)
 assert.equal(compare(b).stats.paired,3)
 setPartEnabled(d,'P06',true)
 assert.match(exposed(compare(b)),/词1/)
 review(d,'diction','omit')
 assert.doesNotMatch(exposed(compare(b)),/词1/)
 review(d,'diction','draft');revise(d,'diction','新句')
 const r=compare(b,['P01',''])
 assert.equal(r.stats.subjects,1);assert.equal(r.stats.paired,0)
 assert.match(exposed(r),/新句/)
 assert.doesNotMatch(exposed(r),/PRIVATE_trial2/)
})
test('G05 picks by slot and edition rather than title, rejects stale or duplicate ids, no unselected reads',()=>{
 const b=book(),d=b.drafts.P01
 const first=archive(d,b.library,true);archive(b.drafts['P01.1'],b.library,true)
 const extra=archive(b.drafts['P01.1'],b.library,true)
 Object.defineProperty(extra,'fields',{get(){throw Error('untouched')}})
 first.fields.push({key:'choice_cost',column:'choice_cost',table:'T_CHAR_DOSSIER',record:2})
 first.values.choice_cost='NEVER_CAST'
 assert.deepEqual(portrayalSources(b,slots).map(x=>x.id),['P01','P01.1','edition.V1','edition.V2','edition.V3'])
 const r=compare(b,['edition.V1','edition.V2'])
 assert.equal(r.stats.paired,4);assert.equal(r.stats.echoes,0)
 assert.doesNotMatch(exposed(r),/NEVER/)
 assert.equal(compare(b,['P01','edition.V1']).stats.echoes,4)
 for(const pair of [['P01','P01'],['P01','G05'],['P01','edition.V7'],['__proto__','']])assert.throws(()=>compare(b,pair))
})
test('G05 preference labels use current world overrides and common defaults without reading custom text',()=>{
 const cfg={playDefaults:{choices:{N03:'N03-F',N02:'N02-C'}},story:{play:{choices:{N03:'N03-C',N08:'custom:PRIVATE'}}}}
 let live=true,n=0
 const api=createGenesisAI({current:()=>live,preferences:()=>{n++;return cfg}})
 assert.equal(n,0)
 const display=JSON.stringify(api.portrayalPreferences())
 assert.match(display,/多人物轮换/);assert.match(display,/第二人称/);assert.match(display,/自定义选项/);assert(!display.includes('PRIVATE'))
 delete cfg.story.play.choices.N03
 assert.match(JSON.stringify(api.portrayalPreferences()),/纯外部/)
 live=false;assert.deepEqual(api.portrayalPreferences(),[]);assert.equal(n,2)
 assert.deepEqual(createGenesisAI({current:()=>true,preferences:()=>{throw Error('PRIVATE')}}).portrayalPreferences(),[])
})
test('G05 diagnostic release is counts and fixed codes only for six states',()=>{
 for(const stage of ['collecting','error','timeout','empty','available','unavailable']){
  const portrayal={subjects:2,filled:12,paired:6,echoes:2,label:'PRIVATE',source:'PRIVATE'}
  const workshop={stage,flow:{stage,genesis:{stage,portrayal}}}
  const r=safeRuntimeInspection({workshop})
  assert.deepEqual(r.genesisPortrayal,{stage,subjects:2,filled:12,paired:6,echoes:2,code:'GENESIS_PORTRAYAL_ECHO'})
  assert(!JSON.stringify(r).includes('PRIVATE'))
 }
})
