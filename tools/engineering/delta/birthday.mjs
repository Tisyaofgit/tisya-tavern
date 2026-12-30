// One display exercise. It answers "what is true now?" and grants no rewards.
// The lighthouse, training, numeric examples and eligibility are fixture data.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {calendarFixture} from './calendar.mjs'
import {createGraph} from './graph.mjs'

const root=resolve(process.argv[2])
const load=name=>import(pathToFileURL(resolve(root,'engine',name+'.mjs')))
const {Timeline}=await load('timeline')
const {combineTruth}=await load('condition-engine')
const {calendarFromTick}=await load('mechanical_runtime')
const {calendar,tick,phaseOf,resolveAge}=await calendarFixture(root)
const day=(year,month,day)=>({year,month,day})
const born=day(108,4,2),opening=day(126,4,1)
const fields=['age','stage','maxStamina','title','skill','scene']
const alpha=[6,18,65],beta=[12,60,240]
const defaultSources={tick:tick(opening),calendar,birth:born,species:'alpha',alpha,beta,
 trained:true,baseStamina:90,lightOn:true,raw:'原卡时期的描述'}
const date=(c,t)=>calendarFromTick(c,t,'day')
function anniversary(key,birthKey,stats){
 return {key,needs:[birthKey,'calendar','tick'],timed:true,compute:s=>{
  stats.calls++
  const {age,next}=resolveAge(s.calendar,s[birthKey],date(s.calendar,s.tick))
  return {value:age,at:next}
 }}
}
const grown=phase=>phase===null?null:['成年期','老年期'].includes(phase)
function build(overrides={},extra=0){
 const stats={calls:0}
 const sources={...defaultSources,...overrides}
 const rules=[
  anniversary('age','birth',stats),
  {key:'stage',needs:['age','species','alpha','beta'],compute:s=>{
   const id=s.species
   return ['alpha','beta'].includes(id)?phaseOf(s.age,s[id]):null
  }},
  {key:'maxStamina',needs:['stage','baseStamina'],compute:s=>
    s.stage===null?null:s.baseStamina+(grown(s.stage)?10:0)},
  {key:'title',needs:['stage','trained'],compute:s=>
    s.stage===null?null:grown(s.stage)&&s.trained?'守灯人':'见习守灯人'},
  {key:'skill',needs:['stage','trained','maxStamina'],compute:s=>
    combineTruth('all',[grown(s.stage),s.trained,s.maxStamina===null?null:s.maxStamina>=100])},
  {key:'scene',needs:['lightOn','skill'],compute:s=>combineTruth('all',[s.lightOn,s.skill])}
 ]
 for(let i=0;i<extra;i++){
  const b='other.'+i+'.birth'
  sources[b]=day(105+i%10,9,1)
  rules.push(anniversary('other.'+i+'.age',b,stats))
 }
 const graph=createGraph({sources,rules,timing:{clock:'tick',Timeline}})
 const notices=[]
 for(const [id,keys] of Object.entries({
  card:fields,ageBadge:['age'],training:['maxStamina','skill'],dialogue:['title'],hook:['scene']
 }))graph.subscribe(keys,event=>notices.push({id,fields:[...event.changed]}))
 const snapshot=()=>Object.fromEntries(fields.map(k=>[k,graph.read(k)]))
 const step=patch=>{
  const before=stats.calls
  notices.length=0
  const p=graph.plan(patch)
  assert.equal(notices.length,0)
  assert.equal(new Set(p.evaluated).size,p.evaluated.length)
  graph.accept(p)
  assert.equal(graph.report().deliveryErrors,0)
  assert.equal(notices.length,new Set(notices.map(x=>x.id)).size)
  const changed=p.changed.filter(k=>fields.includes(k))
  return {snapshot:snapshot(),evaluated:p.evaluated,changed,wakeups:p.wakeups,
   ageCalls:stats.calls-before,notices:[...notices]}
 }
 return {graph,snapshot,step,stats}
}
const world=build()
const before=world.snapshot()
assert.deepEqual(before,{age:{state:'known',value:17,unit:'岁'},stage:'成长期',
 maxStamina:90,title:'见习守灯人',skill:false,scene:false})
assert.equal(world.graph.next(),tick(day(126,4,2)))
const birthday=world.step({tick:world.graph.next()})
assert.deepEqual(birthday.snapshot,{age:{state:'known',value:18,unit:'岁'},stage:'成年期',
 maxStamina:100,title:'守灯人',skill:true,scene:true})
assert.equal(birthday.ageCalls,1)
assert.deepEqual(new Set(birthday.changed),new Set(fields))
assert.equal(birthday.notices.length,5)
assert.equal(world.graph.next(),tick(day(127,4,2)))
const redraw=world.step({tick:world.graph.read('tick')})
const tomorrow=world.step({tick:tick(day(126,4,3))})
for(const x of [redraw,tomorrow]){
 assert.deepEqual(x.evaluated,[])
 assert.deepEqual(x.notices,[])
}
const nineteen=world.step({tick:world.graph.next()})
assert.deepEqual(nineteen.evaluated,['age','stage'])
assert.deepEqual(nineteen.changed,['age'])
assert.deepEqual(nineteen.notices.map(n=>n.id),['card','ageBadge'])
const switchType=world.step({species:'beta'})
assert.equal(switchType.snapshot.stage,'成长期')
assert.equal(switchType.ageCalls,0)
const former=world.step({alpha:[6,20,65]})
assert.deepEqual(former.evaluated,[])
const raise=world.step({beta:[12,70,240]})
assert.deepEqual(raise.evaluated,['stage'])
assert.deepEqual(raise.notices,[])
const threshold=world.step({beta:[12,19,240]})
assert.equal(threshold.snapshot.stage,'成年期')
assert.equal(threshold.ageCalls,0)
assert.equal(world.graph.read('raw'),defaultSources.raw)
assert.throws(()=>world.graph.plan({age:20}),{code:'DELTA_READ_ONLY'})
assert.throws(()=>world.graph.plan({tick:0}),{code:'DELTA_TIME'})

// Changing which day to wake must be accepted even if the age is still 17.
const revised=build()
const correction=revised.step({birth:day(108,4,5)})
assert.equal(correction.ageCalls,1)
assert.deepEqual(correction.changed,[])
assert.deepEqual(correction.notices,[])
assert.equal(revised.graph.next(),tick(day(126,4,5)))
const oldDate=revised.step({tick:tick(day(126,4,2))})
assert.deepEqual(oldDate.evaluated,[])
assert.deepEqual(revised.step({tick:revised.graph.next()}).snapshot,birthday.snapshot)

// A preview, rejected time change or superseded plan must not move the alarm.
const guarded=build()
const activeTick=guarded.graph.next()
const abandoned=guarded.graph.plan({tick:activeTick})
assert.equal(abandoned.wakeups,1)
assert.equal(guarded.graph.next(),activeTick)
assert.deepEqual(guarded.snapshot(),before)
guarded.step({birth:day(108,4,5)})
assert.throws(()=>guarded.graph.accept(abandoned),{code:'DELTA_STALE'})
assert.equal(guarded.graph.next(),tick(day(126,4,5)))
const prior=guarded.graph.next()
assert.throws(()=>guarded.graph.plan({tick:-1}),{code:'DELTA_TIME'})
assert.equal(guarded.graph.next(),prior)
guarded.step({birth:null})
assert.equal(guarded.graph.next(),null)
assert.equal(guarded.snapshot().stage,null)
assert.equal(guarded.step({birth:born}).ageCalls,1)
assert.equal(guarded.graph.next(),activeTick)

// An observer who can only see a stage gets no implied birthday when that
// stage does not change. The callback receives keys, never input dates.
let visible=true
const narrowed=build(),seen=[]
narrowed.graph.subscribe(['stage'],event=>seen.push(event),()=>visible)
narrowed.step({tick:narrowed.graph.next()})
narrowed.step({tick:narrowed.graph.next()})
visible=false
narrowed.step({species:'beta'})
assert.deepEqual(seen,[{changed:['stage']}])

// Several changed inputs converge at one rule. Publish only the final state.
const changedTogether=build().step({tick:tick(day(126,4,2)),trained:false,species:'beta'})
assert.equal(changedTogether.ageCalls,1)
assert.deepEqual(changedTogether.changed,['age'])
assert.equal(changedTogether.snapshot.scene,false)
const incomplete=build({birth:{year:108}})
assert.equal(incomplete.snapshot().age.state,'range')
assert.equal(incomplete.snapshot().stage,null)
assert.equal(incomplete.snapshot().skill,null)
assert.equal(incomplete.snapshot().scene,null)
assert.equal(incomplete.step({species:'beta'}).snapshot.stage,'成长期')
assert.equal(build({birth:null}).snapshot().age.state,'unknown')
assert.equal(build({birth:day(130,1,2)}).snapshot().age.state,'unborn')

// The overview can jump straight to a date. An event consumer would stop at
// every boundary. Compare final values and keep both boundary dates distinct.
const target=tick(day(128,4,1))
const direct=build().step({tick:target})
const boundaries=build(),visited=[]
while(boundaries.graph.next()!==null&&boundaries.graph.next()<=target){
 const at=boundaries.graph.next()
 visited.push(at)
 boundaries.step({tick:at})
}
assert.deepEqual(visited,[tick(day(126,4,2)),tick(day(127,4,2))])
assert.deepEqual(boundaries.step({tick:target}).snapshot,direct.snapshot)
assert.equal(direct.ageCalls,1)

// 1,000 live age fields. Initialization cost is recorded separately.
const large=build({},999)
const initialized=large.stats.calls
const at=large.graph.next()
const oneDue=large.step({tick:at})
const nextDay=large.step({tick:at+1})
assert.deepEqual([initialized,oneDue.wakeups,oneDue.ageCalls,nextDay.ageCalls],[1000,1,1,0])
assert.equal(large.graph.report().scheduled,1000)
large.graph.dispose()
assert.equal(large.graph.report().scheduled,0)
console.log(JSON.stringify({before,birthday,tomorrow,nineteen,switchType,former,raise,threshold,
 correction,oldDate,changedTogether,visited:visited.length,scale:{initialized,due:oneDue.ageCalls,next:nextDay.ageCalls}}))
