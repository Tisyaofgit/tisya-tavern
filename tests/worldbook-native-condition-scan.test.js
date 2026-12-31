import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeScanSource} from './fixtures/worldbook-native-scan.js';
import {createWorldbookConditionGate} from '../worldbook-conditions.js';
import {CONDITION_PROVIDER} from '../tables/condition-runtime.js';
const cnd={mode:'external',provider:CONDITION_PROVIDER,ruleRef:'r',ruleVersion:1};
const make=(uid,extra={})=>({world:'测试',uid,order:100-uid,position:0,content:'内容'+uid,key:[],keysecondary:[],decorators:[],disable:false,probability:100,useProbability:true,preventRecursion:false,...extra});
async function harness(entries,{budget=1000,matched=[],forced=[],dryRun=false}={}){
 const context={chatId:'tisya-native-scan',characterId:0,extensionPrompts:{}};let nativeRolls=0,engineCalls=0,timed=[];
 const engine={describeConditionRules:async()=>[],evaluateConditionEntries:async req=>{engineCalls++;return {requestId:req.requestId,contextRevision:'v',assertCurrent:async()=>{},results:req.entryRefs.map(e=>({...e,state:matched.includes(e.uid)?'matched':'not_matched'}))};}};
 const gate=createWorldbookConditionGate({getContext:()=>context,engine});gate.begin('normal',{dryRun});
 class Buffer{constructor(chat){this.text=chat.join('\n');this.recurse='';}addInject(s){this.text+=s;}getExternallyActivated(e){return forced.find(x=>x.world===e.world&&x.uid===e.uid);}get(){return this.text+'\n'+this.recurse;}matchKeys(text,key){return text.includes(key);}hasRecurse(){return !!this.recurse;}getDepth(){return 1;}advanceScan(){}addRecurse(s){this.recurse+=s;}resetExternalEffects(){}}
 class Effects{checkTimedEffects(){}isEffectActive(t,e){return t==='sticky'?!!e._sticky:t==='cooldown'?!!e._cool:false;}setTimedEffects(e){timed=e;}cleanUp(){}}
 const vars={getContext:()=>context,WorldInfoBuffer:Buffer,WorldInfoTimedEffects:Effects,console:{debug(){},warn(){},log(){}},getExtensionPromptByName:async()=>'',scan_state:{NONE:0,INITIAL:1,RECURSION:2,MIN_ACTIVATIONS:3},world_info_budget:100,world_info_budget_cap:budget,world_info_max_recursion_steps:10,world_info_recursive:true,world_info_min_activations:0,world_info_min_activations_depth_max:0,world_info_overflow_alert:false,world_info_logic:{AND_ANY:0,NOT_ALL:1,NOT_ANY:2,AND_ALL:3},getCharaFilename:()=>'',getTagKeyForEntity:()=>null,this_chid:0,substituteParams:s=>s,getTokenCountAsync:async s=>s.length,filterByInclusionGroups(){},canPrefetchWorldInfoTokenCount:()=>false,getWorldInfoTokenPrefetchBatch:()=>({entries:[],suffixes:[]}),getTokenPrefixCountsAsync:async()=>[],event_types:{WORLDINFO_SCAN_DONE:'done'},eventSource:{emit:async(_,args)=>gate.scanDone(args)},sortFn:(a,b)=>b.order-a.order,getRegexedString:s=>s,regex_placement:{WORLD_INFO:1},world_info_position:{before:0,after:1,ANTop:2,ANBottom:3,atDepth:4,EMTop:5,EMBottom:6,outlet:7},wi_anchor_position:{before:0,after:1},DEFAULT_DEPTH:4,extension_prompt_roles:{SYSTEM:0},shouldWIAddPrompt:false,Math:Object.assign(Object.create(Math),{random(){nativeRolls++;return .5;}}),getSortedEntries:async()=>{const data={globalLore:structuredClone(entries),characterLore:[],chatLore:[],personaLore:[]};await gate.entriesLoaded(data);return data.globalLore;}};
 const scan=Function(...Object.keys(vars),nativeScanSource+'\nreturn checkWorldInfoInternal;')(...Object.values(vars));
 const output=await scan(['现在开始'],10000,dryRun,{trigger:'normal'});await gate.assertReady();return {output,nativeRolls,engineCalls,timed};
}
test('verbatim host scanner: denied sticky, decorator and externally forced entries cannot seed recursive lore',async()=>{
 const denied=make(1,{content:'SECRETWORD',extensions:{tisyaWorldbook:{condition:cnd}},decorators:['@@activate'],_sticky:true});const recursion=make(2,{key:['SECRETWORD'],content:'不应进入的递归内容'}),ordinary=make(3,{constant:true,content:'正常内容'});
 const r=await harness([denied,recursion,ordinary],{forced:[denied]});assert.equal(r.output.worldInfoBefore,'正常内容');assert.deepEqual([...r.output.allActivatedEntries].map(e=>e.uid),[3]);assert(!r.timed.some(e=>e.uid===1));
});
test('verbatim host scanner: successful external condition rolls only in engine, retains budget cutoff',async()=>{const e=make(1,{content:'命中内容',probability:1,extensions:{tisyaWorldbook:{condition:cnd}}});const accepted=await harness([e],{matched:[1]});assert.equal(accepted.output.worldInfoBefore,'命中内容');assert.equal(accepted.nativeRolls,0);assert.equal(accepted.engineCalls,1);const limited=await harness([e],{matched:[1],budget:1});assert.equal(limited.output.worldInfoBefore,'');assert.equal(limited.output.allActivatedEntries.size,0);});
test('verbatim host scanner: native cooldown, character filter and disabled switch remain independent constraints',async()=>{const r=await harness([make(1,{extensions:{tisyaWorldbook:{condition:cnd}},_cool:true}),make(2,{extensions:{tisyaWorldbook:{condition:cnd}},characterFilter:{names:['unrelated']}}),make(3,{extensions:{tisyaWorldbook:{condition:cnd}},disable:true})],{matched:[1,2,3]});assert.equal(r.output.allActivatedEntries.size,0);});
test('verbatim host dry scan does not allocate condition opportunity',async()=>{const r=await harness([make(1,{extensions:{tisyaWorldbook:{condition:cnd}}})],{matched:[1],dryRun:true});assert.equal(r.engineCalls,0);assert.equal(r.output.allActivatedEntries.size,0);});

function scans({coordinated=false,timeoutMs,evaluate}={}){
 const context={chatId:'turn',characterId:1},requests=[],errors=[],inFlight=new Map(),joined=[];
 let revision=0,checks=0;
 const coordinator=coordinated?{join(key,compute){
  joined.push(key);
  if(inFlight.has(key))return inFlight.get(key);
  const job=Promise.resolve().then(compute).finally(()=>inFlight.delete(key));
  inFlight.set(key,job);
  return job;
 }}:undefined;
 const engine={async evaluateConditionEntries(req){
  requests.push(req);
  await evaluate?.(req);
  const stamp=++revision;
  return {requestId:req.requestId,contextRevision:String(stamp),
   assertCurrent:async()=>{checks++;assert.equal(revision,stamp,'stale database');},
   results:req.entryRefs.map(ref=>({...ref,state:ref.uid===3?'not_matched':'matched'}))};
 }};
 const gate=createWorldbookConditionGate({getContext:()=>context,engine,onError:e=>errors.push(e),timeoutMs});
 const start=()=>gate.begin('normal',{},coordinator);
 start();
 const data=(...uids)=>({globalLore:uids.map(uid=>make(uid,{world:'private book',probability:27,extensions:{tisyaWorldbook:{condition:{...cnd,ruleRef:'private rule'}}}})),characterLore:[],chatLore:[],personaLore:[]});
 return {gate,context,requests,errors,inFlight,joined,start,data,checks:()=>checks,edit:()=>++revision};
}

for(const coordinated of [false,true])test('one evaluation serves reordered copies, overlaps and verified rescans '+(coordinated?'via dispatcher':'standalone'),async()=>{
 const f=scans({coordinated}),{gate,data}=f;
 const first=data(2,1,3),second=data(3,1,2),third=data(1,4);
 second.globalLore[1].content='private text';
 await Promise.all([first,second,third].map(d=>gate.entriesLoaded(d)));
 assert.deepEqual(f.requests.map(r=>r.entryRefs.map(e=>e.uid)),[[2,1,3],[4]]);
 assert.deepEqual(first.globalLore.map(e=>e.uid),[2,1]);
 assert.deepEqual(second.globalLore.map(e=>e.uid),[1,2]);
 assert.equal(second.globalLore[0].content,'private text');
 assert.deepEqual(third.globalLore.map(e=>e.uid),[1,4]);
 assert.ok(first.globalLore.every(e=>e.constant&&!e.useProbability));
 assert.ok(f.requests.every(r=>r.entryRefs.every(e=>e.chance===27)));
 const before=f.checks();
 await gate.entriesLoaded(second);
 await gate.entriesLoaded(data(3,2));
 assert.equal(f.requests.length,2);
 assert.equal(f.checks(),before+2);
 await Promise.all([gate.assertReady(),gate.assertReady()]);
 assert.equal(f.checks(),before+3);
 assert.equal(f.inFlight.size,0);
 if(coordinated){
  assert.equal(f.joined[0],f.joined[1]);
  assert.notEqual(f.joined[0],f.joined[2]);
  assert.ok(f.joined.every(k=>k.startsWith('worldbook:')&&!k.includes('private')));
 }
 f.edit();
 const stale=data(2);
 await assert.rejects(gate.entriesLoaded(stale),/stale database/);
 assert.deepEqual(stale.globalLore,[]);
 await assert.rejects(gate.assertReady(),/stale database/);
 assert.equal(f.requests.length,2);
 assert.equal(f.inFlight.size,0);
 f.start();await gate.entriesLoaded(data(2));
 assert.equal(f.requests.length,3);
 assert.notEqual(f.requests.at(-1).requestId,f.requests[0].requestId);
});

test('failed coalesced scans close both copies, release work, and never revive a failed generation',async()=>{
 let broken=true;
 const f=scans({coordinated:true,evaluate:()=>{if(broken)throw Error('condition unavailable');}});
 const first=f.data(1),second=f.data(1);
 await Promise.all([first,second].map(d=>assert.rejects(f.gate.entriesLoaded(d),/condition unavailable/)));
 assert.deepEqual(first.globalLore,[]);assert.deepEqual(second.globalLore,[]);
 assert.equal(f.requests.length,1);assert.equal(f.errors.length,1);assert.equal(f.inFlight.size,0);
 broken=false;
 await assert.rejects(f.gate.assertReady(),/condition unavailable/);
 f.start();await f.gate.entriesLoaded(f.data(1));await f.gate.assertReady();
 assert.equal(f.requests.length,2);assert.equal(f.inFlight.size,0);
});

test('a new turn cancels shared scans even if the evaluator ignores abort',async()=>{
 const entered=Promise.withResolvers();
 const f=scans({coordinated:true,evaluate:()=>{if(f.requests.length===1){entered.resolve();return new Promise(()=>{});}}});
 const old=f.data(1);
 const pending=assert.rejects(f.gate.entriesLoaded(old),/取消|变化/);
 await entered.promise;f.start();
 const next=f.data(1);
 await Promise.all([pending,f.gate.entriesLoaded(next)]);
 assert.deepEqual(old.globalLore,[]);assert.equal(next.globalLore.length,1);
 assert.equal(f.errors.length,0);assert.equal(f.inFlight.size,0);
 await f.gate.assertReady();
});

test('changed probability, rule identity, or version cannot inherit a previous decision',async()=>{
 for(const change of [e=>e.probability++,e=>e.extensions.tisyaWorldbook.condition.ruleRef+='2',e=>e.extensions.tisyaWorldbook.condition.ruleVersion++]){
  const f=scans(),other=f.data(1);
  await f.gate.entriesLoaded(f.data(1));change(other.globalLore[0]);
  await assert.rejects(f.gate.entriesLoaded(other),/来源冲突/);
  assert.deepEqual(other.globalLore,[]);assert.equal(f.requests.length,1);
  await assert.rejects(f.gate.assertReady(),/来源冲突/);
 }
});

test('late and timed out evaluations cannot project orphaned entries',async()=>{
 const f=scans({timeoutMs:10,coordinated:true,evaluate:()=>new Promise(()=>{})});
 await assert.rejects(f.gate.entriesLoaded(f.data(1)),/超时/);
 assert.equal(f.inFlight.size,0);assert.equal(f.requests[0].signal.aborted,true);
 await assert.rejects(f.gate.assertReady(),/超时/);
 const other=scans({evaluate:()=>{other.context.chatId='new';}});
 const data=other.data(2);
 await assert.rejects(other.gate.entriesLoaded(data),/变化/);
 assert.deepEqual(data.globalLore,[]);
});

test('final validation waits for pending scans, including a partly overlapping receipt',async()=>{
 const entered=Promise.withResolvers(),resume=Promise.withResolvers();
 const f=scans({coordinated:true,evaluate:async req=>{
  if(req.entryRefs.some(e=>e.uid===2)){entered.resolve();await resume.promise;}
 }});
 const first=f.data(1),overlap=f.data(1,2);
 await f.gate.entriesLoaded(first);
 const pending=f.gate.entriesLoaded(overlap);
 await entered.promise;
 let ready=false;
 const sent=f.gate.assertReady().then(()=>{ready=true;});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ready,false);
 resume.resolve();
 await Promise.all([pending,sent]);
 assert.equal(ready,true);assert.equal(f.inFlight.size,0);
 assert.deepEqual(f.requests.map(r=>r.entryRefs.map(e=>e.uid)),[[1],[2]]);
 assert.doesNotMatch(JSON.stringify(f.gate.diagnostics()),/private/);
 await f.gate.scanDone({activated:{entries:new Map(overlap.globalLore.map(e=>[e.uid,e]))}});
 const forged=structuredClone(first.globalLore[0]);
 forged.extensions.tisyaWorldbook.condition.ruleVersion++;
 await assert.rejects(f.gate.scanDone({activated:{entries:new Map([[1,forged]])}}),/绕过/);
});
