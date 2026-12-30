// Read-only product comparison. Run from a trusted checkout, with the product directory as argv[2].
// Assertions intentionally describe f3469974. Fixes should make the discrepancy checks fail.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
if (!process.argv[2]) throw Error('Provide path to product checkout')
const engine = name=>resolve(process.argv[2],'engine',name)
const load = name=>import(pathToFileURL(engine(name+'.mjs')).href)
const {Runtime}=await load('runtime')
const {initializeState,materials}=await load('materials')
const {matrixRecordVisible}=await load('prompt-boundary')
const {compileMandates}=await load('organization-mandates')
const {Timeline,phase}=await load('timeline')
const catalog=JSON.parse(readFileSync(engine('catalog.json'),'utf8'))

{
  const e=new Runtime(initializeState(catalog,{branch_ref:'main'}))
  e.data.runtime.calendar={mode:"MONTH_FIXED",year:1,month:1,day:1,hour:17,minute:53}
  for(const [id,name]of [['a','阿满'],['b','小棠'],['c','路人']]){
   e.newRecord('T_CHAR_DOSSIER',{name},'d-'+id)
   e.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'d-'+id,reference_kind:'record'},'o-'+id)
   e.newRecord('T_SYS_ENTITIES',{kind:'character',name,origin_record_ref:'o-'+id},id)
  }
  const r='T_DYN_RUMORS',c='T_DYN_COGNITION'
  const rumor={name:'渡口绣样',content:'青禾那位姑娘会绣燕子',spread_scope:'限渡口两步之内',knowing_group:'members',confirmation_status:'已证伪',origin_ref:'rootsecret1'}
  e.newRecord(r,rumor,'local')
  e.newRecord('M_LIST_VALUES',{owner_table:r,owner_row_uuid:'local',owner_field:'knowing_group',sequence:1,item_type:'reference',target_table:'T_SYS_ENTITIES',target_row_uuid:'b',value_state:'known'},'members')
  e.newRecord(c,{name:'亲耳',subject_ref:'b',epistemic_level:'K2',subjective_belief:'也许在说我呢'},'heard')
  const fields=[rumor.content,rumor.spread_scope,rumor.confirmation_status,rumor.origin_ref,'也许在说我呢']
  for(const id of ['a','b','c']){
   const slots=materials(e,{audience:'character',subject_ref:id,branch_ref:'main'})
   const body=slots.tisya_material_knowledge_material
   const found=fields.map(f=>body.includes(f))
   console.log('visible fields',found)
   assert.deepEqual(found,[true,true,true,false,id==='b'])
   assert.equal(body.includes('小棠'),true)
  }
}

{
  const lib=compileMandates({id:'guild',organizations:[{id:'a',name:'cargo',role:'signer',capacity:2,principal:'owner'}]})
  function tryIt(full){
   const e=full?new Runtime(initializeState(catalog,{})):new Runtime()
   e.data.runtime.scope={world_ref:'w',session_ref:'s',branch_ref:'main'}
   e.data.runtime.calendar={hour:8,minute:0}
   const api=lib.bind(e)
   const n=()=>e.data.runtime.revision
   const send=(actor,action,args={},proof=action)=>{
    const r=n(),v=action==='register'?{action,approve:lib.preview.signature}:{action,org:'a',proof,...args}
    const op=()=>api.execute('op'+r,r,actor,v)
    const one=op()
    assert.equal(one.status,'COMMITTED',JSON.stringify(one.error))
    assert.equal(op().status,'REPLAY')
    return one.result
   }
   const deadline=e.clock().ordinal()+10
   send('owner','register')
   send('owner','join',{subject:'desk'})
   send('owner','appoint',{subject:'desk',until:deadline+1})
   send('owner','duty',{subject:'desk',until:deadline+1})
   const ref=api.organization('a').ref
   const proposal={title:'festival swallow',artist:'artisan',quantity:1,deadline}
   for(const caseId of ['a1','a2']){
    send('owner','open',{caseId,...proposal},'same-request')
    assert.equal(api.read('a',caseId,'unrelated').access,false)
    const command={action:'consent',org:'a',proof:'same-consent',caseId}
    assert.equal(api.execute('bad'+caseId,n(),'courier',command).error.code,'MANDATE_PERSON')
    send('artisan','consent',{caseId},'same-consent')
    send('desk','review',{caseId},'same-review')
    send('desk','sign',{caseId},'same-sign')
    console.log({full,used:api.organization('a').used})
   }
   assert.equal(api.organization('a').used,2)
  }
  for(const full of [false,true])tryIt(full)
}

{
  const E='T_SYS_ENTITIES',P='T_DYN_SCENE_PARTICIPANTS',T='T_DYN_TASKS',A='T_DYN_ACTIVITIES_LIFELINES',G='T_DYN_ENTITY_GAUGES'
  function run(chunks,{rate=60,threshold=20,foreign=false,reload=false,real=false,recurring=false}={}){
   let e=new Runtime(initializeState(catalog,{world_ref:'w',branch_ref:'local',session_ref:'s'}))
   e.data.runtime.calendar={mode:'MONTH_FIXED',year:1,month:1,day:1}
   const start=e.clock().ordinal()
   e.newRecord(E,{name:'n',kind:'character'},'n')
   e.newRecord('T_DYN_SCENE_SPACE',{name:'s'},'scene')
   e.data.runtime.scope.scene_ref='scene'
   if(foreign||real){
    if(foreign)e.data.runtime.scope.branch_ref='elsewhere'
    e.newRecord(P,{scene_ref:'scene',entity_ref:'n',focus_level:'在场焦点'},'p')
    e.data.runtime.scope.branch_ref='local'
    assert.equal(matrixRecordVisible(e.data,P,'p',{...e.data.runtime.scope,audience:'author'}),!foreign)
   }
   const r=e.action('OFFSTAGE_RULE_REGISTER',{world_ref:'w',dimension_group:'custom',slot_key:'g',minimum:0,maximum:100,initial_value:0,rate_per_hour:rate,threshold,release:0,name:'probe',subject_ref:'n'},'reg')
   assert.equal(r.status,'COMMITTED',JSON.stringify(r.error))
   if(recurring)e.newRecord('X_SCHEDULES',{name:'observe',action_ref:'NOOP',next_at:start+10,interval_minutes:10,enabled:true},'obs')
   let skipped, count=0
   for(const [i,m] of chunks.entries()){
    if(reload)e=new Runtime(JSON.parse(JSON.stringify(e.data)))
    e.operators.NOOP=()=>{count++;return 0}
    let id='t'+i
    const rr=e.transaction(id,{m},()=>e.tick(m))
    assert.equal(rr.status,'COMMITTED',JSON.stringify(rr.error))
    skipped=rr.result.offstage.skipped_present
    const snapshot=JSON.stringify(e.data)
    assert.equal(e.transaction(id,{m},()=>{throw Error('no replay')}).status,'REPLAY')
    assert.equal(JSON.stringify(e.data),snapshot)
   }
   const all=t=>Object.values(e.rows(t)).map(x=>x.values)
   const c=all(T),a=all(A)[0]
   return {elapsed:e.clock().ordinal()-start,level:all(G)[0]?.value??null,skipped,count,tasks:c.length,progress:c[0]?.progress_current??null,advanced:a?e.record('M_WORLD_TIME',a.advanced_to).values.tick-start:null}
  }
  const out={
   big:run([60]), split:run([20,40]), cold:run([20,40],{reload:true}),
   fraction:run([60],{rate:1,threshold:1}), fractionSplit:run(Array(6).fill(10),{rate:1,threshold:1}),
   fractionSplitCold:run(Array(6).fill(10),{rate:1,threshold:1,reload:true}), unrelated:run([60],{rate:1,threshold:1,recurring:true}),
   foreign:run([60],{foreign:true}),local:run([60],{real:true})
  }
  console.log(JSON.stringify(out,null,2))
  assert.deepEqual(out.split,out.cold)
  assert.deepEqual(out.fractionSplit,out.fractionSplitCold)
  assert.equal(out.fraction.tasks,1)
  assert.equal(out.fractionSplit.tasks,0)
  assert.equal(out.unrelated.tasks,0)
  assert.equal(out.big.progress,60)
  assert.equal(out.split.progress,20)
  assert.equal(out.foreign.skipped,1)
}

{
  // Proposed semantics only. This fixture uses the existing Timeline as an index.
  // Actor starts at zero. Rates are integer units/hour. World hour has 60 ticks.
  // First upward threshold crossing creates one candidate for the entire run.
  const H=60
  const make=()=>({now:0,numerator:0,events:[]})
  function advance(s,end,{rate,target,observer,reverse,cold}){
   const q=new Timeline(s.now)
   if(s.events.length===0&&s.numerator<target*H){
     const at=s.now+Math.ceil((target*H-s.numerator)/rate)
     q.schedule({at,key:'threshold',phase:phase.prepare})
   }
   const jobs=[]
   if(observer)for(let at=(Math.floor(s.now/observer)+1)*observer;at<=end;at+=observer)jobs.push({at,key:'observe-'+at,phase:phase.act})
   for(const job of reverse?jobs.reverse():jobs)q.schedule(job)
   q.run(end,item=>{
    if(item.key==='threshold'){
     assert.equal(s.now,item.at);assert.ok(s.numerator>=target*H)
     s.events.push({at:item.at,trigger:s.numerator})
    }
   },(from,to)=>{s.now=to;s.numerator+=(to-from)*rate})
   return cold?JSON.parse(JSON.stringify(s)):s
  }
  let count=0
  for(const rate of [1,7,59,60,61])for(const target of [1,2,7,20])for(const observer of [0,1,7,10,13])for(const reverse of [false,true])for(const cold of [false,true])for(const step of [1,6,10,11,20,60]){
   let s=make()
   for(let now=0;now<60;now+=step)s=advance(s,Math.min(60,now+step),{rate,target,observer,reverse,cold})
   const expected=Number((BigInt(target*H)+BigInt(rate)-1n)/BigInt(rate))
   assert.deepEqual(s,{now:60,numerator:rate*60,events:expected<=60?[{at:expected,trigger:expected*rate}]:[]})
   count++
  }
  console.log({verified:count})
}
