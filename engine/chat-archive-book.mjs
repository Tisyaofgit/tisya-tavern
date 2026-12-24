import {clone,digestAsync,sha256Async,fail} from './common.mjs';
import {chatKey,NS} from './controller.mjs';
import {ARCHIVE_RECORD_PROJECTION,archiveRecordDigest,decodeArchiveRecordBook,materializeArchiveRecordBook,projectArchiveRecordBook} from './archive-record-projector.mjs';

// v2 checkpoints are content-addressed blocks: the bundle is split into
// deterministic parts (meta / journal / baseline / one per table), each part
// hashed over its JSON text. A checkpoint rewrites only the manifest and the
// blocks whose content actually changed; unchanged blocks keep their rows.
// v1 whole-bundle checkpoints are not migrated: the next sync rebuilds the
// book as v2 while preserving every non-managed entry.
const FORMAT='tisya.chat-archive/1',FORMAT_V2='tisya.chat-archive/2',MARKER='tisyaChatArchive';
const check=(ok,code,message)=>{if(!ok)fail(code,message);};
const entry=(content)=>({uid:0,key:[],keysecondary:[],comment:'缇斯亚 · 完整聊天存档',content,constant:false,selective:true,selectiveLogic:0,order:100,position:1,disable:true,excludeRecursion:true,preventRecursion:true,probability:100,useProbability:true,depth:0,role:0,extensions:{[MARKER]:FORMAT_V2}});
const blockEntry=(slot,hash,content)=>({uid:0,key:[],keysecondary:[],comment:'缇斯亚 · 存档块 · '+slot,content,constant:false,selective:true,selectiveLogic:0,order:100,position:1,disable:true,excludeRecursion:true,preventRecursion:true,probability:100,useProbability:true,depth:0,role:0,extensions:{[MARKER]:FORMAT_V2,block_slot:slot,block_hash:hash}});
const nextUid=data=>Object.values(data.entries??{}).reduce((n,row)=>{const uid=Number(row.uid);return Number.isSafeInteger(uid)?Math.max(n,uid+1):n;},1);
const HASH_BATCH_SIZE=16;
const recordReceipt=(hash,rows)=>({hash,rows:new Map(rows.map(({archive_id,content,value})=>[archive_id,{content,value}]))});
async function hashBlocks(rows,digestBlock=sha256Async){
 const result=new Map();
 for(let start=0;start<rows.length;start+=HASH_BATCH_SIZE){
  const batch=rows.slice(start,start+HASH_BATCH_SIZE);
  const hashes=await Promise.all(batch.map(([,content])=>digestBlock(content)));
  batch.forEach(([slot],index)=>result.set(slot,hashes[index]));
 }
 return result;
}
async function measure(metrics,key,work){
 const started=performance.now();
 try{return await work();}finally{metrics[key]=Math.round(performance.now()-started);}
}

// Splitting preserves key presence and insertion order: reassembly must
// reproduce the bundle's exact JSON bytes for the manifest hash to hold.
function splitBundle(bundle){
 const meta={...bundle,state:{...bundle.state,tables:{}}};
 const parts=[['meta',meta]];
 if('journal' in meta){
  const journal=meta.journal;
  if('entries' in journal){parts.push(['journal',journal.entries]);meta.journal={...journal,entries:[]};}
  if('baseline_messages' in journal){parts.push(['baseline',journal.baseline_messages]);meta.journal={...meta.journal,baseline_messages:[]};}
 }
 for(const [name,table]of Object.entries(bundle.state?.tables??{}))parts.push(['table:'+name,table]);
 return parts;
}
function assembleBundle(blocks){
 const meta=clone(blocks.get('meta'));
 meta.state={...meta.state,tables:{}};
 for(const [slot,value]of blocks){
  if(slot==='journal')meta.journal={...meta.journal,entries:clone(value)};
  else if(slot==='baseline')meta.journal={...meta.journal,baseline_messages:clone(value)};
  else if(slot.startsWith('table:'))meta.state.tables[slot.slice(6)]=clone(value);
 }
 return meta;
}

// The existing database remains the live owner. This book is its verified,
// non-injecting checkpoint, written through the very same storage boundary.
export function createChatArchiveStorage({storage,books,getContext,manual=false,tasks=null,precompute=true}){
 const owners=new Map(),jobs=new Map(),reports=new Map();
 // One verified checkpoint. A disk read must still prove exact block bytes,
 // including when an external editor leaves the manifest and hash untouched.
 let checkpoint=null,preparation=null,prepareTimer=null;
 function stage(id,bundle){
  const owner=manual?capture(id):owners.get(id);
  reports.set(id,{status:'pending',revision:bundle.local_revision??0,name:owner?.meta.archive_book?.name??null});
  const token=storage.workspaceToken?.(bundle);
  if(prepareTimer!==null)clearTimeout(prepareTimer);
  // The authoritative transaction finished before stage(). Manual sync can
  // always verify it directly without retaining a speculative export.
  if(!precompute){prepareTimer=null;preparation=null;return;}
  const pending={id,key:owner?.key,token,revision:bundle.local_revision??0,ready:null};
  preparation=pending;
  // A newly-created owner is still being verified. Its initial draft
  // will be superseded by reconciliation. Explicit sync still verifies
  // the local store directly when there is no prepared snapshot.
  if(!token||!owner||owner.meta.binding_pending)return;
  prepareTimer=setTimeout(()=>{
   prepareTimer=null;
   if(preparation!==pending||getContext().chatMetadata?.[NS]?.chat_uid!==id)return;
   pending.ready=(async()=>{
    const started=performance.now(),prior=checkpoint?.id===id?checkpoint:null;
    const texts=splitBundle(bundle).map(([slot,part])=>[slot,JSON.stringify(part)]);
    const dirty=texts.filter(([slot,content])=>prior?.blocks.get(slot)?.content!==content),digests=new Map();
    const digestBlock=text=>{if(!digests.has(text))digests.set(text,sha256Async(text));return digests.get(text);};
    const [hash,hashes]=await Promise.all([sha256Async(JSON.stringify(bundle)),hashBlocks(dirty,digestBlock)]);
    const head=await storage.stat?.(id);
    if(preparation!==pending||head?.token!==token||head.revision!==pending.revision)return null;
    const blocks=new Map(texts.map(([slot,content])=>[slot,{content,hash:hashes.get(slot)??prior?.blocks.get(slot)?.hash}]));
    const project=()=>projectArchiveRecordBook(bundle,owner);
    const desired=tasks?await tasks.run('archive-records',{bundle:{state:bundle.state,local_revision:bundle.local_revision},owner:{id:owner.id,key:owner.key}},project):project();
    if(tasks){
     const current=await storage.stat(id);
     if(preparation!==pending||current?.token!==token||current.revision!==pending.revision||getContext().chatMetadata?.[NS]?.chat_uid!==id)return null;
    }
    const saved={bundle,hash,blocks,token,desired};
    if(reports.get(id)?.status==='pending')reports.set(id,{...reports.get(id),status:'prepared',metrics:{preparedBlocks:blocks.size,preparedRecords:desired.length,backgroundPreparationMs:Math.round(performance.now()-started)}});
    return saved;
   })().catch(()=>null);
  // These are speculative export records only. A manual save always
  // reads the committed workspace, including before this timer fires.
  },typeof document==='undefined'?80:4000);
  prepareTimer.unref?.();
 }
 function capture(id){
  const c=getContext(),meta=c.chatMetadata?.[NS],key=chatKey(c);
  if(meta?.chat_uid===id&&meta.owner_chat_key===key){const owner={id,key,c,meta};if(!manual)owners.set(id,owner);return owner;}
  return owners.get(id);
 }
 const bookName=c=>String(c.chatId).replace(/[\\/:*?"<>|\u0000-\u001f]/gu,'_').slice(0,48);
 async function bind(owner){
  const {id,key,c,meta}=owner;
  const guard=()=>{const live=getContext();check(chatKey(live)===key&&live.chatMetadata===c.chatMetadata&&live.chatMetadata?.[NS]===meta,'CHAT_CHANGED','创建存档书期间已切换聊天，请在原聊天重试');};
  const title=bookName(c),prior=meta.archive_book,previousArchive=prior?.chat_uid===id?clone(prior):null;let ref=prior,changed=false;
  if(ref?.chat_uid===id){check([1,2].includes(ref.version)&&typeof ref.name==='string'&&ref.name,'ARCHIVE_BINDING_INVALID','存档书绑定损坏，原数据已保留');if(ref.version!==2||ref.name!==title){ref={...ref,version:2,name:title};changed=true;}}
  else{ref={version:2,chat_uid:id,name:title};changed=true;}
  const refs={archive_book:ref,dossier_book:meta.dossier_book?.chat_uid===id?meta.dossier_book:null,history_book:meta.history_book?.chat_uid===id?meta.history_book:null};if(!changed)return {refs,previousArchive};meta.archive_book=ref;
  guard();try{await c.saveMetadata();guard();}catch(error){if(prior===undefined)delete meta.archive_book;else if(meta.archive_book===ref)meta.archive_book=prior;throw error;}
  return {refs,previousArchive};
 }
 async function decode(data,owner,{assemble=false,verifiedBlocks=null,verifiedRecords=null,metrics=null,digestBlock=sha256Async}={}){
  const managed=Object.values(data?.entries??{}).filter(e=>e.extensions?.[MARKER]);
  const manifest=managed.filter(e=>e.extensions[MARKER]===FORMAT_V2&&e.extensions.block_slot===undefined);
  if(!manifest.length){
   // Legacy v1 single-entry checkpoints stay readable for their revision and
   // conflict checks; the next sync rebuilds the book as blocks.
   const rows=managed.filter(e=>e.extensions[MARKER]===FORMAT);
   check(rows.length===1,'ARCHIVE_BOOK_INVALID','存档书的完整存档条目缺失或重复，原书已保留');
   const row=rows[0];let value;try{value=JSON.parse(row.content);}catch{fail('ARCHIVE_BOOK_INVALID','存档书内容无法解析，原书已保留');}
   check(value.format===FORMAT&&value.chat_uid===owner.id&&(value.owner_chat_key===owner.key||owner.meta?.origin_chat_keys?.includes(value.owner_chat_key)),'ARCHIVE_BOOK_OWNER','存档书属于另一聊天，未覆盖');
   check(row.disable===true&&Number.isSafeInteger(value.revision),'ARCHIVE_BOOK_INVALID','存档书内容或校验不一致，原书已保留');
   return {legacy:true,row,value:{revision:value.revision}};
  }
  check(manifest.length===1,'ARCHIVE_BOOK_INVALID','存档书的存档清单条目缺失或重复，原书已保留');
  const row=manifest[0];let value;try{value=JSON.parse(row.content);}catch{fail('ARCHIVE_BOOK_INVALID','存档清单无法解析，原书已保留');}
  // A rename transfers the same chat under a new owner key; checkpoints
  // written under the old key stay valid while the origin chain attests them.
  check(row.disable===true&&value.format===FORMAT_V2&&value.chat_uid===owner.id&&(value.owner_chat_key===owner.key||owner.meta?.origin_chat_keys?.includes(value.owner_chat_key)),'ARCHIVE_BOOK_OWNER','存档书属于另一聊天，未覆盖');
  check(value.hash_algorithm==='json-sha256'&&typeof value.hash==='string'&&Number.isSafeInteger(value.revision)&&value.blocks&&typeof value.blocks==='object'&&!Array.isArray(value.blocks),'ARCHIVE_BOOK_INVALID','存档清单内容或校验不一致，原书已保留');
  const blocks=managed.filter(e=>e.extensions.block_slot!==undefined),bySlot=new Map(),dirty=[];
  for(const block of blocks){
   const slot=block.extensions.block_slot,hash=block.extensions.block_hash;
   check(block.disable===true&&typeof slot==='string'&&typeof hash==='string'&&typeof block.content==='string'&&Object.hasOwn(value.blocks,slot)&&value.blocks[slot]===hash&&!bySlot.has(slot),'ARCHIVE_BOOK_INVALID','存档块缺失、重复或版本不符，原书已保留');
   const verified=verifiedBlocks?.get(slot);
   if(verified?.hash!==hash||verified.content!==block.content)dirty.push([slot,block.content]);
   bySlot.set(slot,block);
  }
  check(bySlot.size===Object.keys(value.blocks).length,'ARCHIVE_BOOK_INVALID','存档块缺失、重复或版本不符，原书已保留');
  if(metrics){metrics.checkedBlocks+=dirty.length;metrics.reusedBlocks+=bySlot.size-dirty.length;}
  const hashes=await hashBlocks(dirty,digestBlock);
  for(const [slot,hash]of hashes)check(hash===value.blocks[slot],'ARCHIVE_BOOK_INVALID','存档块内容或校验不一致，原书已保留');
  let records;
  if(value.record_projection!==undefined){
   check(['yaml-records-v1',ARCHIVE_RECORD_PROJECTION].includes(value.record_projection),'ARCHIVE_RECORD_INVALID','逐条存档投影版本无效');
   if(value.record_projection===ARCHIVE_RECORD_PROJECTION){
    check(typeof value.record_hash==='string','ARCHIVE_RECORD_INVALID','逐条存档摘要缺失');
    records=decodeArchiveRecordBook(data,owner,{verifiedRows:verifiedRecords?.rows,metrics});
    const same=verifiedRecords?.hash===value.record_hash&&records.length===verifiedRecords.rows.size&&
     records.every(record=>verifiedRecords.rows.get(record.archive_id)?.content===record.content);
    check(same||archiveRecordDigest(records)===value.record_hash,'ARCHIVE_RECORD_INVALID','逐条存档与清单摘要不一致');
   }
  }
  if(!assemble)return {row,value,records};
  // Readback can prove the bundle from the bytes we just wrote. Only table
  // order affects reassembly, because other parts fill existing meta keys.
  if(verifiedBlocks&&dirty.length===0&&verifiedBlocks.size===bySlot.size){
   const tableOrder=slots=>[...slots].filter(slot=>slot.startsWith('table:'));
   const actual=tableOrder(bySlot.keys()),expected=tableOrder(verifiedBlocks.keys());
   if(!bySlot.has('table:__proto__')&&actual.length===expected.length&&actual.every((slot,i)=>slot===expected[i])){
    if(metrics)metrics.exactReadbacks++;
    return {row,value,records};
   }
  }
  const parts=new Map();for(const [slot,block]of bySlot){let part;try{part=JSON.parse(block.content);}catch{fail('ARCHIVE_BOOK_INVALID','存档块内容无法解析，原书已保留');}parts.set(slot,part);}
  const bundle=assembleBundle(parts);
  check(bundle?.state?.schema&&bundle.state.tables&&value.revision===(bundle.local_revision??0)&&await sha256Async(JSON.stringify(bundle))===value.hash,'ARCHIVE_BOOK_INVALID','存档书内容或校验不一致，原书已保留');
  return {row,value,bundle,records};
 }
 function sync(id,committed=null){
  const owner=capture(id);if(!owner)return Promise.resolve(null);
  const previous=jobs.get(id)??Promise.resolve();
  const job=previous.catch(()=>{}).then(async()=>{
   let revision=null,name=null,dossierName=null,historyName=null;
   const metrics={checkedBlocks:0,reusedBlocks:0,parsedRecords:0,reusedRecords:0,localHashedBlocks:0,localReusedBlocks:0,localBundleReads:0,commitBundleReuses:0,exactReadbacks:0,sharedBlockHashes:0,writes:0};
   const hashesByContent=new Map();
   const digestBlock=content=>{
    // Identical bytes share one calculation across both copies and slots.
    // Each slot still proves its own presence, disabling and declared digest.
    const prior=hashesByContent.get(content);
    if(prior){metrics.sharedBlockHashes++;return prior;}
    const digest=sha256Async(content);
    hashesByContent.set(content,digest);
    return digest;
   };
   try{
    const {refs,previousArchive}=await bind(owner),ref=refs.archive_book;name=ref.name;dossierName=refs.dossier_book?.name??null;historyName=refs.history_book?.name??null;
    const prior=checkpoint?.id===id&&checkpoint.key===owner.key&&checkpoint.name===name?checkpoint:null;
    const [head,listed]=await Promise.all([storage.stat?.(id),measure(metrics,'listMs',()=>books.listBooks())]);
    let names=listed;
    if(previousArchive&&previousArchive.name!==name&&names.includes(previousArchive.name)){
     check(typeof books.deleteBook==='function','ARCHIVE_RENAME_UNAVAILABLE','当前宿主不能迁移改名存档书');const oldData=await books.readBook(previousArchive.name);await decode(oldData,owner);
     if(names.includes(name))check(await digestAsync(await books.readBook(name))===await digestAsync(oldData),'ARCHIVE_BOOK_CONFLICT','聊天名称已被另一本世界书占用');
     else await books.writeBook(name,oldData);await books.deleteBook(previousArchive.name);names=await books.listBooks();
    }
    const exists=names.includes(name);
    const usableHead=head?.format==='tisya.workspace-head/1'&&head.owner===id&&typeof head.token==='string'&&head.token;
    const unchanged=exists&&usableHead&&prior?.token===head.token&&prior.revision===head.revision;
    const readLocal=async()=>{
     const queued=preparation;
     if(usableHead&&queued?.id===id&&queued.key===owner.key&&queued.token===head.token&&queued.revision===head.revision&&queued.ready){
      const local=await queued.ready;
      if(local){revision=head.revision;metrics.preparedBlocks=local.blocks.size;metrics.preparedRecords=local.desired.length;return local;}
     }
     // A queued commit is reusable only while its transaction token and
     // revision still match the current workspace head.
     const fromCommit=usableHead&&committed?.token===head.token&&committed.bundle.local_revision===head.revision;
     if(fromCommit)metrics.commitBundleReuses++;else metrics.localBundleReads++;
     const bundle=fromCommit?committed.bundle:await measure(metrics,'localReadMs',()=>storage.get(id));
     check(bundle?.state?.schema&&bundle?.state?.tables,'ARCHIVE_STATE_MISSING','本地存档读取失败，未创建空白替代');
     const localRevision=bundle.local_revision??0;
     revision=localRevision;
     const texts=splitBundle(bundle).map(([slot,part])=>[slot,JSON.stringify(part)]);
     const dirty=texts.filter(([slot,content])=>prior?.blocks.get(slot)?.content!==content);
     metrics.localHashedBlocks=dirty.length;metrics.localReusedBlocks=texts.length-dirty.length;
     const [hash,hashes,after]=await measure(metrics,'localDigestMs',()=>Promise.all([sha256Async(JSON.stringify(bundle)),hashBlocks(dirty,digestBlock),usableHead?storage.stat(id):null]));
     const blocks=new Map(texts.map(([slot,content])=>[slot,{content,hash:hashes.get(slot)??prior?.blocks.get(slot)?.hash}]));
     const token=usableHead&&after?.token===head.token&&after.revision===localRevision?head.token:null;
     return {bundle,hash,blocks,token};
    };
    if(unchanged)revision=prior.revision;
    const readSaved=async()=>{
     if(!exists)return {data:{entries:{}},current:null};
     const data=await measure(metrics,'bookReadMs',()=>books.readBook(name));
     const current=await measure(metrics,'bookVerificationMs',()=>decode(data,owner,{verifiedBlocks:prior?.blocks,verifiedRecords:prior?.records,metrics,digestBlock}));
     return {data,current};
    };
    const [{data,current},initial]=await Promise.all([readSaved(),unchanged?null:readLocal()]);
    // The local head can prove an unchanged source. An outdated remote
    // checkpoint still needs the authoritative bundle to write a copy.
    const local=initial??(current?.value.revision===revision&&current.value.record_projection===ARCHIVE_RECORD_PROJECTION?prior:await readLocal());
    if(local===prior)metrics.localReusedBlocks=local.blocks.size;
    const {bundle,hash,blocks,token}=local;
    const value={format:FORMAT_V2,chat_uid:id,owner_chat_key:owner.key,revision,hash_algorithm:'json-sha256',hash,blocks:Object.fromEntries([...blocks].map(([slot,row])=>[slot,row.hash]))};
    const remember=result=>{checkpoint={id,key:owner.key,name,revision,token,hash,blocks,
     records:recordReceipt(result.value.record_hash,result.records)};};
    if(current){
     check(current.value.revision<=revision,'ARCHIVE_BOOK_NEWER','存档书版本较新，未用本机旧数据覆盖');
     if(!current.legacy&&current.value.revision===revision&&current.value.record_projection===ARCHIVE_RECORD_PROJECTION){
      check(current.value.hash===hash&&Object.keys(current.value.blocks).length===blocks.size&&
       [...blocks].every(([slot,block])=>current.value.blocks[slot]===block.hash),'ARCHIVE_BOOK_CONFLICT','同一版本的本地存档与存档书不同，已保留双方');
      remember(current);reports.set(id,{status:'saved',name,dossier_name:dossierName,history_name:historyName,revision,reused:true,metrics});return clone(reports.get(id));
     }
    }
    reports.set(id,{status:'saving',name,dossier_name:dossierName,history_name:historyName,revision});
    const unified=materializeArchiveRecordBook(data,{bundle,owner,existing:current?.records,desired:local.desired});value.record_projection=ARCHIVE_RECORD_PROJECTION;value.record_hash=unified.hash;
    if(exists){
     const [dataHash,latestHash]=await Promise.all([digestAsync(data),books.readBook(name).then(digestAsync)]);
     check(latestHash===dataHash,'ARCHIVE_BOOK_CONFLICT','保存前存档书被其他页面修改，请重试');
    }
    else check(!(await books.listBooks()).includes(name),'ARCHIVE_BOOK_CONFLICT','创建前出现同名存档书，请重试');
    if(manual&&usableHead){
     const currentHead=await storage.stat(id);
     check(currentHead?.token===token&&currentHead.revision===revision,'ARCHIVE_LOCAL_CHANGED','归档期间本地存档已更新，请重新归档');
    }
    const next=unified.book,wanted=new Set(blocks.keys()),seen=new Set();let uid=nextUid(next);
    for(const [key,row]of Object.entries(next.entries)){
     const marker=row.extensions?.[MARKER],slot=row.extensions?.block_slot;
     if(marker===FORMAT){delete next.entries[key];continue;}
     if(marker!==FORMAT_V2||slot===undefined)continue;
     if(!wanted.has(slot)||seen.has(slot)){delete next.entries[key];continue;}
     seen.add(slot);
     const block=blocks.get(slot);
     if(row.extensions.block_hash!==block.hash||row.content!==block.content)next.entries[key]={...row,content:block.content,extensions:{...row.extensions,block_hash:block.hash}};
    }
    for(const slot of wanted)if(!seen.has(slot)){const block=blocks.get(slot),row=blockEntry(slot,block.hash,block.content);row.uid=uid++;next.entries[row.uid]=row;}
    const manifestRow=(current?.row&&next.entries[current.row.uid])??entry('');if(!next.entries[manifestRow.uid])manifestRow.uid=uid++;manifestRow.content=JSON.stringify(value);next.entries[manifestRow.uid]=manifestRow;
    metrics.writes++;
    await books.writeBook(name,next);
    const verified=await decode(await books.readBook(name),owner,{assemble:true,verifiedBlocks:blocks,
     verifiedRecords:recordReceipt(unified.hash,unified.rows),metrics});
    check(verified.value.revision===revision&&verified.value.hash===value.hash&&verified.value.record_projection===ARCHIVE_RECORD_PROJECTION&&verified.value.record_hash===value.record_hash,'ARCHIVE_BOOK_UNCONFIRMED','存档书写入后回读不一致，请重试同步');
    remember(verified);
    reports.set(id,{status:'saved',name,dossier_name:dossierName,history_name:historyName,revision,objects:unified.counts.dossier,events:unified.counts.history,records:unified.rows.length-1,metrics});return clone(reports.get(id));
   }catch(error){
    if(checkpoint?.id===id)checkpoint=null;
    reports.set(id,{status:'error',name:name??owner.meta.archive_book?.name??null,dossier_name:dossierName??owner.meta.dossier_book?.name??null,history_name:historyName??owner.meta.history_book?.name??null,revision,error:error.message,code:error.code??'ARCHIVE_SAVE_FAILED',metrics});
    const wrapped=Error('本地存档已保留，存档书尚未同步：'+error.message,{cause:error});wrapped.code='ARCHIVE_SAVE_FAILED';wrapped.databaseCommitReceipt={contextKey:owner.key,chat_uid:id,revision};throw wrapped;
   }
  }).finally(()=>{if(jobs.get(id)===job)jobs.delete(id);});jobs.set(id,job);return job;
 }
 const wrapped={get:(...args)=>storage.get(...args),...(storage.stat?{stat:(...args)=>storage.stat(...args)}:{}),...(storage.workspaceToken?{workspaceToken:(...args)=>storage.workspaceToken(...args)}:{}),async set(id,value){if(!manual)capture(id);await storage.set(id,value);if(id.includes(':backup:'))return;if(manual){stage(id,value);return;}await sync(id);},async commit(id,revision,value,options){if(!manual)capture(id);const saved=await storage.commit(id,revision,value,options);if(saved){if(manual){stage(id,value);return saved;}const token=storage.workspaceToken?.(value);await sync(id,token?{token,bundle:value}:null);}return saved;}};
 // Join the controller's final owner confirmation. Do not rename an existing
 // link until explicit sync can check the previous book, or touch native books here.
 function initialLink(c,meta){
  if(meta.archive_book?.chat_uid===meta.chat_uid)return null;
  return {version:2,chat_uid:meta.chat_uid,name:bookName(c)};
 }
 return {storage:wrapped,initialLink,sync:()=>{const id=getContext().chatMetadata?.[NS]?.chat_uid;return id?sync(id):Promise.resolve(null);},status(){const c=getContext(),meta=c.chatMetadata?.[NS];if(!meta||meta.owner_chat_key!==chatKey(c))return null;return clone(reports.get(meta.chat_uid)??{status:'pending',name:meta.archive_book?.chat_uid===meta.chat_uid?meta.archive_book.name:null});}};
}

export function createNativeChatArchiveBooks({native,getContext,fetchImpl=globalThis.fetch}){
 return {
  async listBooks(){await native.flushWorldInfoSaves('tisya_chat_archive_list');await native.updateWorldInfoList();return [...native.world_names];},
  async readBook(name){await native.flushWorldInfoSaves('tisya_chat_archive_read');const response=await fetchImpl('/api/worldinfo/get',{method:'POST',headers:getContext().getRequestHeaders(),body:JSON.stringify({name}),cache:'no-store'});check(response.ok,'ARCHIVE_BOOK_READ','存档书读取失败：'+name+' ('+response.status+')');return response.json();},
  async writeBook(name,data){await native.flushWorldInfoSaves('tisya_chat_archive_save');await native.saveWorldInfo(name,clone(data),true);},
  async deleteBook(name){await native.flushWorldInfoSaves('tisya_chat_archive_delete');if(typeof native.deleteWorldInfo==='function')await native.deleteWorldInfo(name);else{const response=await fetchImpl('/api/worldinfo/delete',{method:'POST',headers:getContext().getRequestHeaders(),body:JSON.stringify({name})});check(response.ok,'ARCHIVE_BOOK_DELETE','存档书删除失败：'+response.status);}await native.updateWorldInfoList();check(!native.world_names.includes(name),'ARCHIVE_BOOK_DELETE','宿主未确认存档书删除');}
 };
}

// Explicit one-book read. Check the selected v2 blocks before parsing them.
// Keep history, phone, private auxiliary sheets and record YAML out of memory.
export async function readDossierCheckpoint(data,currentOwner){
 const rows=Object.values(data?.entries??{}).filter(r=>r.extensions?.[MARKER]===FORMAT_V2);
 const headers=rows.filter(r=>r.extensions.block_slot===undefined);
 const valid=ok=>check(ok,'ARCHIVE_BOOK_INVALID','请选择已同步的缇斯亚存档书，或先在原聊天重新同步');
 valid(headers.length===1&&headers[0].disable===true);
 const head=JSON.parse(headers[0].content);
 valid(head.format===FORMAT_V2&&head.hash_algorithm==='json-sha256'&&head.chat_uid&&head.chat_uid!==currentOwner&&head.owner_chat_key&&Number.isSafeInteger(head.revision));
 const selected=new Set(['meta',...['T_CHAR_DOSSIER','T_SYS_ENTITIES','X_RECORD_META','M_ACCESS_RULES','M_FIELD_REFERENCES','M_LIST_VALUES','M_QUANTITIES','M_UNITS','M_WORLD_TIME','M_CONDITIONS'].map(t=>'table:'+t)]);
 const parts=new Map();
 for(const r of rows){
  const slot=r.extensions.block_slot;
  if(!selected.has(slot))continue;
  valid(r.disable===true&&!parts.has(slot)&&typeof r.content==='string'&&r.extensions.block_hash===head.blocks[slot]&&await sha256Async(r.content)===head.blocks[slot]);
  parts.set(slot,JSON.parse(r.content));
 }
 const meta=parts.get('meta');
 valid(meta?.state?.schema?.T_CHAR_DOSSIER&&parts.has('table:T_CHAR_DOSSIER')&&(meta.local_revision??0)===head.revision);
 const tables={};
 for(const slot of selected)if(slot!=='meta'){
  valid(!Object.hasOwn(head.blocks,slot)||parts.has(slot));
  if(parts.has(slot))tables[slot.slice(6)]=parts.get(slot);
 }
 return {state:{schema:meta.state.schema,runtime:{scope:meta.journal?.scope??meta.state.runtime?.scope},tables},revision:head.revision};
}
