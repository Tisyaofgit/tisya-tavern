import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import YAML from 'yaml';
import {formNumberIndex,recordFormCode} from '../engine/form-record-codes.mjs';
import {createChatArchiveStorage,createNativeChatArchiveBooks} from '../engine/chat-archive-book.mjs';
import {Controller,NS,chatKey} from '../engine/controller.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {baseline} from '../engine/config.mjs';
import {createDefaultActivation} from '../default-activation.js';
const copy=structuredClone,tick=()=>new Promise(r=>setImmediate(r));
function fixture(){
 const disk=new Map(),heads=new Map(),tokens=new WeakMap(),files=new Map(),writes=[],settings={};let n=0,token=0;
 const context=chatId=>({chatId,characterId:0,chatMetadata:{world_info:'已有剧情书'},chat:[],extensionSettings:settings,saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}});let c=context('甲');
 const saveHead=(key,value)=>{if(value?.state?.schema&&value?.state?.tables){const head={format:'tisya.workspace-head/1',owner:key,revision:value.local_revision??0,token:'head-'+(++token)};heads.set(key,head);tokens.set(value,head.token);}};
 const base={get:async id=>copy(disk.get(id)),stat:async id=>copy(heads.get(id)),workspaceToken:value=>tokens.get(value),set:async(id,v)=>{disk.set(id,copy(v));saveHead(id,v);},commit:async(id,r,v)=>{const current=disk.get(id);if((current?.local_revision??0)!==r)return false;if((v.local_revision??0)===r){if(JSON.stringify(current)!==JSON.stringify(v))return false;if(!heads.has(id))saveHead(id,v);}else{disk.set(id,copy(v));saveHead(id,v);}return true;}};
 const books={listBooks:async()=>[...files.keys()],readBook:async name=>copy(files.get(name)),writeBook:async(name,data)=>{writes.push(name);files.set(name,copy(data));},deleteBook:async name=>{files.delete(name);}};
 const archive=createChatArchiveStorage({storage:base,books,getContext:()=>c});
 const controller=new Controller({getContext:()=>c,storage:archive.storage,request:async()=>{throw Error('must not settle');},uid:()=>`id-${++n}`});
 const state=()=>({schema:{ACTOR:{fields:[]}},tables:{ACTOR:{}},runtime:{scope:{}}});
 const open=async()=>{const r=await controller.ensureBound(state);await archive.sync();return r;};
 const book=()=>files.get(c.chatMetadata[NS].archive_book.name);
 const manifestRow=b=>Object.values(b.entries).find(e=>e.extensions?.tisyaChatArchive==='tisya.chat-archive/2'&&e.extensions.block_slot===undefined);
 const content=()=>{const b=book(),manifest=JSON.parse(manifestRow(b).content),parts={};
  for(const e of Object.values(b.entries)){const slot=e.extensions?.block_slot;if(slot!==undefined)parts[slot]=JSON.parse(e.content);}
  const bundle=parts.meta;bundle.state={...bundle.state,tables:{}};for(const [slot,v]of Object.entries(parts))if(slot.startsWith('table:'))bundle.state.tables[slot.slice(6)]=v;
  if('journal' in bundle){if('journal' in parts)bundle.journal={...bundle.journal,entries:parts.journal};if('baseline' in parts)bundle.journal={...bundle.journal,baseline_messages:parts.baseline};}
  return {...manifest,bundle};};
 return {disk,files,writes,books,base,archive,controller,state,open,content,context,get c(){return c;},switch(value){c=typeof value==='string'?context(value):value;}};
}
test('opening creates one disabled unified YAML and recovery book; repeat/cold open reuse it',async()=>{
 const f=fixture();await Promise.all([f.open(),f.open()]);const id=f.c.chatMetadata[NS].chat_uid;
 assert.equal(f.files.size,1);assert.equal(f.writes.length,1);assert.equal(f.c.chatMetadata[NS].archive_book.name,'甲');assert.equal(f.c.chatMetadata.world_info,'已有剧情书');assert.deepEqual(f.content().bundle,f.disk.get(id));assert([...f.files.values()].every(book=>Object.values(book.entries).every(row=>row.disable===true)));
 const archiveName=f.c.chatMetadata[NS].archive_book.name,read=f.books.readBook,reads=[];f.books.readBook=async name=>{reads.push(name);if(name!==archiveName)throw Error('unchanged cold open must not rebuild object archives');return read(name);};
 const fresh=createChatArchiveStorage({storage:f.base,books:f.books,getContext:()=>f.c});await fresh.sync();assert.equal(f.writes.length,1);assert.deepEqual(reads,[archiveName]);assert.equal(fresh.status().status,'saved');assert.equal(fresh.status().reused,true);
 const cold=fresh.status().metrics;
 const texts=Object.values(f.files.get(archiveName).entries).filter(row=>row.extensions?.block_slot).map(row=>row.content);
 assert.equal(cold.sharedBlockHashes,2*texts.length-new Set(texts).size);
 assert.equal(cold.checkedBlocks,cold.localHashedBlocks);
 assert(cold.checkedBlocks>0);
});

test('cold validation separately hashes a remote block with different bytes even with the original declared digest',async()=>{
 const f=fixture();await f.open();const name=f.c.chatMetadata[NS].archive_book.name;
 const remote=Object.values(f.files.get(name).entries).find(row=>row.extensions?.block_slot==='table:ACTOR');
 remote.content+=' ';
 const fresh=createChatArchiveStorage({storage:f.base,books:f.books,getContext:()=>f.c});
 await assert.rejects(fresh.sync(),error=>error.cause?.code==='ARCHIVE_BOOK_INVALID');
 assert.equal(f.writes.length,1);
 assert(fresh.status().metrics.sharedBlockHashes>0,'identical blocks still share calculations');
});
test('verified bytes reuse block digests, and a stable local head avoids reopening the full bundle',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,name=f.c.chatMetadata[NS].archive_book.name;
 await f.archive.sync();
 const warm=f.archive.status().metrics;assert.equal(warm.checkedBlocks,0);assert.equal(warm.localHashedBlocks,0);
 assert.equal(warm.localBundleReads,0);assert.equal(warm.writes,0);assert(warm.reusedBlocks>=2);
 assert.equal(warm.parsedRecords,0);assert.equal(warm.reusedRecords,1);
 const bundle=await f.base.get(id);bundle.local_revision++;bundle.state.tables.ACTOR.actor={values:{name:'旅人'}};
 await f.archive.storage.commit(id,bundle.local_revision-1,bundle);
 const changed=f.archive.status().metrics;
 assert.equal(changed.localHashedBlocks,2);assert(changed.localReusedBlocks>0);assert.equal(changed.checkedBlocks,0);
 assert.equal(changed.writes,1);assert.equal(changed.localBundleReads,0);assert.equal(changed.commitBundleReuses,1);
 assert.equal(changed.exactReadbacks,1);assert.deepEqual(f.content().bundle,bundle);
 const diskBlock=Object.values(f.files.get(name).entries).find(row=>row.extensions?.block_slot==='table:ACTOR');
 diskBlock.content+=' ';
 await assert.rejects(f.archive.sync(),error=>error.cause?.code==='ARCHIVE_BOOK_INVALID');
 assert.equal(f.archive.status().metrics.checkedBlocks,1);assert.equal(f.archive.status().metrics.writes,0);
});
test('old chat state is checkpointed without reset or replay',async()=>{
 const f=fixture();f.c.chatMetadata[NS]={chat_uid:'old',owner_chat_key:chatKey(f.c),enabled:true};const old={state:f.state(),local_revision:12,manual_edits:[{keep:'原修改'}]};f.disk.set('old',copy(old));await f.open();assert.deepEqual(f.content().bundle,old);assert.deepEqual(f.disk.get('old'),old);
});
test('deleted checkpoint book is rebuilt from the same local state on retry',async()=>{
 const f=fixture();await f.open();const name=f.c.chatMetadata[NS].archive_book.name,id=f.c.chatMetadata[NS].chat_uid,before=copy(f.disk.get(id));
 f.files.delete(name);await f.archive.sync();
 assert.equal(f.files.size,1);assert.deepEqual(f.content().bundle,before);assert.equal(f.c.chatMetadata[NS].archive_book.name,name);
});
test('independent chats and copied forks receive separate books, parent stays exact',async()=>{
 const f=fixture();await f.open();const a=f.c,book=a.chatMetadata[NS].archive_book.name,before=copy(f.files.get(book));f.switch('乙');await f.open();assert.equal(f.files.size,2);
 const branch=f.context('甲分支');branch.chatMetadata=copy(a.chatMetadata);f.switch(branch);await f.open();assert.equal(f.files.size,3);assert.notEqual(branch.chatMetadata[NS].archive_book.name,book);assert.deepEqual(f.files.get(book),before);
 f.switch(a);await f.open();assert.equal(f.files.size,3);
});
test('concurrent commits checkpoint latest revision without stale overwrite',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,b=copy(f.disk.get(id));await Promise.all([f.archive.storage.commit(id,1,{...b,local_revision:2,n:2}),f.archive.storage.commit(id,2,{...b,local_revision:3,n:3})]);assert.equal(f.content().revision,3);assert.equal(f.content().bundle.n,3);
});
test('an older queued commit does not reuse its bundle after a new head is committed',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,b=f.disk.get(id),stat=f.base.stat;let advance=true;
 f.base.stat=async key=>{if(advance){advance=false;await f.base.commit(id,2,{...b,local_revision:3,winner:true});}return stat(key);};
 await f.archive.storage.commit(id,1,{...b,local_revision:2});
 assert.equal(f.archive.status().metrics.commitBundleReuses,0);assert.equal(f.archive.status().metrics.localBundleReads,1);
 assert.equal(f.content().revision,3);assert.equal(f.content().bundle.winner,true);
});
test('a host that changes table order on write must still pass the full bundle digest',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,b=f.disk.get(id),write=f.books.writeBook;
 f.books.writeBook=async(name,data)=>{const entries=Object.values(data.entries),tables=entries.filter(row=>row.extensions?.block_slot?.startsWith('table:')).reverse();let i=0;return write(name,{...data,entries:Object.fromEntries(entries.map((row,index)=>[index,row.extensions?.block_slot?.startsWith('table:')?tables[i++]:row]))});};
 const bundle={...b,local_revision:2,state:{...b.state,tables:{...b.state.tables,OTHER:{}}}};
 await assert.rejects(f.archive.storage.commit(id,1,bundle),error=>error.cause?.code==='ARCHIVE_BOOK_INVALID');
 assert.equal(f.archive.status().metrics.exactReadbacks,0);assert.deepEqual(f.disk.get(id),bundle);
});
test('book write failure keeps the committed state and retry only syncs',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,write=f.books.writeBook;f.books.writeBook=async()=>{throw Error('disk full');};const next={...f.disk.get(id),local_revision:2,kept:123};
 await assert.rejects(f.archive.storage.commit(id,1,next),e=>e.code==='ARCHIVE_SAVE_FAILED'&&e.databaseCommitReceipt.revision===2);assert.deepEqual(f.disk.get(id),next);assert.equal(f.archive.status().status,'error');assert.equal(f.content().revision,1);
 f.books.writeBook=write;await f.archive.sync();assert.equal(f.content().revision,2);assert.deepEqual(f.content().bundle,next);
});
test('creation saved then acknowledgement failed reuses same book on retry',async()=>{
 const f=fixture(),write=f.books.writeBook;let first=true;f.books.writeBook=async(...args)=>{await write(...args);if(first){first=false;throw Error('response lost');}};
 await assert.rejects(f.open(),/response lost/);await f.open();assert.equal(f.files.size,1);assert.equal(f.writes.length,1);assert.equal(f.archive.status().status,'saved');
});
test('failed metadata binding makes no worldbook and can be retried',async()=>{
 const f=fixture();f.c.saveMetadata=async()=>{if(f.c.chatMetadata[NS]?.archive_book)throw Error('metadata failure');return true;};await assert.rejects(f.open(),/metadata failure/);assert.equal(f.files.size,0);assert.equal(f.c.chatMetadata[NS].archive_book,undefined);f.c.saveMetadata=async()=>true;await f.open();assert.equal(f.files.size,1);
});
test('switch during book save completes only the captured owner',async()=>{
 const f=fixture();await f.open();const a=f.c,id=a.chatMetadata[NS].chat_uid,write=f.books.writeBook;let release,blocked=false;f.books.writeBook=async(...args)=>{if(!blocked){blocked=true;await new Promise(r=>release=r);}await write(...args);};
 const saving=f.archive.storage.commit(id,1,{...f.disk.get(id),local_revision:2});while(!release)await tick();f.switch('乙');release();await saving;assert.equal(f.c.chatMetadata[NS],undefined);assert.equal(f.archive.status(),null);f.switch(a);assert.equal(f.content().revision,2);
});
test('user entries survive updates; corruption, enabled entry and newer archive are rejected',async()=>{
 for(const type of ['extra','corrupt','enabled','newer']){
  const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,book=f.files.get(f.c.chatMetadata[NS].archive_book.name),row=Object.values(book.entries).find(e=>e.extensions?.block_slot===undefined);
  if(type==='extra'){book.custom={kept:true};book.entries[7]={uid:7,content:'用户附记',disable:false};await f.archive.storage.commit(id,1,{...f.disk.get(id),local_revision:2});assert.deepEqual(f.files.get(f.c.chatMetadata[NS].archive_book.name).entries[7],book.entries[7]);continue;}
  if(type==='corrupt')row.content='broken';if(type==='enabled')row.disable=false;
  if(type==='newer'){const v=f.content();await f.base.set(id,{...f.disk.get(id),local_revision:0});assert.equal(v.revision,1);}
  const before=copy(book);await assert.rejects(f.archive.sync(),e=>e.code==='ARCHIVE_SAVE_FAILED');assert.deepEqual(f.files.get(f.c.chatMetadata[NS].archive_book.name),before);
 }
});
test('native adapter flushes, saves immediately, and reads server bytes with no cache',async()=>{
 const calls=[],native={world_names:['存档'],async flushWorldInfoSaves(){calls.push('flush');},async updateWorldInfoList(){calls.push('list');},async saveWorldInfo(name,data,immediate){calls.push(['save',name,immediate]);},async deleteWorldInfo(name){calls.push(['delete',name]);this.world_names=[];}};
 const books=createNativeChatArchiveBooks({native,getContext:()=>({getRequestHeaders:()=>({'x-test':'test'})}),fetchImpl:async(url,options)=>{assert.equal(url,'/api/worldinfo/get');assert.equal(options.cache,'no-store');assert.equal(JSON.parse(options.body).name,'存档');return {ok:true,json:async()=>({entries:{}})};}});
 assert.deepEqual(await books.listBooks(),['存档']);await books.writeBook('存档',{entries:{}});await books.readBook('存档');assert(calls.some(c=>Array.isArray(c)&&c[2]===true));await books.deleteBook('存档');assert(calls.some(c=>Array.isArray(c)&&c[0]==='delete'));
});
for(const lowMemory of [true,false])test('manual archive after confirmed changes, lowMemory='+lowMemory,async()=>{
 const f=fixture(),catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url))),source={prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)};
 const host=createMatrixHost({lowMemory,manualReview:true,getContext:()=>f.c,getSource:()=>source,loadCatalog:async()=>catalog,storage:f.base,archiveBooks:f.books,persistSettings:async()=>true,persistMetadata:async()=>true});
 await host.ensureBound();await host.mutate(e=>{e.registerTable('TEST_ACTOR',[{key:'name',type:'TEXT'},{key:'hp',type:'NUMBER'}]);e.newRecord('TEST_ACTOR',{name:'旅人',hp:10},'actor');});
 const code=recordFormCode(formNumberIndex((await host.export()).state),'TEST_ACTOR','actor');
 assert.ok(code);
 f.c.chat.push({mes:`<reply><body>1 推门受伤。</body><cells>【${code}】\n3：7 | P1</cells><archive/></reply>`});await host.sync();
 assert.equal((await host.export()).state.tables.TEST_ACTOR.actor.values.hp,10);
 const view=await host.listTurnReviews();await host.confirmTurn({...view.reviews[0],contextKey:view.contextKey,expectedRevision:view.revision});
 assert.equal((await host.export()).state.tables.TEST_ACTOR.actor.values.hp,7);
 assert.equal(f.writes.length,0);
 if(lowMemory)await new Promise(resolve=>setTimeout(resolve,140));
 else for(let i=0;i<60&&host.archiveStatus().status!=='prepared';i++)await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(host.archiveStatus().status,lowMemory?'pending':'prepared');
 assert.equal(f.writes.length,0);
 await host.syncArchive();
 assert.equal(f.content().bundle.state.tables.TEST_ACTOR.actor.values.hp,7);
 assert.deepEqual(f.content().bundle,JSON.parse(JSON.stringify(await host.export())));
 assert.equal(host.archiveStatus().status,'saved');
 if(lowMemory)assert.equal(host.archiveStatus().metrics.localBundleReads,1);
 else assert(host.archiveStatus().metrics.preparedBlocks>0);
});

test('chat activation and a verified reopen do not read or write archive books',async()=>{
 const f=fixture(),catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url))),source={prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)};
 const host=createMatrixHost({getContext:()=>f.c,getSource:()=>source,loadCatalog:async()=>catalog,storage:f.base,archiveBooks:f.books,persistSettings:async()=>true,persistMetadata:async()=>true});
 const reads=[],read=f.books.readBook;f.books.readBook=async name=>{reads.push(name);return read(name);};
 await host.ensureBound();await host.event('CHAT_CHANGED');await host.event('CHAT_CHANGED');
 assert.equal(reads.length,0);assert.equal(f.writes.length,0);assert.equal(host.latest().workspaceRestored,true);
});

test('failed explicit archive keeps a working local binding and explicit retry preserves the revision',async()=>{
 const f=fixture(),catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url))),source={prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)};
 const host=createMatrixHost({getContext:()=>f.c,getSource:()=>source,loadCatalog:async()=>catalog,storage:f.base,archiveBooks:f.books,persistSettings:async()=>true,persistMetadata:async()=>true,retryBinding:()=>activation.retry()});
 const activation=createDefaultActivation({getContext:()=>f.c,activatePreset:async()=>({active:true}),ensureBound:options=>host.ensureBound(options)}),write=f.books.writeBook;
 f.books.writeBook=async()=>{throw Error('first save failed');};
 await activation.start();const before=copy(await host.export());
 await assert.rejects(host.syncArchive(),/first save failed/);
 assert.equal(f.c.chatMetadata[NS].enabled,true);assert.deepEqual(await host.export(),before);
 f.books.writeBook=write;await host.syncArchive();await activation.ready();
 assert.deepEqual(f.content().bundle,before);assert.equal(f.files.size,1);
});

test('one changed commit refreshes the book list once across checkpoint and object archives',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,calls=[],list=f.books.listBooks,read=f.books.readBook;
 f.books.listBooks=async()=>{calls.push('list');return list();};f.books.readBook=async name=>{calls.push('read:'+name);return read(name);};
 await f.archive.storage.commit(id,1,{...f.disk.get(id),local_revision:2});
 assert.equal(calls.filter(x=>x==='list').length,1);assert.equal(calls.filter(x=>x.startsWith('read:')).length,3);assert.equal(f.content().revision,2);assert.equal(f.archive.status().status,'saved');
});


test('v1 whole-bundle checkpoints are rebuilt as blocks on the next sync without migration',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,name=f.c.chatMetadata[NS].archive_book.name,v2=copy(f.files.get(name)),bundle=f.disk.get(id);
 // Rebuild the equivalent v1 book: one disabled whole-bundle entry plus a user row.
 const legacy={format:'tisya.chat-archive/1',chat_uid:id,owner_chat_key:chatKey(f.c),revision:bundle.local_revision??0,bundle};
 f.files.set(name,{entries:{0:{uid:0,content:JSON.stringify(legacy),disable:true,extensions:{tisyaChatArchive:'tisya.chat-archive/1'}},7:{uid:7,content:'用户附记',disable:false}}});
 const fresh=createChatArchiveStorage({storage:f.base,books:f.books,getContext:()=>f.c});await fresh.sync();assert.equal(fresh.status().status,'saved');assert.equal(fresh.status().reused,undefined);
 const rebuilt=f.files.get(name);assert(Object.values(rebuilt.entries).some(e=>e.extensions?.tisyaChatArchive==='tisya.chat-archive/2'),'sync rebuilds the legacy book as blocks');assert(!Object.values(rebuilt.entries).some(e=>e.extensions?.tisyaChatArchive==='tisya.chat-archive/1'));assert.equal(rebuilt.entries[7].content,'用户附记');assert.deepEqual(f.content().bundle,bundle);
 // A legacy book holding a newer revision still blocks an older local overwrite.
 f.files.set(name,copy(v2));const newer={...legacy,revision:99};f.files.set(name,{entries:{0:{uid:0,content:JSON.stringify(newer),disable:true,extensions:{tisyaChatArchive:'tisya.chat-archive/1'}}}});
 await assert.rejects(fresh.sync(),/版本较新/);assert.deepEqual(f.files.get(name).entries[0].disable,true);
});


test('renamed chat keeps syncing checkpoints signed with the old owner key',async()=>{
 const f=fixture();await f.open();const oldKey=chatKey(f.c),id=f.c.chatMetadata[NS].chat_uid,bookName=f.c.chatMetadata[NS].archive_book.name,before=copy(f.files.get(bookName));
 // A rename transfers the same chat: new owner key, origin chain attests the old one.
 const renamed=f.context('甲改名');renamed.chatMetadata=copy(f.c.chatMetadata);renamed.chatMetadata[NS]={...renamed.chatMetadata[NS],owner_chat_key:chatKey(renamed),origin_chat_keys:[oldKey]};f.switch(renamed);
 await f.archive.sync();const renamedBook=f.c.chatMetadata[NS].archive_book.name;assert.equal(renamedBook,'甲改名');assert.equal(f.archive.status().status,'saved');assert.equal(f.archive.status().reused,true);assert.deepEqual(f.files.get(renamedBook),before);assert.equal(f.files.has(bookName),false);
 // The next commit rewrites the checkpoint under the new key, self-healing the owner.
 await f.archive.storage.commit(id,1,{...f.disk.get(id),local_revision:2});assert.equal(f.content().owner_chat_key,chatKey(renamed));assert.equal(f.content().revision,2);assert.equal(f.archive.status().status,'saved');
});


test('a checkpoint from an unrelated chat is still rejected after a rename',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,bookName=f.c.chatMetadata[NS].archive_book.name;
 const renamed=f.context('甲改名');renamed.chatMetadata=copy(f.c.chatMetadata);renamed.chatMetadata[NS]={...renamed.chatMetadata[NS],owner_chat_key:chatKey(renamed),origin_chat_keys:['["character",0,"别的聊天"]']};f.switch(renamed);
 await assert.rejects(f.archive.sync(),/存档书属于另一聊天/);assert.equal(f.archive.status().status,'error');assert(f.files.has(bookName));
});

test('a new revision rewrites only the manifest and the dirty blocks',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,name=f.c.chatMetadata[NS].archive_book.name,before=copy(f.files.get(name));
 const next=copy(f.disk.get(id));next.local_revision=2;next.state.tables.ACTOR['r1']={values:{hp:7}};
 await f.archive.storage.commit(id,1,next);
 const bySlot=b=>Object.fromEntries(Object.values(b.entries).filter(e=>e.extensions?.block_slot!==undefined).map(e=>[e.extensions.block_slot,e]));
 const b0=bySlot(before),b1=bySlot(f.files.get(name));
 assert.deepEqual(Object.keys(b1).sort(),Object.keys(b0).sort());
 const moved=Object.keys(b0).filter(slot=>b0[slot].content!==b1[slot].content);
 for(const slot of Object.keys(b0))if(!moved.includes(slot))assert.equal(b1[slot].uid,b0[slot].uid,'unchanged blocks keep their row identity');
 assert.deepEqual(moved.sort(),['meta','table:ACTOR'],'only the revision-bearing meta block and the touched table move');
 assert.equal(f.content().revision,2);assert.deepEqual(f.content().bundle,f.disk.get(id));
});

test('removing a table drops its stale block while other blocks keep their rows',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,name=f.c.chatMetadata[NS].archive_book.name;
 const withPet=copy(f.disk.get(id));withPet.local_revision=2;withPet.state.tables.PET={p1:{values:{name:'团子'}}};await f.archive.storage.commit(id,1,withPet);
 const before=copy(f.files.get(name));assert(Object.values(before.entries).some(e=>e.extensions?.block_slot==='table:PET'));
 const dropped=copy(withPet);dropped.local_revision=3;delete dropped.state.tables.PET;await f.archive.storage.commit(id,2,dropped);
 const after=f.files.get(name);assert(!Object.values(after.entries).some(e=>e.extensions?.block_slot==='table:PET'),'stale blocks are removed with their table');
 const rowOf=(b,slot)=>Object.values(b.entries).find(e=>e.extensions?.block_slot===slot);
 assert.equal(rowOf(after,'table:ACTOR').uid,rowOf(before,'table:ACTOR').uid);assert.equal(rowOf(after,'table:ACTOR').content,rowOf(before,'table:ACTOR').content);
 assert.equal(f.content().revision,3);assert.deepEqual(f.content().bundle,f.disk.get(id));
});

test('unified book projects one stable YAML entry per Matrix record and removes stale rows',async()=>{
 const f=fixture();await f.open();const id=f.c.chatMetadata[NS].chat_uid,name=f.c.chatMetadata[NS].archive_book.name,withRecord=copy(f.disk.get(id));withRecord.local_revision=2;withRecord.state.tables.ACTOR.r1={values:{name:'合成旅人'},states:{name:'known'}};await f.archive.storage.commit(id,1,withRecord);const rows=()=>Object.values(f.files.get(name).entries).filter(row=>row.extensions?.tisyaArchiveRecord==='tisya.archive-record/1');assert.equal(rows().length,2);const record=rows().find(row=>row.extensions.archive_id==='ACTOR#r1'),parsed=YAML.parse(record.content);assert.equal(parsed.record.values.name,'合成旅人');assert.equal(parsed.table.id,'ACTOR');assert(record.disable);const uid=record.uid,next=copy(withRecord);next.local_revision=3;await f.archive.storage.commit(id,2,next);assert.equal(rows().find(row=>row.extensions.archive_id==='ACTOR#r1').uid,uid);const dropped=copy(next);dropped.local_revision=4;delete dropped.state.tables.ACTOR.r1;await f.archive.storage.commit(id,3,dropped);assert(!rows().some(row=>row.extensions.archive_id==='ACTOR#r1'));
});

test('yaml-records-v1 is rebuilt as filtered v2 even when the Matrix revision is unchanged',async()=>{
 const f=fixture();await f.open();const name=f.c.chatMetadata[NS].archive_book.name,book=f.files.get(name),manifest=Object.values(book.entries).find(row=>row.extensions?.tisyaChatArchive==='tisya.chat-archive/2'&&row.extensions.block_slot===undefined),value=JSON.parse(manifest.content);value.record_projection='yaml-records-v1';manifest.content=JSON.stringify(value);book.entries[999]={uid:999,disable:true,content:YAML.stringify({format:'tisya.archive-record/1',kind:'form',archive_id:'M_TYPED_VALUES#legacy',owner:{chat_uid:f.c.chatMetadata[NS].chat_uid,owner_chat_key:chatKey(f.c)}}),extensions:{tisyaArchiveRecord:'tisya.archive-record/1',archive_id:'M_TYPED_VALUES#legacy',kind:'form'}};await f.archive.sync();const after=f.files.get(name),next=JSON.parse(Object.values(after.entries).find(row=>row.extensions?.tisyaChatArchive==='tisya.chat-archive/2'&&row.extensions.block_slot===undefined).content);assert.equal(next.record_projection,'yaml-records-v2');assert(!Object.values(after.entries).some(row=>row.extensions?.archive_id==='M_TYPED_VALUES#legacy'));assert.equal(f.archive.status().status,'saved');
});

test('empty chat binds its own archive, then commits a world and both audiences together without book writes',async()=>{
 const {createExtensionSources,createSource,extensionSourceInspection}=await import('../engine/extension-sources.mjs');
 const f=fixture(),catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const source={prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)};
 const host=createMatrixHost({getContext:()=>f.c,getSource:()=>source,loadCatalog:async()=>catalog,storage:f.base,archiveBooks:f.books,persistSettings:async()=>true,persistMetadata:async()=>true});
 const database={read:host.readDatabase,peek:host.peekDatabase,commit:host.commitDatabase};
 const open=lookupWorld=>createExtensionSources({database,getScope:()=>({chat:f.c.chatId}),lookupWorld});
 const a=f.c;
 const owner=await host.ensureBound();
 assert.equal(a.chatMetadata[NS].archive_book.chat_uid,owner.id);
 assert.equal(a.chatMetadata.world_info,'已有剧情书');
 const editor=open(),draft=await editor.read();
 assert.equal(editor.world().kind,'archive');
 const before=await database.read();
 assert.equal(Object.keys(before.state.tables.T_STATIC_WORLDS??{}).length,0);
 for(const view of ['forum','danmaku']){
  draft[view].sources=[createSource(view,0)];draft[view].enabled=true;
 }
 await editor.save(draft);
 const after=await database.read();
 assert.equal(after.revision,before.revision+1);
 const id=editor.world().id;
 assert.deepEqual(Object.keys(after.state.tables.T_STATIC_WORLDS),[id]);
 assert.ok(!after.state.tables.T_STATIC_WORLDS[id].values.name);
 assert.equal(extensionSourceInspection(after).active,2);
 assert.equal((await open().read()).danmaku.sources[0].name,draft.danmaku.sources[0].name);
 f.switch('新开的会话');await host.ensureBound();
 assert.notEqual(f.c.chatMetadata[NS].archive_book.chat_uid,owner.id);
 await assert.rejects(editor.save(draft),/重新读取|已变化|切换/);
 const next=open(async()=>({id:'card-world',name:'角色世界'}));
 const second=await next.read();assert.equal(second.forum.sources.length,0);
 second.forum=draft.forum;await next.save(second);
 assert.equal((await database.read()).state.tables.T_STATIC_WORLDS['card-world'].values.name,'角色世界');
 assert.deepEqual(f.writes,[]);
 f.switch(a);await host.ensureBound();
 assert.equal((await open().read()).forum.sources.length,1);
});

test('automatic archive link shares owner confirmation, rolls back on a refused save and is retryable',async()=>{
 const f=fixture(),host=createMatrixHost({getContext:()=>f.c,getSource:()=>({prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url))),storage:f.base,archiveBooks:f.books,persistSettings:async()=>true,persistMetadata:async c=>c.saveMetadata()});
 const writes=[];
 f.c.saveMetadata=async()=>{
  const meta=copy(f.c.chatMetadata[NS]);writes.push(meta);
  if(writes.length===2)throw Error('refused');
 };
 await assert.rejects(host.ensureBound(),/refused/);
 const meta=f.c.chatMetadata[NS];
 assert.equal(writes.length,2);assert.equal(writes[0].archive_book,undefined);
 assert.equal(writes[1].archive_book.chat_uid,meta.chat_uid);
 assert.ok(meta.binding_pending);assert.equal(meta.enabled,false);assert.equal(meta.archive_book,undefined);
 const id=meta.chat_uid;
 await host.ensureBound();await host.ensureBound();
 assert.equal(writes.length,3);assert.equal(f.c.chatMetadata[NS].archive_book.chat_uid,id);
 assert.equal(f.c.chatMetadata[NS].enabled,true);assert.deepEqual(f.writes,[]);
});

test('saving sources on a pending reply survives review, new replies, explicit disable and cold reopen',async()=>{
 const {createExtensionSources,createSource,extensionSourceInspection}=await import('../engine/extension-sources.mjs');
 const {reconcile}=await import('../engine/journal.mjs');
 const {captureMessages}=await import('../engine/controller.mjs');
 const f=fixture(),catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const source={prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)};
 const launch=()=>createMatrixHost({manualReview:true,getContext:()=>f.c,getSource:()=>source,loadCatalog:async()=>catalog,
  storage:f.base,archiveBooks:f.books,persistSettings:async()=>true,persistMetadata:async()=>true});
 const host=launch();await host.ensureBound();
 const open=(h=host)=>createExtensionSources({database:{read:h.readDatabase,peek:h.peekDatabase,commit:h.commitDatabase},getScope:()=>({})});
 const reply=n=>({mes:'<reply><body>1 CANARY_SCENE_'+n+'</body><cells/><archive/></reply>'});
 const confirm=async()=>{
  const v=await host.listTurnReviews(),item=v.reviews.find(r=>r.status==='pending');
  const draft={...item,contextKey:v.contextKey,expectedRevision:v.revision,cells:'',archive:''};
  assert.equal((await host.checkTurnReview(draft)).status,'valid');
  assert.equal((await host.confirmTurn(draft)).status,'confirmed');
 };
 f.c.chat.push(reply(1));await host.sync();
 const editor=open(),draft=await editor.read();
 for(const view of ['forum','danmaku'])Object.assign(draft[view],{enabled:true,sources:[createSource(view,0)]});
 draft.forum.sources[0].mode='all';draft.forum.sources[0].name='CANARY_FORUM';
 await editor.save(draft);
 const before=await open().read();
 assert.equal(before.forum.enabled,true);assert.equal(before.danmaku.enabled,true);
 await confirm();
 assert.deepEqual(await open().read(),before);
 const saved=await host.export(),messages=captureMessages(f.c);
 assert.equal(saved.state.runtime.turn_order.length,1);
 assert.ok(saved.state.runtime.revision>1);
 assert.equal(saved.journal.entries.filter(e=>e.role==='manual').length,1);
 const keys=s=>Object.keys(s.tables.T_PREF_EXTENSION_PRESENTATION);
 assert.equal(keys(saved.state).length,2);
 const check=db=>extensionSourceInspection(db);
 const stats=check(await host.readDatabase());
 assert.equal(stats.detached,0);assert.equal(stats.saves,1);assert.equal(stats.active,2);
 assert.doesNotMatch(JSON.stringify(stats),/CANARY|extension-sources:|chat_uid/);
 // Same ID is insufficient if the native reply, its position, or the saved receipt changed.
 for(const history of [[],[{...messages[0],text:reply(7).mes}],[{...messages[0],uid:'other'}]]){
  assert.deepEqual(keys(reconcile(saved,history).bundle.state),[]);
 }
 const altered=copy(saved);Object.values(altered.database_operations)[0].hash='unverified';
 assert.deepEqual(keys(reconcile(altered,messages).bundle.state),[]);
 f.c.chat.push({is_user:true,mes:'继续'},reply(2));await host.sync();
 assert.deepEqual(await open().read(),before);
 const next=open(),off=await next.read();off.danmaku.enabled=false;await next.save(off);
 await confirm();
 const fresh=launch();await fresh.sync();
 const after=await open(fresh).read();
 assert.deepEqual(after.forum,before.forum);
 assert.equal(after.danmaku.enabled,false);
 assert.equal((await fresh.readDatabase()).state.runtime.turn_order.length,2);
 assert.equal(check(await fresh.readDatabase()).detached,0);
});

test('cross-story picker verifies the selected v2 tables and sees no hidden fields or journal',async()=>{
 const f=fixture();
 const {readDossierPeople}=await import('../engine/atlas-transfer.mjs');
 const schema={T_CHAR_DOSSIER:{id:'T_CHAR_DOSSIER',label:'人物原点档案',fields:[{key:'name',label:'显示名称',type:'TEXT'},{key:'true_name',label:'真名',type:'TEXT'}]}};
 await f.controller.ensureBound(()=>({schema,tables:{T_CHAR_DOSSIER:{a:{values:{name:'苏荷',true_name:'CANARY'},states:{name:'known',true_name:'known'}}}},runtime:{scope:{}}}));
 await f.archive.sync();
 const source=f.files.get(f.c.chatMetadata[NS].archive_book.name),before=copy(source);
 const people=await readDossierPeople(source,'target-owner');
 assert.deepEqual(people.map(x=>x.名称),['苏荷']);assert.doesNotMatch(JSON.stringify(people),/CANARY|owner_chat_key|chat_uid/);
 assert.deepEqual(source,before);
 await assert.rejects(()=>readDossierPeople(source,f.c.chatMetadata[NS].chat_uid));
 const block=Object.values(source.entries).find(x=>x.extensions?.block_slot==='table:T_CHAR_DOSSIER');
 block.content+=' ';
 await assert.rejects(()=>readDossierPeople(source,'target-owner'),{code:'ARCHIVE_BOOK_INVALID'});
});
