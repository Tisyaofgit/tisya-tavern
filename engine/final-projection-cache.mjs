import {REPLY_FORM_PROTOCOL} from './reply-form-ownership.mjs';
import {MAIN_ENUM_REVIEW,FORM_FORMAT_CONTRACT} from '../tables/foundation/form-vocabulary.js';
import {clone,digest,digestAsync,sha256Async,fail} from './common.mjs';

// A reopened chat can have identical messages and still need a newer form.
// Keep the protocol fingerprint on the derived data only, never the save.
// Discard older renderings that could contain internal tags or an unscoped archive.
const projectionVersion='tisya-matrix-final-v4-scoped-materials-1-'+digest([REPLY_FORM_PROTOCOL,FORM_FORMAT_CONTRACT,MAIN_ENUM_REVIEW]);

// The durable workspace is a runtime projection, not a second journal backup.
// Current state and render materials are sufficient for an evidence-matched
// reopen; any replay, historical edit or CAS write must reattach the sole
// authoritative bundle before doing work.
export function compactRuntimeWorkspace(value){
 const bundle=value?.bundle;if(!bundle?.journal)return value;
 return {...value,bundle:{...bundle,journal:{...bundle.journal,entries:[]},workspace_short:'tisya.runtime-workspace/1'}};
}
export async function authoritativeWorkspace(storage,id,bundle){
 if(!bundle?.workspace_short)return bundle;
 if(bundle.workspace_short!=='tisya.runtime-workspace/1')fail('WORKSPACE_FORMAT','短工作区格式无法识别');
 const authoritative=await storage.get(id);if(!authoritative?.state||!Array.isArray(authoritative.journal?.entries))fail('ENGINE_STATE_MISSING','短工作区对应的权威存档无法读取');
 if((authoritative.local_revision??0)!==(bundle.local_revision??0))fail('SAVE_CONFLICT','短工作区与权威存档修订不一致');
 return authoritative;
}

// Derived only: the authoritative store owns a small, transactionally written
// workspace head. A matching head plus native evidence restores the complete
// workspace without reading, canonicalizing or reconciling the large bundle.
// The full input hash remains the compatibility/failure-closed projection key.
export function createFinalProjectionCache({storage,version=projectionVersion,onError=()=>{},persist=value=>value,restore=null,persistDelay=15000,deferPersist=()=>false,tasks=null,ownComputed=false,yieldShared=null,lowMemory=false}){
 let compactAdoptions=0,directProjects=0;
 const memory=new Map(),flights=new Map(),diskReads=new Map(),pendingWrites=new Map(),unsaved=new Set(),prefix='derived:final-projection:';let writeTail=null,warned=false,hits=0,diskHits=0,misses=0,coalesced=0,sharedProjectionReads=0,workspaceHits=0,dirty=0,persistTimer=null;
 // The in-memory key is already a frozen JSON snapshot of the complete
 // Matrix input. Canonicalize it off-thread; never re-read live host state.
 function signatureOf(bytes){
  const direct=()=>digestAsync(JSON.parse(bytes));
  return tasks&&bytes.length>=65536?tasks.run('digest',bytes,direct):direct();
 }
 const warn=error=>{if(!warned){warned=true;onError(Error('最终资料缓存不可用，已改为实时计算：'+error.message));}};
 const key=owner=>prefix+owner;
 function readProjection(owner){
  const pending=diskReads.get(owner);
  if(pending){sharedProjectionReads++;return pending;}
  const task=Promise.resolve().then(()=>storage.get(key(owner))).finally(()=>{if(diskReads.get(owner)===task)diskReads.delete(owner);});
  diskReads.set(owner,task);return task;
 }
 const workspaceKey=input=>JSON.stringify({messages:input.messages,proof:input.proof,playerBinding:input.playerBinding,manualReview:input.manualReview});
 const validHead=(head,owner)=>head?.format==='tisya.workspace-head/1'&&head.owner===owner&&Number.isSafeInteger(head.revision)&&head.revision>=0&&typeof head.token==='string'&&head.token?head:null;
 function remember(owner,inputKey,signature,value){const entry={inputKey,signature,value,workspace:null};memory.delete(owner);memory.set(owner,entry);while(memory.size>(lowMemory||inputKey?.length>=2*1024*1024?1:3)){
   const oldest=memory.keys().next().value;
   // Queue a dirty snapshot before dropping the only reference used by flush.
   persistOwner(oldest);memory.delete(oldest);
  }
  return entry;
 }
 function startWrites(){
  if(writeTail||!pendingWrites.size)return writeTail;
  // Supersede queued writes per owner instead of retaining every historical
  // snapshot in a promise chain. At most the running and latest queued full
  // projections are live; the last write still wins after an older disk await.
  const run=(async()=>{while(pendingWrites.size){const batch=[...pendingWrites.values()];pendingWrites.clear();for(const write of batch)try{await write();}catch(error){warn(error);}}})();
  writeTail=run.finally(()=>{writeTail=null;if(pendingWrites.size)startWrites();});return writeTail;
 }
 function write(owner,task){pendingWrites.set(owner,task);startWrites();return drainWrites();}
 async function drainWrites(){while(writeTail||pendingWrites.size){if(!writeTail)startWrites();await writeTail;}}
 // Commits only dirty-mark their derived snapshot; a trailing timer or an
 // explicit boundary flush (chat switch, page hidden) persists the latest one.
 // A rapid commit chain therefore pays one full snapshot write per owner,
 // not one per commit. A crash inside the window merely falls back to the
 // authoritative reconcile on the next cold open.
 // Let the next committed snapshot supersede a stale, multi-MiB digest.
 // Only defer timer work. Explicit boundaries still drain immediately and a
 // long generation cannot indefinitely starve the cache.
 let persistDeferrals=0,delays=0;
 function schedulePersist(){
  if(persistTimer||!unsaved.size)return;
  persistTimer=setTimeout(()=>{
   persistTimer=null;
   if(!unsaved.size){delays=0;return;}
   if(delays<2&&deferPersist()){
    delays++;persistDeferrals++;schedulePersist();return;
   }
   void flush();
  },persistDelay);
  persistTimer.unref?.();
 }
 function persistOwner(owner){
  const entry=memory.get(owner);if(!entry||!unsaved.has(owner))return;unsaved.delete(owner);
  write(owner,async()=>{
   // Canonical hashing is paid by the boundary flush, never by the commit
   // path. A later adopt cannot change these serialized bytes.
   // Head-only entries deliberately have no full-input digest. Their disk
   // value is eligible only for restoreWorkspace after ALL evidence checks.
   const signature=entry.headOnly?null:entry.signature??await signatureOf(entry.inputKey);
   let workspace=null;
   if(entry.workspace){
    const [evidenceSignature,head]=await Promise.all([sha256Async(entry.workspace.key),typeof storage.stat==='function'?storage.stat(owner):Promise.resolve(null)]);
    const currentHead=validHead(head,owner);
    // A later transaction owns this chat now. Never let an older queued
    // snapshot replace its durable workspace; the newer one flushes after.
    if((entry.headOnly||typeof storage.stat==='function')&&!currentHead)return;
    if(currentHead&&(currentHead.revision!==entry.workspace.revision||entry.workspace.token&&currentHead.token!==entry.workspace.token))return;
    if(memory.get(owner)===entry){entry.signature=signature;entry.workspace={revision:entry.workspace.revision,token:currentHead?.token??null,key:entry.workspace.key,evidenceSignature};}
    workspace=currentHead?{revision:entry.workspace.revision,token:currentHead.token,evidenceSignature}:null;
   }
   await storage.set(key(owner),{format:'tisya.final-projection/4',version,owner,signature,value:persist(entry.value),...(workspace?{workspace}:{})});
  });
 }
 async function flush(){
  delays=0;
  if(persistTimer){clearTimeout(persistTimer);persistTimer=null;}
  for(const owner of[...unsaved])persistOwner(owner);
  await drainWrites();
  if(unsaved.size)schedulePersist();
 }
 // Only skip a lookup, never return a value based on the prefix. The
 // authoritative transaction still supplies the full input for reconcile.
 function freshAppend(owner,input,head){
  const prior=memory.get(owner)?.workspace;
  if(!head||!prior||prior.token!==head.token||prior.revision!==head.revision||
     !Array.isArray(input.messages)||!Array.isArray(input.proof?.nativeMessages))return false;
  const last=input.messages.at(-1),user=input.messages.at(-2);
  if(last?.role!=='assistant'||user?.role!=='user'||!last.uid||!user.uid||last.uid===user.uid)return false;
  if(input.messages.length!==input.proof.nativeMessages.length)return false;
  const prefix=input.messages.slice(0,-2);
  if(prefix.some(m=>m.uid===last.uid||m.uid===user.uid))return false;
  const native=input.proof.nativeMessages;
  if(native.at(-1)?.swipe_id>0||native.at(-1)?.swipes?.length>1)return false;
  return prior.key===workspaceKey({...input,messages:prefix,proof:{...input.proof,nativeMessages:native.slice(0,-2)}});
 }
 async function computeFresh(owner,inputKey,compute,signature=null){
  misses++;const value=await compute(),cached=ownComputed?value:clone(value);
  remember(owner,inputKey,signature,cached);unsaved.add(owner);schedulePersist();return cached;
 }
 async function coldProject(owner,input,inputKey,compute){
  // On a fresh installation there is no digest to compare with. Defer the
  // expensive canonicalization until the normal persistence boundary.
  let row,signature;
  if(!memory.has(owner)){
   try{row=await readProjection(owner);}catch(error){warn(error);}
   if(!row?.value)return computeFresh(owner,inputKey,compute);
  }
  signature=await signatureOf(inputKey);
  const hot=memory.get(owner);if(hot?.signature===signature){hot.inputKey=inputKey;hits++;return hot.value;}
  try{row??=await readProjection(owner);if(row?.format==='tisya.final-projection/4'&&row.version===version&&row.owner===owner&&row.signature===signature&&row.value){diskHits++;const value=restore?await restore(row.value,input,owner):row.value,entry=remember(owner,inputKey,signature,value);if(row.workspace)entry.workspace={...row.workspace,key:workspaceKey(input)};return value;}}catch(error){warn(error);}
  // The host transfers a fresh worker result (or a private reconciliation).
  // Generic callers keep their own input, so they still need a defensive copy.
  return computeFresh(owner,inputKey,compute,signature);
 }
 // A head supplied by the private host reader was read atomically with the
 // unmodified bundle. Include ALL other inputs (particularly mutable host
 // evidence). Generic callers and storage without this proof use full bytes.
 const verifiedFlights=new Map();
 let sharedInputKeys=0,serializedInputs=0,appendProjections=0;
 function share(pending,large){
  coalesced++;
  return pending.then(async value=>{
   if(yieldShared&&large)await yieldShared();
   return clone(value);
  });
 }
 function project(owner,input,compute,readHead=null){
  // A temporary projection is not a committed workspace. The host supplies
  // a private result and shares concurrent view reads above this layer.
  if(lowMemory&&ownComputed){directProjects++;misses++;return Promise.resolve().then(compute);}
  const head=validHead(readHead,owner);
  const proof=head&&input.bundle?.local_revision===head.revision&&!input.bundle.workspace_short
   ?JSON.stringify([owner,head.revision,head.token,{...input,bundle:undefined}]):null;
  const shared=proof&&verifiedFlights.get(proof);
  if(shared){sharedInputKeys++;return share(shared.task,shared.large);}
  // Only the first reader assembles the large canonicalization input. As
  // before, compare exact serialized bytes and give every client its own copy.
  const inputKey=JSON.stringify({version,input}),hot=memory.get(owner);serializedInputs++;
  if(hot?.inputKey===inputKey){hits++;return Promise.resolve(clone(hot.value));}
  const flightKey=owner+'\n'+inputKey,prior=flights.get(flightKey);
  if(prior)return share(prior,inputKey.length>=65536);
  const append=proof&&freshAppend(owner,input,head);
  if(append)appendProjections++;
  const task=(append?computeFresh(owner,inputKey,compute):coldProject(owner,input,inputKey,compute)).finally(()=>{
   if(flights.get(flightKey)===task)flights.delete(flightKey);
   if(proof&&verifiedFlights.get(proof)?.task===task)verifiedFlights.delete(proof);
  });
  flights.set(flightKey,task);
  if(proof)verifiedFlights.set(proof,{task,large:inputKey.length>=65536});
  return task.then(clone);
 }
 // Check an already owned, full review snapshot without copying the cached
 // projection. Never expose cache internals. Require a committed token here.
 function matchesWorkspace(owner,input,head){
  const current=validHead(head,owner),w=memory.get(owner)?.workspace;
  return !!current&&w?.revision===current.revision&&w.token===current.token&&w.key===workspaceKey(input);
 }
 // Read-only consumers only need current forms and phone provenance. Make
 // one private copy per consumer and leave the authoritative journal where
 // it is. Historical reads, reconciliation, and writes keep full restoration.
 async function restoreWorkspace(owner,input,headRead=null,currentOnly=false){
  const copy=value=>clone(currentOnly?compactRuntimeWorkspace(value):value);
  if(typeof storage.stat!=='function'||!Array.isArray(input?.messages)||!input?.proof)return null;
  const evidenceKey=workspaceKey(input);
  try{
   const head=validHead(await (headRead??storage.stat(owner)),owner);if(!head){dirty++;return null;}
   const hot=memory.get(owner),workspace=hot?.workspace;
   // A just-committed adopt has the revision and exact evidence immediately;
   // its random head token is filled by the queued persistence task. An older
   // entry can never satisfy a newer authoritative revision.
   if(workspace?.revision===head.revision&&(workspace.token===null||workspace.token===head.token)&&workspace.key===evidenceKey){hits++;workspaceHits++;return copy(hot.value);}
   if((lowMemory&&workspace)||freshAppend(owner,input,head)){dirty++;return null;}
   const [evidenceSignature,row]=await Promise.all([sha256Async(evidenceKey),readProjection(owner)]);
   if(row?.format==='tisya.final-projection/4'&&row.version===version&&row.owner===owner&&row.value&&row.workspace?.revision===head.revision&&row.workspace?.token===head.token&&row.workspace?.evidenceSignature===evidenceSignature){
    const value=restore?await restore(row.value,input,owner):row.value,entry=remember(owner,null,row.signature,value);entry.workspace={revision:head.revision,token:head.token,key:evidenceKey,evidenceSignature};diskHits++;workspaceHits++;return copy(value);
   }
   dirty++;return null;
  }catch(error){warn(error);dirty++;return null;}
 }
 function adopt(owner,input,value){
  // The controller increments only the authoritative revision after a
  // successful reconcile. Register that committed input against the identical
  // derived result instead of reconciling it again on the first cold reopen.
  // The disk copy is dirty-marked and persisted by the trailing flush, so a
  // commit chain coalesces into a single full snapshot write per owner.
  const expectedToken=typeof storage.workspaceToken==='function'?storage.workspaceToken(input.bundle):null;
  const revision=input.bundle?.local_revision??0;
  // Only a token from the private committed object can stand in for the
  // complete bundle. Never trust a revision alone or persist under a new head.
  if(lowMemory&&!expectedToken){memory.delete(owner);unsaved.delete(owner);return Promise.resolve();}
  const inputKey=lowMemory?null:JSON.stringify({version,input});
  const entry=remember(owner,inputKey,null,clone(lowMemory?compactRuntimeWorkspace(value):value));
  if(lowMemory){entry.headOnly=true;compactAdoptions++;}
  const evidenceKey=workspaceKey(input);
  entry.workspace={revision,token:expectedToken,key:evidenceKey,evidenceSignature:null};
  unsaved.add(owner);schedulePersist();
  return Promise.resolve();
 }
 return {project,restore:restoreWorkspace,matchesWorkspace,adopt,report:()=>({lowMemory,compactAdoptions,directProjects,hits,diskHits,misses,coalesced,sharedInputKeys,serializedInputs,appendProjections,persistDeferrals,sharedProjectionReads,workspaceHits,dirty,pending:memory.size,inflight:flights.size,unsaved:unsaved.size}),flush,clear(owner){memory.delete(owner);unsaved.delete(owner);return write(owner,()=>storage.set(key(owner),null));}};
}
