import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Controller, chatKey, NS} from '../engine/controller.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {reconcile} from '../engine/journal.mjs';
import {initializeState, materials} from '../engine/materials.mjs';

// The first ACTOR record is Act01. Row 3 is hp. A reply records its resulting value.
const reply=(hp=7)=>`<reply><body>1 推门受伤。</body><cells format="form">【Act01】
3：${hp} | P1</cells><archive/></reply>`;
async function fixture(){
 const disk=new Map(),ctx={chatId:'lifecycle',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveMetadata:async()=>{},saveChat:async()=>{},saveSettingsDebounced(){},setExtensionPrompt(){}};
 const storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v)),commit:async(k,n,v)=>{if((disk.get(k)?.local_revision??0)!==n)return false;disk.set(k,structuredClone(v));return true;}};
 const options={getContext:()=>ctx,storage,request:async(_,{bundle,messages,scope})=>reconcile(bundle,messages,scope)};
 const controller=new Controller(options),e=new Runtime();e.registerTable('ACTOR',[{key:'name',type:'TEXT'},{key:'hp',type:'NUMBER'}]);e.newRecord('ACTOR',{name:'阿青',hp:10},'u');await controller.attach({state:e.data});
 return {ctx,controller,options,hp:async()=>(await controller.current()).state.tables.ACTOR.u.values.hp};
}
test('stopped complete response remains uncommitted after a late end and cold reopen',async()=>{
 const f=await fixture();f.controller.generating.set(chatKey(f.ctx),true);f.ctx.chat.push({mes:reply()});await f.controller.event('GENERATION_STOPPED');await f.controller.event('GENERATION_ENDED');
 assert.equal(await f.hp(),10);const reopened=new Controller(f.options);await reopened.run();assert.equal(await f.hp(),10);
});
test('editing a stopped draft does not silently accept its commands',async()=>{
 const f=await fixture();f.controller.generating.set(chatKey(f.ctx),true);f.ctx.chat.push({mes:reply()});await f.controller.event('GENERATION_STOPPED');f.ctx.chat[0].mes=reply(6);await f.controller.event('MESSAGE_EDITED',0);assert.equal(await f.hp(),10);
});
test('reroll preparation reads its prior state without rolling back the accepted saved candidate',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.controller.run();assert.equal(await f.hp(),7);
 const preview=await f.controller.run({omitLastAssistant:true,preview:true});assert.equal(preview.bundle.state.tables.ACTOR.u.values.hp,10);assert.equal(await f.hp(),7);
});
test('message arrival during generation cannot settle an unaccepted complete draft',async()=>{
 const f=await fixture();f.controller.generating.set(chatKey(f.ctx),true);f.ctx.chat.push({mes:reply()});await f.controller.event('MESSAGE_RECEIVED',0);assert.equal(await f.hp(),10);
});
test('a stopped swipe retains pending status in its native candidate metadata',async()=>{
 const f=await fixture();f.controller.generating.set(chatKey(f.ctx),true);const m={mes:reply(),swipe_id:0,swipes:[reply()],extra:{},swipe_info:[{extra:{}}]};f.ctx.chat.push(m);await f.controller.event('GENERATION_STOPPED');
 assert(m.swipe_info[0].extra[NS]?.pending_sha256);m.extra=structuredClone(m.swipe_info[0].extra);await new Controller(f.options).run();assert.equal(await f.hp(),10);
 await f.controller.event('MESSAGE_SWIPED',0);assert.equal(await f.hp(),7);assert.equal(m.swipe_info[0].extra[NS]?.pending_sha256,undefined);
});
test('legacy raw archive remains retained without entering current semantic memory',()=>{
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url))),e=new Runtime(initializeState(catalog));
 e.newRecord('T_DYN_EVENTS',{short_code:'e01',title:'门开了',spine_digest:'钥匙转动->门开了'},'event1');
 e.data.runtime.archive=[{rows:[{category:'事件',raw:'事件|e01[傍晚]：钥匙转动->门开了'},{category:'事件',raw:'事件|e01[傍晚]：门后还有一封信'}]}];
 const retained=structuredClone(e.data.runtime.archive),memory=materials(e).tisya_material_memory_archive;assert.equal(memory.split('钥匙转动->门开了').length-1,1);assert.doesNotMatch(memory,/门后还有一封信/);assert.deepEqual(e.data.runtime.archive,retained);
});

test('a stopped reroll retains the previously accepted state across refresh and reopen',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.controller.run();assert.equal(await f.hp(),7);
 await f.controller.beforeGeneration('swipe');f.ctx.chat[0].mes=reply(6);await f.controller.event('GENERATION_STOPPED');await f.controller.run();assert.equal(await f.hp(),7);
 await new Controller(f.options).run();assert.equal(await f.hp(),7);
 await f.controller.event('MESSAGE_SWIPED',0);assert.equal(await f.hp(),6);
});
test('stopping before a replacement arrives leaves the original candidate editable',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.controller.run();await f.controller.beforeGeneration('swipe');await f.controller.event('GENERATION_STOPPED');
 assert.equal(f.ctx.chat[0].extra[NS]?.pending_sha256,undefined);f.ctx.chat[0].mes=reply(8);await f.controller.event('MESSAGE_EDITED',0);assert.equal(await f.hp(),8);
});

test('pending native swipe with new extras keeps its logical message and accepted state',async()=>{
 const f=await fixture(),m={mes:reply(),swipe_id:0,swipes:[reply()],extra:{},swipe_info:[{extra:{}}]};f.ctx.chat.push(m);await f.controller.run();await f.controller.beforeGeneration('swipe');
 m.swipes.push(reply(6));m.swipe_info.push({extra:{}});m.swipe_id=1;m.extra={};m.mes=reply(6);await f.controller.event('GENERATION_STOPPED');await new Controller(f.options).run();assert.equal(await f.hp(),7);
 assert(m.extra[NS].pending_previous);assert.equal(m.extra[NS].uid,m.swipe_info[0].extra[NS].uid);
});

test('editing an accepted earlier reply replays descendants once and survives cold reopen',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply(8)},{is_user:true,mes:'继续'},{mes:reply(5)});
 await f.controller.run();assert.equal(await f.hp(),5);
 const ids=f.ctx.chat.map(m=>m.extra[NS].uid);
 f.ctx.chat[0].mes=reply(9);await f.controller.event('MESSAGE_EDITED',0);
 assert.equal(await f.hp(),5);assert.deepEqual(f.ctx.chat.map(m=>m.extra[NS].uid),ids);
 const reopened=new Controller(f.options);await reopened.event('CHAT_CHANGED');
 const saved=await reopened.current();
 assert.equal(saved.state.tables.ACTOR.u.values.hp,5);
 assert.equal(saved.journal.entries.filter(row=>row.uid===ids[2]).length,1);
 await reopened.run();assert.equal(await f.hp(),5);
 // Removing the descendant must reveal the edited predecessor, not the old 8.
 f.ctx.chat.pop();await reopened.event('MESSAGE_DELETED',2);assert.equal(await f.hp(),9);
});

test('deleting an accepted reply refunds only its effects and permits a fresh reply after reopen',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply(8)},{is_user:true,mes:'继续'},{mes:reply(5)});
 await f.controller.run();assert.equal(await f.hp(),5);
 const removedUid=f.ctx.chat.at(-1).extra[NS].uid;f.ctx.chat.pop();
 await f.controller.event('MESSAGE_DELETED',2);assert.equal(await f.hp(),8);
 const reopened=new Controller(f.options);await reopened.event('CHAT_CHANGED');assert.equal(await f.hp(),8);
 f.ctx.chat.push({mes:reply(4)});await reopened.event('MESSAGE_RECEIVED',2);
 assert.equal(await f.hp(),4);assert.notEqual(f.ctx.chat.at(-1).extra[NS].uid,removedUid);
 await reopened.run();assert.equal(await f.hp(),4);
});

test('unchanged workspace reopen avoids reconcile while a real edit still advances it',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.controller.run();const before=await f.controller.current(),commits=[],commit=f.options.storage.commit;
 f.options.storage.commit=async(...args)=>{commits.push(args);return commit(...args);};let available=true;
 const reopened=new Controller({...f.options,restore:async()=>{if(!available)return null;available=false;return {bundle:structuredClone(before),materials:{},packet:''};}});
 const unchanged=await reopened.run(),after=await reopened.current();assert.equal(unchanged.unchanged,true);assert.equal(unchanged.workspaceRestored,true);assert.equal(after.local_revision,before.local_revision);assert.deepEqual(after,before);assert.equal(commits.length,0);
 f.ctx.chat[0].mes=reply(6);const changed=await reopened.run();assert.equal(changed.bundle.local_revision,before.local_revision+1);assert.equal(await f.hp(),6);
});

test('fork edits and deletes keep the parent state exact across repeated chat switches',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply(7)});await f.controller.run();
 const parent={chatId:f.ctx.chatId,chat:structuredClone(f.ctx.chat),chatMetadata:structuredClone(f.ctx.chatMetadata)};
 const parentBundle=await f.controller.current();
 f.ctx.chatId='lifecycle-fork';f.ctx.chat[0].mes=reply(6);await f.controller.event('CHAT_CHANGED');
 assert.equal(await f.hp(),6);assert.notEqual(f.ctx.chatMetadata[NS].chat_uid,parent.chatMetadata[NS].chat_uid);
 f.ctx.chat=[];await f.controller.event('MESSAGE_DELETED',0);assert.equal(await f.hp(),10);
 const child={chatId:f.ctx.chatId,chat:structuredClone(f.ctx.chat),chatMetadata:structuredClone(f.ctx.chatMetadata)};
 Object.assign(f.ctx,structuredClone(parent));assert.deepEqual(await f.controller.current(),parentBundle);
 await f.controller.event('CHAT_CHANGED');assert.equal(await f.hp(),7);
 Object.assign(f.ctx,structuredClone(child));const reopened=new Controller(f.options);await reopened.event('CHAT_CHANGED');
 assert.equal(await f.hp(),10);
 Object.assign(f.ctx,structuredClone(parent));assert.equal(await f.hp(),7);
});
