// One synthetic night shift. The host owns the baseline, authorized tool
// bindings and a single in-memory commit. Tasks never write the world.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {provide} from '../base/base.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from './dispatcher.mjs'

const root=resolve(process.argv[2])
const {combineTruth}=await import(pathToFileURL(resolve(root,'engine/condition-engine.mjs')))
const {Timeline}=await import(pathToFileURL(resolve(root,'engine/timeline.mjs')))
const workspace=createWorkspace({signal:new AbortController().signal,allowed:()=>false,
 load:()=>assert.fail('No repeat reads of shift parameters')})
const d=createDispatcher({workspace,owners:['RULE','FORM'],
 allow:(owner,id,p)=>p==='fuel-label'||owner==='RULE'&&p==='night-shift'})
const query={kind:'query',version:1,scope:'story',inputs:['units'],returns:['text'],
 permissions:['fuel-label'],reads:[],writes:[],receipt:'none',onDisable:'release',checks:['oil-label']}
const format=d.pure({...query,id:'form.fuel.format',owner:'FORM'},
 ({units})=>({text:units+(units===1?' unit':' units')}))
const readers=['stock','inspect'].map(id=>provide({...query,id:'rule.'+id+'.label',owner:'RULE',
 dependsOn:{'form.fuel.format':1}},({use,input})=>use['form.fuel.format'](input)))
const [stockLabel,inspectLabel]=readers.map(unit=>units=>d.call(unit.spec.id,{units}))

const flag={owner:'RULE',check:v=>typeof v==='boolean'}
const parameters={oil:{owner:'RULE',check:Number.isSafeInteger},lit:flag,spare:flag,fog:flag}
const before={oil:4,lit:false,spare:false,fog:false}
const trace={kind:'trace',code:'SHIFT_STARTED',count:1}
const checked={kind:'check',code:'OIL_OK',count:1}
const warning={kind:'error',code:'SPARE_OFFLINE',count:1}
const history={kind:'history',code:'OIL_USED',count:1}
const starts=[],ends=[]
let active=0,peak=0,opens=0,commits=0,emitted=0
const release=Promise.withResolvers()
const night=({input})=>input.night
function task(id,priority,needs,reads,writes,when,run){
 return {id,priority,needs,reads,writes,when,owner:'RULE',async run(ctx){
  starts.push(id)
  peak=Math.max(peak,++active)
  assert.equal(commits,0)
  assert.equal(ctx.signal.aborted,false)
  const result=await run(ctx)
  emitted+=result.records?.length??0
  ends.push(id)
  active--
  return result
 }}
}
// Declaration order deliberately disagrees with the schedule. The spare
// inspection stays open until handover starts, so a wave barrier would stall.
const tasks=[
 task('handover',10,[],[],[],night,()=>{
  assert.ok(ends.includes('light'))
  release.resolve()
  return {output:'recorded'}
 }),
 task('light',90,['stock'],['lit'],['lit'],({values,input})=>
  combineTruth('all',[input.night,!values.lit]),({upstream})=>{
  assert.deepEqual(upstream.stock,{issued:1})
  assert.deepEqual(ends,['stock'])
  return {changes:{lit:true}}
 }),
 task('inspect',20,[],['spare'],[],night,async({values,input})=>{
  assert.deepEqual(await inspectLabel(input.units),{text:'1 unit'})
  await release.promise
  return {records:values.spare?[checked]:[checked,warning]}
 }),
 task('stock',30,[],['oil'],['oil'],({values,input})=>
  combineTruth('all',[input.night,input.units>0,values.oil>=input.units]),async({values,input})=>{
  assert.deepEqual(await stockLabel(input.units),{text:'1 unit'})
  return {output:{issued:input.units},changes:{oil:values.oil-input.units},
   records:[history,checked,trace]}
 }),
 task('fog',100,[],['fog'],[],({values,input})=>
  combineTruth('all',[input.night,values.fog]),()=>assert.fail('Clear night'))
]
const byCode=(a,b)=>a.code.localeCompare(b.code)
async function open({intentRef,input,keys}){
 opens++
 assert.equal(intentRef,'night-a')
 assert.deepEqual(input,{night:true,units:1})
 assert.deepEqual([...keys].sort(),Object.keys(before).sort())
 return {values:structuredClone(before),async commit({changes,records}){
  commits++
  assert.equal(active,0)
  assert.equal(ends.length,4)
  assert.deepEqual(changes,{oil:3,lit:true})
  assert.deepEqual([...records].sort(byCode),[history,checked,warning].sort(byCode))
  return {revision:1,values:{...before,...changes},records}
 }}
}
const shift=d.action({
 id:'rule.shift.start',owner:'RULE',kind:'command',version:1,scope:'story',
 inputs:['intentRef','night','units'],returns:['receipt'],permissions:['night-shift'],
 reads:Object.keys(parameters),writes:['oil','lit'],receipt:'shift-complete',
 onDisable:'release',checks:['one-commit']
},{Timeline,parameters,tasks,open,limit:2})
await d.preview([format,...readers,shift]).apply()
const {receipt:result}=await d.call(shift.spec.id,{intentRef:'night-a',night:true,units:1})
assert.equal(opens,1)
assert.equal(commits,1)
assert.equal(result.revision,1)
assert.equal(peak,2)
assert.deepEqual(starts,['stock','inspect','light','handover'])
assert.equal(emitted,5)
const {requests,started,joined,reused}=d.report()
assert.equal(requests,2)
assert.equal(started,1)
assert.equal(joined+reused,1)
assert.equal(workspace.report().loads,0)
await d.dispose()
workspace.dispose()
console.log(JSON.stringify({opens,commits,limit:2,peak,
 tasks:tasks.map(({id,priority,needs})=>({id,priority,needs})),starts,ends,
 skipped:tasks.filter(t=>!starts.includes(t.id)).map(t=>t.id),before,after:result.values,
 tool:{requests,started,joined,reused},emitted,records:result.records}))
