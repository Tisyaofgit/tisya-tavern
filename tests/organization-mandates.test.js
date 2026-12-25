import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {compileMandates,mandateDataReader,mandateDiagnostics} from '../engine/organization-mandates.mjs'
const config={id:'desk',organizations:[
 {id:'a',name:'canary one',role:'agent',capacity:2,principal:'director'},
 {id:'b',name:'canary two',role:'agent',capacity:1,principal:'editor'}
]}
const source=compileMandates(config)
function fresh(){
 const e=new Runtime()
 e.data.runtime.scope={world_ref:'demo',session_ref:'session',branch_ref:'main'}
 e.data.runtime.calendar={hour:13,minute:59}
 return e
}
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
function desk(e=fresh(),lib=source){
 const api=lib.bind(e)
 const send=(action,actor='director',args={})=>{
  const n=e.data.runtime.revision
  return api.execute('op'+n,n,actor,action==='register'?{action,approve:lib.preview.signature}:{action,org:'a',proof:'proof-secret',...args})
 }
 const act=(...args)=>ok(send(...args))
 const now=()=>e.clock().ordinal()
 const tick=n=>ok(e.transaction('wait'+e.data.runtime.revision,{n},()=>e.tick(n)))
 const duty=(who='first',org='a',until=now()+50)=>{
  const owner=org==='a'?'director':'editor'
  for(const k of ['join','appoint','duty'])act(k,owner,{subject:who,org,...(k==='join'?{}:{until})})
 }
 const invite=(caseId='offer',org='a',n=1,deadline=now()+30,artist='performer')=>act('open',org==='a'?'director':'editor',{caseId,org,quantity:n,deadline,title:'private test',artist})
 function review(caseId='offer',who='first',org='a'){
  act('consent','performer',{org,caseId});act('review',who,{org,caseId})
 }
 act('register')
 return {e,...api,send,act,duty,tick,now,invite,review}
}
const c={caseId:'offer'}
test('preview has no effects, malformed input and missing approval fail',()=>{
 const e=fresh(),before=JSON.stringify(e.data),api=source.bind(e)
 assert.equal(before,JSON.stringify(e.data))
 assert.equal(api.execute('try',0,'director',{action:'register',approve:'no'}).error.code,'MANDATE_APPROVAL')
 assert.equal(e.data.schema.X_MEMBERSHIPS,undefined)
 for(const patch of [{code:'1'}, {organizations:[config.organizations[0],config.organizations[0]]},{organizations:[{...config.organizations[0],capacity:-1}]}])assert.throws(()=>compileMandates({...config,...patch}))
})
test('membership, appointment and duty require separate acts; no two current signatories',()=>{
 const x=desk(),a={subject:'first'},until=x.now()+30
 assert.equal(x.send('join','outsider',a).error.code,'MANDATE_PRINCIPAL')
 assert.equal(x.send('appoint','director',{...a,until}).error.code,'MANDATE_MEMBER')
 x.act('join','director',a);assert.equal(x.status('a','first').appointed,false)
 assert.equal(x.send('duty','director',{...a,until}).error.code,'MANDATE_TERM')
 x.act('appoint','director',{...a,until})
 assert.equal(x.status('a','first').onDuty,false)
 assert.equal(x.send('duty','director',{...a,until:until+1}).error.code,'MANDATE_NUMBER')
 x.act('duty','director',{...a,until})
 assert.equal(x.status('a','first').onDuty,true)
 assert.throws(()=>x.duty('second'))
 assert.equal(x.status('a','second').onDuty,false)
})
test('a change of desk requires review by the current incumbent, preserving prior signatures',()=>{
 const x=desk();x.duty();x.invite();x.review();x.act('sign','first',c)
 x.invite('two');x.review('two')
 const signed=x.read('a','offer','director').signed
 x.act('leave','first',{subject:'first'})
 assert.deepEqual(x.status('a','first'),{member:false,appointed:false,onDuty:false})
 assert.deepEqual(x.read('a','offer','first'),{access:false,seenAt:signed.at})
 assert.equal(x.send('sign','first',{caseId:'two'}).error.code,'MANDATE_DUTY')
 x.duty('second')
 assert.equal(x.send('sign','second',{caseId:'two'}).error.code,'MANDATE_REVIEW')
 x.act('review','second',{caseId:'two'});x.act('sign','second',{caseId:'two'})
 x.act('deliver','second',c)
 const deal=x.read('a','offer','performer')
 assert.deepEqual(deal.signed,signed);assert.equal(deal.delivery.actor,'second')
 assert.equal(x.organization('a').used,2)
})
test('consent is per subject and case, independent of office and prior reviews',()=>{
 const x=desk();x.duty();x.invite();x.invite('two')
 assert.equal(x.send('consent','first',c).error.code,'MANDATE_PERSON')
 x.review();assert.equal(x.send('review','first',{caseId:'two'}).error.code,'MANDATE_CONSENT')
 x.act('withdraw','performer',c)
 assert.equal(x.send('sign','first',c).error.code,'MANDATE_CONSENT')
 x.act('consent','performer',c);assert.equal(x.send('sign','first',c).error.code,'MANDATE_REVIEW')
 assert.equal(x.organization('a').used,0)
})
test('new company cannot read old paper or sign with old consent even for identical case ids',()=>{
 const x=desk();x.duty();x.invite();x.review()
 x.act('leave','first',{subject:'first'});x.duty('first','b');x.invite('offer','b')
 assert.equal(x.read('a','offer','editor').access,false)
 assert.equal(x.read('a','offer','first').access,false)
 assert.equal(x.send('observe','first',c).error.code,'MANDATE_DENIED')
 assert.equal(x.send('review','first',{...c,org:'b'}).error.code,'MANDATE_CONSENT')
 x.review('offer','first','b');x.act('sign','first',{...c,org:'b'})
 assert.equal(x.organization('a').used,0);assert.equal(x.organization('b').used,1)
})
test('expiry is exclusive and uncovered minutes are never added to a deadline',()=>{
 const x=desk();x.duty('first','a',x.now()+5);x.invite('offer','a',1,x.now()+8);x.review()
 x.tick(5);assert.equal(x.status('a','first').appointed,false);assert.equal(x.status('a','first').member,true)
 assert.equal(x.send('sign','first',c).error.code,'MANDATE_DUTY')
 x.duty('second');x.act('review','second',c);x.tick(3)
 assert.equal(x.read('a','offer','second').phase,'expired')
 assert.equal(x.send('sign','second',c).error.code,'MANDATE_PENDING')
 assert.equal(x.organization('a').used,0)
})
test('same person returning after a break, revocation or rehire needs a fresh review',()=>{
 const x=desk();x.duty();x.invite();x.review();const subject='first',until=x.now()+20
 for(const how of ['off','revoke','leave']){
  x.act(how,'director',{subject})
  if(how==='leave')x.act('join','director',{subject})
  if(how!=='off')x.act('appoint','director',{subject,until})
  x.act('duty','director',{subject,until})
  assert.equal(x.send('sign','first',c).error.code,'MANDATE_REVIEW')
  x.act('review','first',c)
 }
 x.act('sign','first',c)
})
test('one remaining slot, two applicants, stale writes, replay and duplicate signatures',()=>{
 const x=desk();x.duty();x.invite('offer','a',2);x.review();x.invite('other');x.review('other')
 const rev=x.e.data.runtime.revision,op={action:'sign',org:'a',proof:'p',...c}
 ok(x.execute('final',rev,'first',op))
 assert.equal(x.execute('final',rev,'first',op).status,'REPLAY')
 assert.throws(()=>x.execute('final',rev,'other',op),{code:'OPERATION_CONFLICT'})
 assert.equal(x.execute('late',rev,'first',{...op,caseId:'other'}).error.code,'MANDATE_STALE')
 assert.equal(x.send('sign','first',c).error.code,'MANDATE_PENDING')
 assert.equal(x.send('sign','first',{caseId:'other'}).error.code,'MANDATE_CAPACITY')
 assert.equal(x.read('a','other','performer').phase,'pending')
})
test('rename keeps the legal party, closure freezes grants and another company starts independently',()=>{
 const x=desk();x.duty();x.invite();x.review();x.act('sign','first',c)
 const old=x.organization('a');x.act('rename','director',{name:'new'})
 const current=x.organization('a');assert.equal(old.ref,current.ref);assert.equal(current.used,1)
 assert.equal(x.read('a','offer','performer').signed.name,old.name)
 x.act('close','director');assert.equal(x.status('a','first').onDuty,false)
 assert.equal(x.send('deliver','first',c).error.code,'MANDATE_CLOSED')
 assert.equal(x.read('a','offer','performer').phase,'signed')
 assert.notEqual(old.ref,x.organization('b').ref);assert.equal(x.organization('b').used,0)
})
test('reopen is idempotent, definition updates do not overwrite, scopes stay isolated',()=>{
 const a=desk();a.duty();a.invite();a.review()
 const x=desk(new Runtime(a.e.data));assert.equal(x.read('a','offer','first').reviewed,true)
 const next=compileMandates({...config,organizations:config.organizations.slice(0,1)})
 assert.equal(next.bind(x.e).execute('update',x.e.data.runtime.revision,'director',{action:'register',approve:next.preview.signature}).error.code,'MANDATE_VERSION')
 for(const k of ['world_ref','branch_ref','session_ref']){
  const ctx=x.e.data.runtime.scope,old=ctx[k];ctx[k]='other'
  assert.throws(()=>x.read('a','offer','first'),{code:'MANDATE_SCOPE'})
  const copy=desk(x.e);assert.equal(copy.status('a','first').member,false);ctx[k]=old
 }
})
test('a late write failure restores the offer, office and budget together',()=>{
 const x=desk();x.duty();x.invite();x.review()
 const old=JSON.stringify(x.e.data.tables),save=x.e.newRecord.bind(x.e)
 x.e.newRecord=(table,...args)=>{if(table==='X_MANDATE_EVENTS')throw Error('stop');return save(table,...args)}
 assert.equal(x.send('sign','first',c).status,'FAILED');assert.equal(JSON.stringify(x.e.data.tables),old)
})
test('the inspection is read-only, count-only, empty/error aware',async()=>{
 const x=desk();x.duty();x.invite();x.review();const before=JSON.stringify(x.e.data)
 const r=await mandateDataReader(x.e)()
 assert.equal(r.mandates.cases,1);assert.equal(r.mandates.organizations,2)
 assert.equal(mandateDiagnostics(fresh().data).stage,'empty');assert.equal(mandateDiagnostics({}).stage,'error')
 assert.doesNotMatch(JSON.stringify(r),/director|first|performer|canary|private|proof-secret|[a-f0-9]{20}/i)
 assert.equal(before,JSON.stringify(x.e.data))
})
test('a named mandate cannot use a different case in the same organization',()=>{
 const d=structuredClone(config);d.organizations[0].namedCases=true
 const a=desk(fresh(),compileMandates(d))
 const subject='first',until=a.now()+40
 a.invite();a.invite('second');a.act('join','director',{subject})
 assert.equal(a.send('appoint','director',{subject,until}).error.code,'MANDATE_LIST')
 assert.equal(a.send('appoint','director',{subject,until,cases:['wrong']}).error.code,'MANDATE_CASE')
 a.act('appoint','director',{subject,until,cases:['offer']});a.act('duty','director',{subject,until})
 a.review();a.act('sign','first',c)
 assert.equal(a.read('a','second','first').access,false)
 a.act('consent','performer',{caseId:'second'})
 assert.equal(a.send('review','first',{caseId:'second'}).error.code,'MANDATE_DUTY')
 assert.equal(a.send('observe','first',{caseId:'second'}).error.code,'MANDATE_DENIED')
})
test('a new office opens only on its own charter and cannot inherit work from an older name',()=>{
 const d=structuredClone(config);d.organizations[1].dormant=true
 const a=desk(fresh(),compileMandates(d))
 assert.equal(a.organization('b').active,false)
 assert.equal(a.send('join','editor',{org:'b',subject:'s'}).error.code,'MANDATE_CLOSED')
 assert.equal(a.send('establish','director',{org:'b'}).error.code,'MANDATE_PRINCIPAL')
 a.act('establish','editor',{org:'b'});a.invite()
 assert.equal(a.organization('b').active,true)
 assert.deepEqual(a.read('b','offer','editor'),{access:false,seenAt:null})
})
test('old names return historical candidates only, including after reuse by a separate organization',()=>{
 const a=desk();a.duty();const org=a.organization('a').ref
 a.act('rename','director',{name:'third label'})
 assert.equal(a.lookup('canary one').status,'unknown')
 a.act('rename','editor',{org:'b',name:'canary one'})
 assert.equal(a.lookup('CANARY ONE',{historical:true}).status,'ambiguous')
 assert.notEqual(a.lookup('canary one').candidates[0].ref,org)
 a.act('close','director')
 assert.equal(a.lookup('third label').status,'unknown')
 assert.equal(a.lookup('third label',{historical:true}).candidates[0].ref,org)
 assert.ok(Object.values(a.e.rows('X_MEMBERSHIPS')).every(r=>r.values.status==='ended'))
})
test('a non-reader cannot tell an unknown case from an inaccessible one',()=>{
 const a=desk();a.invite()
 assert.deepEqual(a.read('a','offer','unknown'),a.read('a','missing','unknown'))
})
test('a shift may be concurrent at two institutions and ending one changes only that institution',()=>{
 const a=desk();a.duty();a.duty('first','b');a.act('leave','first',{subject:'first'})
 assert.equal(a.status('a','first').member,false)
 assert.equal(a.status('b','first').onDuty,true)
})
test('in a directory of 200 organizations renaming one changes only its name row and unit history',()=>{
 const config={id:'groups',organizations:Array.from({length:200},(_,i)=>({id:'g'+i,name:'office '+i,role:'agent',principal:'director',capacity:1}))}
 const a=desk(fresh(),compileMandates(config))
 const before=structuredClone(a.e.data.tables),ids=['T_STATIC_ORGANIZATIONS','X_MANDATE_UNITS']
 a.act('rename','director',{org:'g137',name:'indigo'})
 for(const name of ids)assert.equal(Object.keys(before[name]).filter(k=>JSON.stringify(before[name][k])!==JSON.stringify(a.e.data.tables[name][k])).length,1)
 assert.equal(a.lookup('office 137',{historical:true}).candidates[0].ref,a.lookup('indigo').candidates[0].ref)
 assert.equal(a.lookup('office 136').candidates[0].name,'office 136')
})
