import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runtime} from '../engine/runtime.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {finishMatrixGeneration} from '../engine/lifecycle.mjs';
import {baseline} from '../engine/config.mjs';
import {NS} from '../engine/controller.mjs';
const clone=structuredClone;
const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
const reply=(cost=3)=>`<reply><body>1 推门受伤。</body><cells>【Act01】\n3：${10-cost} | P1</cells><archive/></reply>`;
async function fixture(){
 const disk=new Map(),macros=new Map();const ctx={chatId:'tisya-host-life',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro:(k,f)=>macros.set(k,f)};
 const storage={get:async k=>clone(disk.get(k)),set:async(k,v)=>disk.set(k,clone(v)),commit:async(k,n,v)=>{if((disk.get(k)?.local_revision??0)!==n)return false;disk.set(k,clone(v));return true;}};
 const source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)},expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(s,k)=>macros.get(k)?.()??(k==='user'?'user':k==='char'?'char':s));
 const options={getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand};
 const host=createMatrixHost(options);host.register();const e=new Runtime();e.registerTable('ACTOR',[{key:'name',type:'TEXT'},{key:'hp',type:'NUMBER'}]);e.newRecord('ACTOR',{name:'阿青',hp:10},'u');await host.import({state:e.data});
 async function start(type='normal'){await host.before(type);const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier)),payload={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};await host.payloadReady(payload);return payload;}
 return {host,ctx,options,start,hp:async()=>(await host.export()).state.tables.ACTOR.u.values.hp};
}
for(const accept of [true,false])test(`delayed communication cannot change an already ${accept?'adopted':'rejected'} reroll`,async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.host.sync();const original=clone(f.ctx.chat[0]);await f.start('swipe');f.ctx.chat[0].mes=reply(4);
 let release;const pending=new Promise(r=>release=r);let delegated=false;
 const finishing=finishMatrixGeneration({host:f.host,revision:{ended:mode=>{assert.equal(mode,'matrix');delegated=true;return true;},stopped(){assert.fail('not stopped');}},communication:{ended(){},finishNative:()=>pending},onError:e=>{throw e;}});
 assert(delegated);assert(f.ctx.chat[0].extra[NS].pending_sha256);assert.equal(await f.hp(),7);
 if(accept)await f.host.acceptCandidate();else{Object.assign(f.ctx.chat[0],original);await f.host.sync();}
 assert.equal(await f.hp(),accept?6:7);release();await finishing;await new createMatrixHost(f.options).sync();assert.equal(await f.hp(),accept?6:7);assert.equal(f.ctx.chat[0].extra[NS].pending_sha256,undefined);
});
test('reroll acceptance waits for the pending native save even with no invitation',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.host.sync();await f.start('swipe');
 const last=f.ctx.chat[0],slow=Promise.withResolvers();last.mes=reply(4);
 const saves=[];
 f.ctx.saveChat=async()=>{
  saves.push(!!last.extra[NS].pending_sha256);
  if(saves.length===1)await slow.promise;
 };
 const pending=f.host.defer(),accepted=f.host.acceptCandidate(),duplicate=f.host.acceptCandidate();
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(saves,[true]);slow.resolve();
 await Promise.all([pending,accepted,duplicate]);
 assert.deepEqual(saves,[true,false]);assert.equal(await f.hp(),6);
 assert.equal(f.host.dispatchReport().context.replyJoined,1);
});
test('the very first generation after a chat fork inherits the parent story configuration',async()=>{
 const f=await fixture(),settings=f.host.config.read();settings.story.play={choices:{N02:'N02-C'}};await f.host.config.save(settings);
 const parent=f.ctx.chatMetadata[NS].owner_chat_key;f.ctx.chatId='forked-host-life';f.ctx.chat.push({is_user:true,mes:'继续'});
 const payload=await f.start(),system=payload.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert(f.ctx.chatMetadata[NS].origin_chat_keys.includes(parent));assert.match(system,/PERSON:=第二人称互动叙事/);
});

test('manual edit after a new user input saves once and survives replay and cold reopen',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:reply()});await f.host.sync();f.ctx.chat.push({is_user:true,mes:'调整为20'});
 await f.host.mutate(e=>e.set('阿青.hp',20));assert.equal(await f.hp(),20);
 f.ctx.chat[0].mes=reply(4);await f.host.event('MESSAGE_EDITED',0);assert.equal(await f.hp(),20);await new createMatrixHost(f.options).sync();assert.equal(await f.hp(),20);
});
