import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage,chatKey} from '../engine/controller.mjs';
import {initializeState} from '../engine/materials.mjs';
import {baseline} from '../engine/config.mjs';
import {sha256} from '../engine/common.mjs';
import {readJourneyEnvelope} from '../engine/journey-mail-receipt.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {createJourneyMailService} from '../engine/journey-mail-store.mjs';
import {createJourneyMailTurn,acceptedJourneyMail} from '../journey-mail-turn.js';

test('the real final host payload carries one matched mail instruction and never retains it on the next miss or dry run',async()=>{
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const macros=new Map(),ctx={chatId:'mail-integration',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro:(k,f)=>macros.set(k,f)};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=text=>text.replace(/\{\{([^{}]+)\}\}/g,(s,k)=>macros.get(k)?.()??(k==='user'?'user':k==='char'?'char':s));
 let sourceReads=0,inventoryChecks=0;
 const readSource=()=>{sourceReads++;return {worldId:'world',traveler:{id:'p',name:'PRIVATE-NAME'},contacts:[{id:'n',name:'船夫',followed:true,met:true},{id:'dock',name:'掌柜',followed:true,met:true}],inbox:[],plays:[],currentFloor:ctx.chat.length};};
 const turn=createJourneyMailTurn({getContext:()=>ctx,getBinding:()=>({entityId:'p'}),readSource});
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:()=>catalog,
  storage:indexedStorage(new IDBFactory()),persistSettings:async()=>true,persistMetadata:async()=>true,expand,journeyMailTurn:turn,acceptedJourneyMail,afterJourneyMail:()=>({pending:++inventoryChecks===1?1:0})});
 const runtime=new Runtime(initializeState(catalog,{world_ref:'world',session_ref:ctx.chatId,branch_ref:'main'}));
 runtime.newRecord('T_SYS_ENTITIES',{name:'旅人',kind:'character'},'p');runtime.newRecord('T_SYS_ENTITIES',{name:'船夫',kind:'character'},'n');
 runtime.newRecord('T_SYS_ENTITIES',{name:'掌柜',kind:'character'},'dock');
 runtime.newRecord('T_STATIC_ITEMS_SKILLS',{name:'金叶',category:'纪念物',tradeable:true},'g');
 host.register();await host.import({state:runtime.data});
 const service=createJourneyMailService({database:{read:()=>host.readDatabase(),commit:(...a)=>host.commitDatabase(...a)},readSource});
 await service.command('settings',{prefs:{letterChance:100,giftChance:100,speed:'fast'}});
 await service.command('send',{who:'n',title:'晚安',body:'ANON-CONTENT',anonymous:true,clientId:'test-1'});
 async function request(type='normal'){
  if(type==='normal')ctx.chat.push({is_user:true,mes:'继续'});
  await host.before(type);
  const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
  const payload={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
  await host.payloadReady(payload);return payload;
 }
 const payload=await request(), rows=payload.messages.filter(m=>m.content.includes('【信件：'));
 assert.equal(rows.length,1);assert.deepEqual(host.latest().promptAudit.journeyMail,{triggered:true,gift:true,historyCount:1});
 assert.match(rows[0].content,/ANON-CONTENT/);assert.match(rows[0].content,/物品引用：T_STATIC_ITEMS_SKILLS#g/);assert.match(rows[0].content,/【信件：船夫\|匿名】/);assert.doesNotMatch(rows[0].content,/PRIVATE-NAME/);
 const uid=ctx.chat.at(-1).extra.tisya_engine.uid;const evidence={bundle:await host.export(),type:'swipe',contextKey:chatKey(ctx)};
 const replay=await turn(evidence);assert.equal(replay.text,rows[0].content);assert.equal(ctx.chat.at(-1).extra.tisya_engine.uid,uid);
 const raw='<reply><task/><anchor phase="before"/><title>码头|清早|门口|旅途</title><body>1 船靠岸了。</body><anchor phase="after"/><extra>【信件：船夫｜匿名】\n一切安好。</extra><cells/><vars/><archive/><actions/></reply>';
 ctx.chat.push({mes:raw});await host.event('GENERATION_ENDED');
 const saved=await host.export(),coords={contextKey:chatKey(ctx),worldId:'world',uid:ctx.chat.at(-1).extra.tisya_engine.uid,hash:sha256(raw)};
 const env=readJourneyEnvelope(saved.state,coords);assert.equal(env.recipientId,'p');assert.equal(env.recipientLabel,'匿名');assert.equal(env.itemRef,'g');
 assert.equal(readJourneyEnvelope(saved.state,{...coords,hash:sha256(raw+'changed')}),null);
 await service.command('settings',{prefs:{letterChance:0}});
 const before=sourceReads;let next=await request();assert.equal(sourceReads,before);
 assert.equal(next.messages.filter(m=>m.content.includes('【信件：')||m.content.includes('ANON-CONTENT')).length,0);
 await host.event('GENERATION_STOPPED');
 await host.before('normal',{},true);next={messages:[{role:'user',content:'dry'}]};await host.payloadReady(next);assert.equal(sourceReads,before);assert.equal(next.messages.length,1);
 await host.event('GENERATION_STOPPED');
 // A parcel may be awaiting an archived item. Retry settlement after the next
 // normal turn, even when that turn has no new letter instruction at all.
 await service.command('settings',{prefs:{letterChance:100,senderId:'n',recipientId:'dock'}});
 const npc=await request();assert(npc.messages.some(m=>m.content.includes('【信件：船夫|掌柜】')));
 ctx.chat.push({mes:raw.replace('船夫｜匿名','船夫｜掌柜')});await host.event('GENERATION_ENDED');
 assert.equal(inventoryChecks,1);
 await service.command('settings',{prefs:{letterChance:0}});
 await request();ctx.chat.push({mes:raw.replace(/<extra>.*?<\/extra>/s,'<extra/>')});await host.event('GENERATION_ENDED');
 assert.equal(inventoryChecks,2);
});
