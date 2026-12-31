import {CONDITION_PROVIDER} from './tables/condition-runtime.js';
const check=(ok,m)=>{if(!ok)throw Error(m);};
const key=e=>JSON.stringify([e.world,String(e.uid)]);
const condition=e=>e.extensions?.tisyaWorldbook?.condition;
const external=e=>condition(e)?.mode==='external';
const dropExternal=lists=>{for(const list of lists)list.splice(0,list.length,...list.filter(e=>!external(e)));};

// Only the evaluation is shared. The host owns a different disposable set
// of entries (and potentially different order and text) on every scan.
function join(run,token,compute){
 const id='worldbook:'+run.id+':'+token;
 if(run.coordinator?.join)return run.coordinator.join(id,compute);
 if(run.pending.has(id))return run.pending.get(id);
 const job=Promise.resolve().then(compute).finally(()=>run.pending.delete(id));
 run.pending.set(id,job);
 return job;
}

export function createWorldbookConditionGate({getContext,engine,onError=()=>{},timeoutMs=15000}){
 let active=null;
 const scope=()=>{const c=getContext();return JSON.stringify([c.chatId,c.characterId,c.groupId]);};
 function end(){const previous=active;active=null;previous?.controller.abort(Error('条件扫描已取消'));}
 function begin(trigger='normal',options={},coordinator){
  end();if(options?.dryRun)return;
  active={id:'condition-scan:'+crypto.randomUUID(),trigger,scope:scope(),controller:new AbortController(),coordinator,
   pending:new Map(),references:new Map(),decisions:new Map(),projected:new WeakMap(),tail:Promise.resolve(),loading:new Set()};
 }
 function current(run){
  check(active===run&&scope()===run.scope,'世界书条件作用域已变化');
  if(run.failure)throw run.failure;
  run.controller.signal.throwIfAborted();
 }
 function fail(run,error){
  if(run===active&&!run.failure){run.failure=error;run.controller.abort(error);onError(error);}
  throw error;
 }
 function register(run,e){
  const k=key(e),c=condition(e),disabled=!!e.disable;
  if(!disabled){
   check(c.provider===CONDITION_PROVIDER,'世界书条件提供者未连接');
   check(Number.isSafeInteger(c.ruleVersion),'世界书条件缺少规则版本');
  }
  // A repeated hook may see our own copy with native probability disabled.
  const chance=e.useProbability?e.probability:run.projected.get(e);
  const ref={bookRef:e.world,uid:e.uid,provider:c.provider,ruleRef:c.ruleRef,ruleVersion:c.ruleVersion,...(chance!==undefined?{chance}:{})};
  const previous=run.references.get(k);
  if(previous){
   check(previous.disabled===disabled&&Object.keys(ref).every(field=>previous.ref[field]===ref[field])&&previous.ref.chance===chance,'同一世界书条目来源冲突');
   return previous;
  }
  const row={ref,disabled,id:run.references.size};
  run.references.set(k,row);
  if(disabled)run.decisions.set(k,'disabled');
  return row;
 }
 async function bounded(run,compute){
  current(run);
  const {signal}=run.controller;
  let timer,cancel;
  try{
   const aborted=new Promise((_,reject)=>{
    cancel=()=>reject(signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>run.controller.abort(Error('世界书条件计算超时')),timeoutMs);
   });
   const result=await Promise.race([aborted,compute(signal)]);
   current(run);
   return result;
  }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
 }
 async function evaluate(run,refs){
  current(run);
  // Condition receipts advance the canonical revision. Check the most
  // recent full stamp before reusing any decision or extending the batch.
  if(run.assertCurrent)await bounded(run,run.assertCurrent);
  const missing=new Map([...refs].filter(([k])=>!run.decisions.has(k)));
  if(!missing.size)return;
  const response=await bounded(run,signal=>engine.evaluateConditionEntries({
   requestId:run.id,entryRefs:[...missing.values()].map(row=>row.ref),trigger:run.trigger,dryRun:false,signal
  }));
  current(run);
  check(response?.requestId===run.id&&typeof response.contextRevision==='string'&&typeof response.assertCurrent==='function'&&Array.isArray(response.results)&&response.results.length===missing.size,'世界书条件回执不完整');
  const outcomes=new Map();
  for(const r of response.results){
   const k=JSON.stringify([r.bookRef,String(r.uid)]),ref=missing.get(k)?.ref;
   check(ref&&!outcomes.has(k)&&r.ruleRef===ref.ruleRef&&r.ruleVersion===ref.ruleVersion&&['matched','not_matched','unknown'].includes(r.state),'条件结果身份或版本不符');
   outcomes.set(k,r.state);
  }
  for(const [k,state] of outcomes)run.decisions.set(k,state);
  run.assertCurrent=response.assertCurrent;
 }
 async function entriesLoaded(data,{preview=false}={}){
  const run=preview?null:active;
  const names=['globalLore','characterLore','chatLore','personaLore'];
  const missing=names.find(k=>!Array.isArray(data?.[k]));
  if(missing){
   const error=Error('宿主缺少世界书来源集合：'+missing);
   if(run)fail(run,error);
   throw error;
  }
  const lists=names.map(k=>data[k]);
  const gated=lists.flat().filter(external);if(!gated.length)return;
  // Host preload/token estimates have no authorized chance opportunity.
  if(!run){dropExternal(lists);return;}
  let finish;
  const done=new Promise(resolve=>{finish=resolve;});
  run.loading.add(done);
  try{
   current(run);
   const refs=new Map();
   for(const e of gated){const row=register(run,e);if(!row.disabled)refs.set(key(e),row);}
   if(refs.size){
    // Opaque turn-local ordinals only. Keep the first caller's draw order.
    const batch=[...refs.values()].map(row=>row.id).sort((a,b)=>a-b).join('.');
    await join(run,'entries:'+batch,()=>run.tail=run.tail.then(()=>evaluate(run,refs)));
    current(run);
   }
   for(const list of lists)list.splice(0,list.length,...list.flatMap(e=>{
    if(!external(e))return [e];
    const row=register(run,e);
    if(run.decisions.get(key(e))!=='matched')return [];
    const copy={...e,constant:true,vectorized:false,useProbability:false,probability:100};
    run.projected.set(copy,row.ref.chance);
    return [copy];
   }));
  }catch(error){dropExternal(lists);fail(run,error);}
  finally{run.loading.delete(done);finish();}
 }
 async function assertReady(){
  const run=active;if(!run)return;
  try{
   current(run);
   while(run.loading.size){await Promise.all(run.loading);current(run);}
   const verify=run.assertCurrent;
   if(verify)await join(run,'verify',()=>bounded(run,verify));
   current(run);check(!run.loading.size&&run.assertCurrent===verify,'校验期间世界书条件扫描已变化');
  }catch(error){fail(run,error);}
 }
 async function scanDone(args){
  const run=active;if(!run)return;
  try{
   await assertReady();current(run);
   check(args.activated?.entries instanceof Map,'宿主激活集合无效');
   // A forged/external replacement is rejected as a whole request; do not try to
   // subtract secret content already used by recursive scanning or token budget.
   for(const e of args.activated.entries.values())if(external(e)||run.decisions.has(key(e))){
    const ref=run.references.get(key(e))?.ref,actual=condition(e);
    check(run.decisions.get(key(e))==='matched'&&!e.disable&&actual?.mode==='external'&&ref&&['provider','ruleRef','ruleVersion'].every(k=>actual[k]===ref[k]),'世界书激活绕过条件门禁，已停止发送');
   }
  }catch(error){fail(run,error);}
 }
 return {begin,end,entriesLoaded,scanDone,assertReady,provider:CONDITION_PROVIDER,describeRules:()=>engine.describeConditionRules(),diagnostics:()=>[...(active?.decisions??[])].map(([k,state])=>({ref:String(active.references.get(k).id),state}))};
}
