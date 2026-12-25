import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {bindKnowledge,knowledgeDataReader} from '../engine/knowledge-evidence.mjs'
import {bindKnowledgeRetrieval} from '../engine/knowledge-retrieval.mjs'

const secret='NOT_FOR_DIAGNOSTICS'
const ok=r=>{assert.equal(r.status,'COMMITTED',r.error?.code);return r.result}
const no=(r,code)=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
const scope={world_ref:'world',session_ref:'session',branch_ref:'branch'}
const domain={...scope,channel:'local',target:'question'}
const original=key=>({action:'original',key})
const withdraw=key=>({action:'withdraw',key,reason:secret})
const challenge={action:'challenge',key:'root',reason:secret}
const index=(key,topic,...aliases)=>({action:'index',key,topic,aliases})
const cue=(id,t)=>({id,terms:[t],points:30})
const reason='signed independent review'
const base={scope:domain,key:'root',priority:50,level:2,version:1,from:0,threshold:60,
 requires:[{flag:'signed'}],cues:[cue('object','document'),cue('status','valid')]}
function create(saved){
 const e=new Runtime(saved),denied=new Set()
 if(!saved){
  e.data.runtime.scope={...scope}
  e.data.runtime.calendar={hour:5,minute:50}
 }
 const rev=()=>e.data.runtime.revision
 const cfg={id:'case',authorize:({actor,ref,action})=>actor==='editor'&&!denied.has(ref)&&!denied.has(action),
  capture:({key})=>({title:secret,body:secret+'-'+key,origin:key,...(key==='temporary'?{until:e.clock().ordinal()+1}:{})})}
 const api=bindKnowledge(e,cfg),r=api.ref
 const send=(x,n=rev(),id='test-'+n)=>api.execute(id,n,'editor',{...x,proof:secret})
 const act=x=>ok(send(x))
 const query=name=>api.lookup('editor',name)
 const inspect=k=>api.inspect('editor',[r(k)])[0]
 const infer=(key,parent)=>({action:'infer',key,from:[r(parent)],title:secret,body:secret+'-'+key,alternative:'other',qualifier:'possible'})
 const fix=(key,parent)=>({action:'correction',key,parent:r(parent),target:r('root')})
 const decide=key=>({action:'settle',key:'root',reason,choice:r(key)})
 if(!saved){
  act({key:'book',action:'register'})
  act(original('source'));act(infer('root','source'));act(infer('child','root'));act(infer('next','child'))
  act(index('root',true,'topic','ＡＬＴ'));act(index('root',false,'precise'))
  act(index('next',false,'leaf'));act(index('source',false,'record'))
  act(original('x'));act(original('y'))
 }
 return {e,rev,cfg,api,r,send,act,query,inspect,infer,fix,decide,denied}
}
test('aliases are scoped, normalized and separated by use',()=>{
 const {e,api,query,cfg,denied,r}=create()
 assert.equal(query('alt').ref,r('root'));assert.equal(query('TOPIC').kind,'infer')
 assert.equal(query('no'),null);assert.equal(api.lookup('visitor','topic'),null)
 denied.add('project');assert.equal(query('topic'),null);denied.clear()
 assert.equal(bindKnowledge(e,{...cfg,id:'foreign'}).lookup('editor','topic'),null)
 for(const k of Object.keys(scope)){
  e.data.runtime.scope[k]='foreign';assert.equal(query('alt'),null);e.data.runtime.scope[k]=scope[k]
 }
})
test('alias collisions roll back the entire batch and no material is copied into the index',()=>{
 const {send,query,e}=create(),before=JSON.stringify(e.rows('X_KNOWLEDGE_SOURCES'))
 no(send(index('root',false,'new','Alt')),'KNOWLEDGE_ALIAS')
 assert.equal(query('new'),null);assert.equal(JSON.stringify(e.rows('X_KNOWLEDGE_SOURCES')),before)
 assert(!before.includes(secret));no(send(index('source',true,'bad')),'KNOWLEDGE_INDEX')
})
test('explicit challenge freezes the root, aliases, second-order reasoning and old publications',()=>{
 const {act,send,query,inspect,fix,decide,r,api}=create()
 act({action:'publish',key:'published',parent:r('root')});act(index('published',false,'print'))
 act(challenge);act(fix('one','x'))
 for(const k of ['topic','alt','leaf','precise','print'])assert.equal(query(k),null)
 assert.equal(api.project('editor',[r('one'),r('root')]).omitted,2)
 assert.equal(inspect('one').state,'review');assert.equal(inspect('next').state,'review')
 no(send(challenge),'KNOWLEDGE_PENDING');no(send(decide('source')),'KNOWLEDGE_CHOICE')
 act(decide('one'));assert.equal(query('topic').ref,r('one'))
 for(const k of ['precise','leaf','print'])assert.equal(query(k),null)
 assert.equal(inspect('root').body,secret+'-root');assert.equal(query('record').body,secret+'-source')
})
test('simultaneous independent corrections cannot both be live; last writer does not win',()=>{
 const {act,query,inspect,fix,decide,api,r,denied}=create()
 act(fix('first','x'));act(index('first',false,'first-choice'))
 act(fix('second','y'))
 assert.equal(query('topic'),null);assert.equal(query('first-choice'),null)
 assert.equal(api.project('editor',[r('first'),r('second')]).omitted,2)
 assert.equal(inspect('root').state,'review');act(decide('first'))
 assert.equal(query('topic').ref,r('first'));assert.equal(inspect('second').state,'review')
 assert.deepEqual(api.journal('editor',r('root')).map(x=>x.action),['conflict','settle'])
 for(const k of ['audit',r('first')]){
  denied.add(k);assert.throws(()=>api.journal('editor',r('root')),{code:'KNOWLEDGE_DENIED'});denied.clear()
 }
 denied.add(r('root'));assert.equal(query('first-choice'),null)
})
test('withdrawing a winner never promotes the runner-up, a new decision needs a new review',()=>{
 const {act,send,query,fix,decide,inspect,r}=create()
 act(fix('first','x'));act(fix('second','y'));act(decide('second'))
 act(withdraw('y'));assert.equal(query('topic'),null);assert.equal(inspect('first').state,'review')
 no(send(decide('first')),'KNOWLEDGE_CHOICE');act(challenge)
 no(send(decide('second')),'KNOWLEDGE_STALE_BASIS');act(decide('first'))
 assert.equal(query('topic').ref,r('first'));assert.equal(query('precise'),null)
 act(withdraw('root'));assert.equal(query('topic'),null);assert.equal(inspect('first').state,'review')
})
test('a new proposal after adjudication closes the previous winner and its descendants',()=>{
 const {act,query,fix,decide,infer,inspect}=create()
 act(challenge);act(fix('first','x'));act(decide('first'))
 act(infer('child2','first'));act(index('child2',false,'second-leaf'))
 assert(query('second-leaf'));act(fix('later','y'));assert.equal(query('topic'),null)
 assert.equal(query('second-leaf'),null);act(decide('later'))
 assert.equal(inspect('first').state,'review');assert.equal(query('second-leaf'),null)
})
test('a single source, a copy, and disputed descendants cannot be independent checks',()=>{
 const {act,send,fix,r}=create()
 act(challenge);no(send(fix('bad','source')),'KNOWLEDGE_INDEPENDENT')
 act({action:'copy',key:'copy',parent:r('x')})
 no(send(fix('bad','copy')),'KNOWLEDGE_INDEPENDENT')
 act(fix('one','x'));no(send(fix('two','x')),'KNOWLEDGE_INDEPENDENT')
 no(send(index('root',true,'bad')),'KNOWLEDGE_INDEX')
})
test('expiry at the exact instant drops the answer even without an index write',()=>{
 const {act,e,query,fix,decide}=create()
 act(original('temporary'));act(challenge);act(fix('a','temporary'));act(decide('a'))
 const indexRows=JSON.stringify(e.rows('X_KNOWLEDGE_SOURCES'))
 assert(query('topic'));ok(e.transaction('tick',{},()=>e.tick(1)))
 assert.equal(query('topic'),null);assert.equal(JSON.stringify(e.rows('X_KNOWLEDGE_SOURCES')),indexRows)
})
test('settlement rechecks CAS, explicit authority, replay, rollback and restart',()=>{
 const {act,send,e,rev,query,fix,decide,denied,r}=create()
 act(challenge);act(fix('one','x'));const cmd=decide('one'),n=rev()
 no(send(cmd,n-1,'stale'),'KNOWLEDGE_STALE')
 denied.add('settle');no(send(cmd),'KNOWLEDGE_DENIED');denied.clear()
 const old=e.set,prior=JSON.stringify(e.data.tables)
 e.set=function(...args){old.apply(this,args);throw Error('stop')}
 assert.equal(send(cmd).status,'FAILED');e.set=old
 assert.equal(JSON.stringify(e.data.tables),prior);assert.equal(query('topic'),null);assert.equal(rev(),n)
 act(cmd);assert.equal(send(cmd,n).status,'REPLAY')
 const other=create(structuredClone(e.data));assert.deepEqual(other.query('topic'),query('topic'))
 assert.equal(other.api.journal('editor',r('root')).length,2)
})
test('one alias resolves only its dependencies and never iterates unrelated originals',()=>{
 const {e,query}=create(),table=e.rows('X_KNOWLEDGE_ENTRIES'),touched=new Set()
 const map={...table}
 for(let i=0;i<5000;i++)map['unrelated'+i]={values:{entry:{body:'unused'}}}
 e.data.tables.X_KNOWLEDGE_ENTRIES=new Proxy(map,{get:(t,k)=>{touched.add(k);return t[k]},ownKeys(){throw Error('full scan')}})
 assert(query('topic'));assert.equal(touched.size,2)
})
const empty={items:[],text:''}
function prepared(){
 const s=create(),f={...domain,actor:'editor',purpose:'self',recipient:'editor',now:2}
 const frame=()=>({...f,revision:s.rev()})
 const authorized={ok:true,value:''}
 const run=bindKnowledgeRetrieval({rules:[base],frame,access:(key,z)=>({...z,key,version:1,allowed:authorized.ok,revoked:false,clearance:2,self:true,flags:{signed:true}}),
  facts:(key,z)=>({...z,key,version:1}),material:()=>authorized.value||s.query('topic')?.body})
 return {...s,f,authorized,run,prepare:()=>run.prepare('document valid',80)}
}
test('prepared tickets are opaque, local and consume at most once',()=>{
 const {prepare,run}=prepared(),p=prepare()
 assert.equal(JSON.stringify(p),'{}');assert.equal(p.take().text,secret+'-root')
 assert.deepEqual(p.take(),empty);assert.equal(run.prepare('document',80),null)
})
test('challenge, correction, same-text reassignment, clock and visibility changes kill prepared output',()=>{
 const {prepare,act,fix,f,authorized}=prepared()
 for(const k of ['actor','recipient','purpose','now','branch_ref','channel','target']){
  const p=prepare(),v=f[k];f[k]='other';assert.deepEqual(p.take(),empty);f[k]=v
 }
 const before=prepare();authorized.ok=false;assert.deepEqual(before.take(),empty);authorized.ok=true
 assert.deepEqual(before.take(),empty)
 const edited=prepare();authorized.value='altered';assert.deepEqual(edited.take(),empty);authorized.value=''
 const reissued=prepare();act(original('separate'));assert.deepEqual(reissued.take(),empty)
 const stale=prepare();act(fix('one','x'));assert.deepEqual(stale.take(),empty)
 const again=prepare();act(challenge);assert.deepEqual(again.take(),empty);assert.equal(prepare(),null)
})
test('only aggregate diagnostics leave the knowledge adapter',async()=>{
 const {e,act,fix,decide,r}=create(),read=knowledgeDataReader(e,()=>({existing:true}))
 act(challenge);act(fix('one','x'))
 assert.equal((await read()).knowledge.openChallenges,1);act(decide('one'))
 const before=JSON.stringify(e.data),x=await read()
 assert.equal(x.knowledge.indexed,5);assert.equal(x.knowledge.decisions,1)
 assert.equal(x.knowledge.openChallenges,0);assert.equal(x.existing,true)
 assert(!JSON.stringify(x).includes(secret));assert(!JSON.stringify(x).includes(r('root')))
 assert.equal(before,JSON.stringify(e.data))
})

test('a decision permission can be restricted to one exact proposed version',()=>{
 const {e,cfg,act,fix,decide,rev,r}=create()
 act(fix('first','x'));act(fix('second','y'))
 const gate=bindKnowledge(e,{...cfg,authorize:x=>cfg.authorize(x)&&(x.action!=='settle'||x.details.choice===r('second'))})
 const submit=k=>gate.execute('vote-'+k,rev(),'editor',{...decide(k),proof:secret})
 no(submit('first'),'KNOWLEDGE_DENIED');ok(submit('second'))
 assert.equal(gate.lookup('editor','topic').ref,r('second'))
})
