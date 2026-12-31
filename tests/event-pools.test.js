import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {createTagRegistry,compileTagProjection} from '../engine/tag-system.mjs'
import {compilePools,poolDiagnostics} from '../engine/event-pools.mjs'
import {compileActivities} from '../engine/activity-pools.mjs'
import {projectJourneyOffstage} from '../engine/journey-projection.mjs'
import {registerActors} from '../engine/actor-registry.mjs'
import {initialPersona,applyPersonaEvent} from '../engine/persona.mjs'
import {registerCalculations} from '../engine/factor-registry.mjs'
const registry=createTagRegistry([{manifest:{name:'tests',version:'1',namespace:'demo',package:'tests',schema_version:'1'},enabled:true,poles:[],axes:[],chains:[],techniques:[],corpora:[],tags:['local','cold','meal','learn','feast','ann','meter'].map(id=>({id:'demo.'+id,label:id}))}])
const actors={attributes:{},skills:{},resources:{energy:{title:'energy',start:10,max:20}},statuses:{}}
const actor=registerActors(actors,['one']).one
const rules={id:'world',pools:[{id:'weather',title:'rain',mode:'weighted',tags:['demo.local'],items:[
 {id:'clear',title:'canary',weight:3,cooldown:10},{id:'rain',title:'wet',weight:7,dailyCap:1},{id:'frost',title:'ice',when:{tag:'demo.cold',min:1}}]},
 {id:'life',title:'grow',tags:['demo.local','demo.cold'],match:'all',mode:'list',items:[{id:'bulb',title:'plants',window:[540,960],minutes:9,costs:{energy:4},priority:4},{id:'berry',title:'berry',priority:1}]}]}
function engine(){
 const e=new Runtime();e.data.runtime.calendar={hour:15,minute:51}
 e.data.runtime.scope={session_ref:'session',world_ref:'world',branch_ref:'branch'};return e
}
const facts=(e,cold=0)=>({now:e.clock().ordinal(),minute:e.clock().ordinal()%1440,tag:{'demo.local':1,'demo.cold':cold},resource:{energy:10}})
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const source=compilePools(rules,{registry,actors})
test('unknown tags, bad windows, duplicate id, negative weights and effects are refused',()=>{
 for(const extra of [{id:'rain'},{when:{tag:'demo.missing',min:1}},{window:[7,7]},{weight:-1},{effects:[]},{costs:{missing:1}}]){
  const d=structuredClone(rules);Object.assign(d.pools[0].items[0],extra)
  assert.throws(()=>compilePools(d,{registry,actors}))
 }
})
test('indexed tag match, exact finish, insufficient stock and unknowns',()=>{
 const e=engine(),f=facts(e,1),scan=patch=>source.evaluate({...f,...patch})
 assert.equal(scan({}).eligible.length,5)
 assert.equal(scan({tag:{}}).eligible.length,0)
 assert.equal(scan({minute:952}).blocked[0].code,'POOL_TIME')
 assert.equal(scan({resource:{}}).blocked[0].code,'POOL_RESOURCE')
 assert.equal(scan({freeUntil:f.now+8}).eligible.length,4)
 assert.equal(scan({tag:{'demo.local':1}}).blocked[0].code,'POOL_UNKNOWN')
})
test('preview is read only, seeded sample without replacement and exact replay',()=>{
 const e=engine(),api=source.install(e,{observe:()=>facts(e)})
 const before=JSON.stringify(e.data),args={owner:'region',only:'weather',operation:'once',limit:8,stamp:api.preview('region','weather').stamp}
 assert.equal(JSON.stringify(e.data),before)
 const picks=ok(api.draw(args));assert.equal(picks.rolls[0].sum,10);assert.equal(new Set(picks.picks.map(x=>x.key)).size,2)
 const old=JSON.stringify(e.data)
 assert.equal(api.draw(args).status,'REPLAY');assert.equal(JSON.stringify(e.data),old)
 const copy=new Runtime(JSON.parse(before))
 assert.deepEqual(ok(source.install(copy,{observe:()=>facts(copy)}).draw(args)),picks)
 assert.equal(api.preview('region').eligible.length,0)
 assert.equal(api.preview('elsewhere').eligible.length,2)
 ok(e.transaction('time',{},()=>e.tick(10)))
 assert.equal(api.preview('region').eligible.length,1)
 ok(e.transaction('day',{},()=>e.tick(1440)))
 assert.equal(api.preview('region').eligible.length,2)
})
test('a declined host write rolls back dice, counts and effects',()=>{
 const e=engine(),a=source.install(e,{observe:()=>facts(e),onPick:()=>{e.tick(2);return false}})
 const before=e.clock().ordinal(),r=a.draw({owner:'west',only:'weather',operation:'roll'})
 assert.equal(r.error.code,'POOL_APPLY');assert.equal(e.clock().ordinal(),before)
 assert.equal(e.data.runtime.rng_state,undefined);assert.equal(poolDiagnostics(e.data).counters,0)
})
test('list mode consumes no random state, stale or cross-scope drawing refused',()=>{
 const e=engine(),a=source.install(e,{observe:()=>facts(e,1)}),arg={owner:'west',operation:'pick',only:'life',stamp:a.preview('west','life').stamp}
 assert.equal(ok(a.draw(arg)).picks[0].key,'bulb');assert.equal(e.data.runtime.rng_state,undefined)
 assert.equal(a.draw({...arg,operation:'again'}).error.code,'POOL_STALE')
 e.data.runtime.scope.world_ref='different'
 assert.throws(()=>a.preview('west'),{code:'POOL_SCOPE'})
})
test('overnight daily cap belongs to opening day',()=>{
 const d=structuredClone(rules);Object.assign(d.pools[0].items[0],{window:[1200,90],dailyCap:1})
 const a=compilePools(d,{registry,actors}),tag={'demo.local':1}
 const r=a.evaluate({now:1490,minute:50,tag},{read:k=>k==='weather.clear'?{last:1400,dayStart:0,count:1}:null})
 assert.equal(r.blocked[0].code,'POOL_LIMIT')
})
test('formula registry controls availability and weighted dice',()=>{
 const definition={label:'air',unit:'units',min:0,max:100}
 const calculations=registerCalculations({attributes:{rain:definition},factors:{},formulas:{air:{...definition,expr:'rain',round:'down'}}},registry)
 const d=structuredClone(rules);d.pools[0].items[1].weightFormula='air'
 const a=compilePools(d,{registry,actors,calculations}),e=engine()
 assert.equal(a.evaluate({...facts(e),inputs:{rain:0}}).eligible.length,1)
 const x=a.install(e,{observe:()=>({...facts(e),inputs:{rain:10}})})
 assert.equal(ok(x.draw({owner:'west',only:'weather',operation:'rain'})).rolls[0].sum,13)
})
const triggers=[{kind:'persona',id:'meal',path:'instincts.食',tag:'demo.meal'},{kind:'persona',id:'learn',path:'desires.求知.light',tag:'demo.learn'},{kind:'festival',id:'feast',month:1,day:3,tag:'demo.feast'},{kind:'anniversary',id:'ann',owner:'one',month:1,day:3,tag:'demo.ann'},{kind:'gauge',id:'meter',path:'custom.meter',threshold:40,tag:'demo.meter'}]
function activity(){
 const e=engine()
 const rows={T_SYS_ENTITIES:'kind',T_CHAR_DOSSIER:'persona_dynamics',T_DYN_ENTITY_GAUGES:'entity_id field_key validity value'}
 for(const [k,f]of Object.entries(rows))e.registerTable(k,f.split(' ').map(key=>({key,type:key==='persona_dynamics'?'JSON':key==='value'?'NUMBER':'TEXT'})))
 for(const k of ['one','two']){e.newRecord('T_SYS_ENTITIES',{kind:'character'},k);e.newRecord('T_CHAR_DOSSIER',{persona_dynamics:initialPersona()},k)}
 e.newRecord('T_DYN_ENTITY_GAUGES',{entity_id:'one',field_key:'custom.meter',validity:'有效',value:50},'a')
 applyPersonaEvent(e,'one',{kind:'configure',id:'start',values:{'instincts.食':90,'desires.求知.shadow':100,'desires.求知.light':80}})
 const pools=triggers.map((t,i)=>({id:t.id,tags:[t.tag],title:t.id,mode:'best',items:[{id:'a',title:'canary',priority:5-i,costs:{energy:3},cooldown:30,minutes:5,...(i<2?{slot:t.id}:{})}]}))
 const a=compileActivities({id:'test',pools,triggers},{registry,actors}),data={actor:structuredClone(actor),calendar:{month:1,day:3},occasions:{feast:true,ann:true}}
 const api=a.install(e,{authorize:k=>['one','two'].includes(k),observe:()=>({...data,minute:100,tag:{'demo.ann':1,'demo.learn':1}}),onPick:()=>true,onResolve:()=>true})
 return {e,api,data}
}
test('persona daily, desire sides, gauge, local calendar and owner evidence stay separate',()=>{
 const {e,api,data}=activity(),list=who=>api.preview(who).eligible.map(i=>i.pool)
 assert.deepEqual(list('one'),['meal','feast','ann','meter']);assert.deepEqual(list('two'),['feast'])
 data.occasions.ann=false;assert(!list('one').includes('ann'))
 data.calendar.day=4;assert.deepEqual(list('two'),[])
 applyPersonaEvent(e,'one',{kind:'delta',id:'rise',deltas:{'desires.求知.light':6}});assert(list('one').includes('learn'))
})
test('one pending, decline releases, no cost on proposal, cooldown on resolution',()=>{
 const {e,api,data}=activity(),p=operation=>api.propose({owner:'one',operation})
 const first=ok(p('a'));assert.equal(first.picks[0].pool,'meal')
 assert.equal(p('b').error.code,'POOL_PENDING')
 ok(api.resolve({owner:'one',operation:'c',reservation:'a',status:'declined'}))
 assert.equal(ok(p('d')).picks[0].pool,'meal')
 data.actor.resources.energy=0
 assert.equal(api.resolve({owner:'one',operation:'e',reservation:'d',status:'finished'}).error.code,'POOL_CHANGED')
 data.actor.resources.energy=10
 ok(api.resolve({owner:'one',operation:'f',reservation:'d',status:'finished'}))
 assert.equal(api.pending('one'),null);assert.equal(api.preview('one').blocked[0].code,'POOL_COOLDOWN')
 assert.equal(data.actor.resources.energy,10)
 assert.equal(e.get('T_CHAR_DOSSIER#one.persona_dynamics').values['instincts.食'],90)
})
test('empty and damaged diagnostics reveal no payload',async()=>{
 const {e,api}=activity()
 assert.equal(poolDiagnostics({}).stage,'empty')
 assert.equal(poolDiagnostics({tables:{X_EVENT_POOL_LIBRARIES:{x:{}}}}).stage,'error')
 const before=JSON.stringify(e.data)
 assert.doesNotMatch(JSON.stringify(await api.readData()),/canary|meal|one|demo\./)
 assert.equal(JSON.stringify(e.data),before)
})
test('trigger changes keep a valid pending item, expire a lost prerequisite and offer the next candidate',()=>{
 const {api,data}=activity(),refresh=operation=>api.refresh({owner:'one',operation})
 assert.equal(ok(refresh('one')).picks.length,1)
 assert.equal(refresh('two').status,'PENDING')
 data.actor.resources.energy=0
 assert.equal(refresh('three').status,'EMPTY');assert.equal(api.pending('one'),null)
 data.actor.resources.energy=5
 assert.equal(ok(refresh('four')).picks[0].pool,'meal')
})
test('R03 a parent transaction and the native draw see the same usage, no separate ledger',()=>{
 const e=engine(),library=structuredClone(rules)
 library.pools[0].items[0].dailyCap=1
 const compiled=compilePools(library,{registry,actors})
 const start=e.clock().ordinal(),initial=JSON.stringify(e.data)
 const prepared=compiled.prepareWeighted(e.data,'region','weather',facts(e),(_,key)=>key==='clear')
 assert.deepEqual(prepared.bands,[{key:'clear',from:1,to:3}])
 assert.equal(JSON.stringify(e.data),initial)
 assert.throws(()=>prepared.settle(e),{code:'POOL_STALE'})
 assert.deepEqual(ok(e.transaction('parent',{},()=>prepared.settle(e))),{die:null,pick:'clear'})
 assert.equal(e.clock().ordinal(),start)
 const installed=compiled.install(e,{observe:()=>facts(e)})
 assert.deepEqual(installed.preview('region','weather').eligible.map(x=>x.key),['rain'])
 assert.equal(ok(installed.draw({owner:'region',operation:'later',only:'weather'})).picks[0].key,'rain')
 assert.equal(compiled.prepareWeighted(e.data,'region','weather',facts(e)),null)
 assert.equal(Object.keys(e.data.tables.X_EVENT_POOL_LIBRARIES).length,1)
 assert.equal(e.data.runtime.revision,2)
})
test('R03 a changed revision cannot consume a prepared pool, a different owner remains independent',()=>{
 const e=engine(),pending=source.prepareWeighted(e.data,'region','weather',facts(e))
 assert.deepEqual(pending.bands,[{key:'clear',from:1,to:3},{key:'rain',from:4,to:10}])
 const live=source.install(e,{observe:()=>facts(e)})
 const before=structuredClone(e.data.runtime.rng_state)
 assert.equal(e.transaction('tooLate',{},()=>pending.settle(e)).status,'FAILED')
 assert.deepEqual(e.data.runtime.rng_state,before)
 assert.equal(live.preview('region','weather').eligible.length,2)
 const only=source.prepareWeighted(e.data,'region','weather',facts(e),(_,k)=>k==='rain')
 ok(e.transaction('now',{},()=>only.settle(e)))
 assert.equal(live.preview('region','weather').eligible.length,1)
 assert.equal(live.preview('elsewhere','weather').eligible.length,2)
})

test('an event pool can narrow a registered tag by an authorized dimension profile',()=>{
 const reg=createTagRegistry([{manifest:{name:'harbor',version:'1',namespace:'demo',package:'weather',schema_version:'1'},
  enabled:true,poles:[],axes:[],chains:[],corpora:[],techniques:[],dimensions:[{id:'wind',label:'风速',min:0,max:40}],
  tags:[{id:'demo.pier',label:'渡口',profile:{风速:{max:8}}}]}]);
 assert.equal(compileTagProjection({registry:reg}).hits.length,0);
 assert.equal(reg.profiles.get('demo.pier').score({wind:8}),100);
 const pool=compilePools({id:'crossing',pools:[{id:'trip',title:'河面',mode:'list',tags:['demo.pier'],
  items:[{id:'boat',title:'渡船',when:{profile:'demo.pier',min:70}}]}]},{registry:reg});
 const run=dimension=>pool.evaluate({now:120,minute:120,tag:{'demo.pier':1},dimension});
 assert.equal(run({wind:8}).eligible.length,1);
 assert.equal(run({wind:9}).blocked[0].code,'POOL_CONDITION');
 assert.equal(run({}).blocked[0].code,'POOL_UNKNOWN');
});

test('event indexing, gate, ranking and formula input share a single canonical tag without changing the source',()=>{
 const id='relation.childhood',old='plot.childhood_sweethearts'
 const original={id:'shared',pools:[{id:'port',title:'旧港',mode:'list',match:'all',tags:[id,old,'幼驯染'],
  when:{tag:'青梅竹马',min:1},items:[{id:'pier',title:'码头',when:{tag:old,min:1},weightFormula:'weather',
   prefer:{'tag.幼驯染':3,'tag.relation.childhood':3}}]}]}
 const snapshot=structuredClone(original),seen=[]
 const calculations={has:()=>true,calculate:(key,input,tags)=>{seen.push(tags);return {value:tags[id]}}}
 for(const r of [registry,registry.space,{tagSpace:registry.space}]){
  const pool=compilePools(original,{registry:r,calculations})
  assert.equal(pool.summary().tags,1)
  const run=tag=>pool.evaluate({now:1,minute:1,tag})
  assert.deepEqual(run({[old]:3,幼驯染:3}).eligible.map(o=>[o.key,o.score,o.weight]),[['pier',100,3]])
  assert.deepEqual(seen.at(-1),{[id]:3})
  assert.equal(run({[old]:3,[id]:0}).eligible.length,0)
  assert.equal(run({[old]:3,幼驯染:2}).eligible.length,0)
  assert.equal(run(Object.defineProperty({[id]:3},old,{enumerable:true,get(){throw Error('PRIVATE')}})).eligible.length,1)
 }
 assert.deepEqual(original,snapshot)
})

test('registered gauge and persona readers share one visible need without turning an alias into a second record',()=>{
 const {e,data}=activity(),state=e.data,path='instincts.食'
 const {rule_id}=ok(e.action('OFFSTAGE_RULE_REGISTER',{subject_ref:'one',dimension_group:'instincts',dimension_key:'食',
  name:'进食',initial_value:1,rate_per_hour:0,threshold:85,release:65},'meal'))
 const cues=[triggers[0],{...triggers.at(-1),path,threshold:89}],seen=[]
 const pools=cues.map(t=>({id:t.id,title:t.id,tags:[t.tag],mode:'best',items:[{id:'a',title:'offer',minutes:5,priority:1}]}))
 const api=compileActivities({id:'alias',pools,triggers:cues},{registry,actors}).install(e,{
  authorize:k=>k==='one'||k==='two',observe:()=>({...data,minute:100}),
  onPick:(_,item,tickets)=>{seen.push(tickets);return true},onResolve:()=>true})
 const listing=(owner='one')=>api.preview(owner).eligible.map(x=>x.pool).sort()
 const panel=()=>projectJourneyOffstage({state}).gauges.filter(x=>x.slot===path).map(x=>[x.name,x.value])
 const before=structuredClone(state)
 assert.deepEqual(listing(),['meal','meter'])
 assert.deepEqual(listing('two'),[])
 assert.deepEqual(panel(),[['进食',90]])
 assert.deepEqual(state,before)
 ok(api.propose({owner:'one',operation:'pick'}))
 assert.deepEqual(seen[0].meter,{kind:'gauge',ruleId:rule_id,dossier:'one',path})
 assert.equal(seen[0].meal.kind,'persona')
 assert.equal(Object.values(e.rows('T_DYN_ENTITY_GAUGES')).some(r=>r.values.field_key===path),false)
 applyPersonaEvent(e,'one',{kind:'delta',id:'small',deltas:{[path]:-3}})
 assert.deepEqual(listing(),['meal'])
 assert.deepEqual(panel(),[['进食',87]])
 const rule=e.rows('T_SYS_OFFSTAGE_RULES')[rule_id]
 rule.values.enabled=false
 assert.deepEqual(panel(),[])
 rule.values.enabled=true
 const policies=state.tables.M_ACCESS_RULES??={}
 policies.deny={values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'one',owner_field:'persona_dynamics',
  audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}
 assert.deepEqual(panel(),[])
 assert.deepEqual(listing(),[])
 delete policies.deny
 assert.deepEqual(panel(),[['进食',87]])
 assert.deepEqual(listing(),['meal'])
})
