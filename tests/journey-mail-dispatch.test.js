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

import {WORLDLINE_TABLE,WORLDLINE_RECORD,WORLDLINE_SCHEMA} from '../engine/worldline-config.mjs';

import {designDirection} from '../engine/companion-prompt.mjs';

async function dispatchFixture(manualReview=false,stock=true,theater=false,directions=[]){
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const macros=new Map(),ctx={chatId:'mail-integration',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro:(k,f)=>macros.set(k,f)};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=text=>text.replace(/\{\{([^{}]+)\}\}/g,(s,k)=>macros.get(k)?.()??(k==='user'?'user':k==='char'?'char':s));
 let sourceReads=0,inventoryChecks=0;
 const readSource=()=>{sourceReads++;return {worldId:'world',traveler:{id:'p',name:'PRIVATE-NAME'},contacts:[{id:'n',name:'船夫',followed:true,met:true},{id:'dock',name:'掌柜',followed:true,met:true}],inbox:[],plays:[],currentFloor:ctx.chat.length};};
 const turn=createJourneyMailTurn({getContext:()=>ctx,getBinding:()=>({entityId:'p'}),readSource});
 const options={manualReview,getContractorMessages:async()=>directions,getContext:()=>ctx,getSource:()=>source,loadCatalog:()=>catalog,
  storage:indexedStorage(new IDBFactory()),persistSettings:async()=>true,persistMetadata:async()=>true,expand,journeyMailTurn:turn,acceptedJourneyMail,afterJourneyMail:()=>({pending:++inventoryChecks===1?1:0})};
 const host=createMatrixHost(options);
 const runtime=new Runtime(initializeState(catalog,{world_ref:'world',session_ref:ctx.chatId,branch_ref:'main'}));
 runtime.newRecord('T_SYS_ENTITIES',{name:'旅人',kind:'character'},'p');runtime.newRecord('T_SYS_ENTITIES',{name:'船夫',kind:'character'},'n');
 runtime.newRecord('T_SYS_ENTITIES',{name:'掌柜',kind:'character'},'dock');
 if(stock)runtime.newRecord('T_STATIC_ITEMS_SKILLS',{name:'金叶',category:'纪念物',tradeable:true},'g');
 runtime.data.schema[WORLDLINE_TABLE]??=structuredClone(WORLDLINE_SCHEMA);
 runtime.newRecord(WORLDLINE_TABLE,{worldline_ref:'world',user_ref:'p',theater:{enabled:theater,direction:'TEST-DIRECTION'}},WORLDLINE_RECORD);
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
 return {ctx,host,options,service,turn,request,counts:()=>({sourceReads,inventoryChecks})};
}

test('theater format reaches delivery once and leaves custom direction in world context',async()=>{
 for(const enabled of [true,false]){
  const {request}=await dispatchFixture(false,true,enabled);
  const {messages}=await request();
  const rows=messages.filter(m=>m.content.includes('<theater title='));
  assert.equal(rows.length,Number(enabled));
  if(enabled){
   assert.equal(rows[0].role,'system');
   assert.match(rows[0].content,/本轮在 <extra> 内必写一个/);
   assert.doesNotMatch(rows[0].content,/TEST-DIRECTION/);
   assert.ok(messages.findIndex(m=>m.content.includes('TEST-DIRECTION'))>=0);
   assert.ok(messages.indexOf(rows[0])>messages.findIndex(m=>m.content.includes('TEST-DIRECTION')));
  }
 }
});

test('the real final host payload carries one matched mail instruction and never retains it on the next miss or dry run',async()=>{
 const {ctx,host,service,turn,request,counts}=await dispatchFixture();
 const payload=await request(), rows=payload.messages.filter(m=>m.content.includes('【信件：'));
 assert.equal(rows.length,1);
 assert.equal(rows[0].content.split('信头没有闭合标签').length,2);
 assert.equal(payload.messages.filter(m=>m.content.includes('信头没有闭合标签')).length,1);
 assert.deepEqual(host.latest().promptAudit.journeyMail,{triggered:true,gift:true,historyCount:1});
 assert.match(rows[0].content,/ANON-CONTENT/);assert.match(rows[0].content,/物品引用：T_STATIC_ITEMS_SKILLS#g/);assert.match(rows[0].content,/【信件：船夫\|匿名】/);assert.doesNotMatch(rows[0].content,/PRIVATE-NAME/);
 const uid=ctx.chat.at(-1).extra.tisya_engine.uid;const evidence={bundle:await host.export(),type:'swipe',contextKey:chatKey(ctx)};
 const replay=await turn(evidence);assert.equal(replay.text,rows[0].content);assert.equal(ctx.chat.at(-1).extra.tisya_engine.uid,uid);
 const raw='<reply><task/><anchor phase="before"/><title>码头|清早|门口|旅途</title><body>1 船靠岸了。</body><anchor phase="after"/><extra>【信件：船夫｜匿名】\n一切安好。</extra><cells/><vars/><archive/><actions/></reply>';
 ctx.chat.push({mes:raw});await host.event('GENERATION_ENDED');
 const saved=await host.export(),coords={contextKey:chatKey(ctx),worldId:'world',uid:ctx.chat.at(-1).extra.tisya_engine.uid,hash:sha256(raw)};
 const env=readJourneyEnvelope(saved.state,coords);assert.equal(env.recipientId,'p');assert.equal(env.recipientLabel,'匿名');assert.equal(env.itemRef,'g');
 assert.equal(readJourneyEnvelope(saved.state,{...coords,hash:sha256(raw+'changed')}),null);
 await service.command('settings',{prefs:{letterChance:0}});
 const before=counts().sourceReads;let next=await request();assert.equal(counts().sourceReads,before);
 assert.equal(next.messages.filter(m=>m.content.includes('【信件：')||m.content.includes('信头没有闭合标签')||m.content.includes('ANON-CONTENT')).length,0);
 await host.event('GENERATION_STOPPED');
 await host.before('normal',{},true);next={messages:[{role:'user',content:'dry'}]};await host.payloadReady(next);assert.equal(counts().sourceReads,before);assert.equal(next.messages.length,1);
 await host.event('GENERATION_STOPPED');
 // A parcel may be awaiting an archived item. Retry settlement after the next
 // normal turn, even when that turn has no new letter instruction at all.
 await service.command('settings',{prefs:{letterChance:100,senderId:'n',recipientId:'dock'}});
 const npc=await request();assert(npc.messages.some(m=>m.content.includes('【信件：船夫|掌柜】')));
 ctx.chat.push({mes:raw.replace('船夫｜匿名','船夫｜掌柜')});await host.event('GENERATION_ENDED');
 assert.equal(counts().inventoryChecks,1);
 await service.command('settings',{prefs:{letterChance:0}});
 await request();ctx.chat.push({mes:raw.replace(/<extra>.*?<\/extra>/s,'<extra/>')});await host.event('GENERATION_ENDED');
 assert.equal(counts().inventoryChecks,2);
});

test('manual review retains a real invitation after reload, checks original bytes, and rewinds its receipt with the accepted reply',async()=>{
 const {ctx,host,options,request,service,counts}=await dispatchFixture(true);
 await service.command('settings',{prefs:{senderId:'n',recipientId:'dock'}});
 await request();
 const raw='<reply><body>1 船靠岸了。</body><extra>【信件：船夫|掌柜】\n旅途平安。</extra><cells/><archive/></reply>';
 ctx.chat.push({mes:raw,swipe_id:0});
 const receiving=host.event('GENERATION_ENDED');
 const early=host.listTurnReviews();
 await receiving;
 const saved=await host.export(),coords={contextKey:chatKey(ctx),worldId:'world',uid:ctx.chat.at(-1).extra.tisya_engine.uid,hash:sha256(raw)};
 assert.equal(readJourneyEnvelope(saved.state,coords),null);
 assert(saved.journey_mail_candidates?.[coords.uid]);
 const fresh=createMatrixHost(options);
 async function draft(){const v=await fresh.listTurnReviews();return {...v.reviews.find(r=>r.uid===coords.uid),contextKey:v.contextKey,expectedRevision:v.revision};}
 const initial=await draft();
 const firstView=await early;
 assert.equal(firstView.revision,initial.expectedRevision);
 assert.equal(firstView.reviews.at(-1).uid,initial.uid);
 assert.equal((await host.checkTurnReview({...firstView.reviews.at(-1),expectedRevision:firstView.revision,contextKey:firstView.contextKey})).status,'valid');
 // A rejected form never unlocks the invitation. Editing only the approved
 // form blocks changes the settled reply digest but preserves its native source.
 assert.equal((await fresh.checkTurnReview({...initial,cells:'bad-field',archive:''})).status,'invalid');
 assert.equal(readJourneyEnvelope((await fresh.export()).state,coords),null);
 const native=ctx.chat.at(-1);
 native.mes=raw.replace('旅途平安','候选二');native.swipe_id=1;
 await fresh.event('MESSAGE_SWIPED');
 const other=await draft();await fresh.confirmTurn({...other,cells:'',archive:''});
 assert.equal(readJourneyEnvelope((await fresh.export()).state,{...coords,hash:sha256(native.mes)}),null);
 const rew=await draft();await fresh.rewindTurnReviews(rew);
 native.mes=raw;native.swipe_id=0;await fresh.event('MESSAGE_SWIPED');
 const target=await draft(),input={...target,cells:'',archive:''};
 assert.equal((await fresh.checkTurnReview(input)).status,'valid');
 await fresh.confirmTurn(input);
 const final=await fresh.export(),record=readJourneyEnvelope(final.state,coords);
 assert.equal(record.recipientId,'dock');assert.equal(record.itemRef,'g');assert.equal(counts().inventoryChecks,1);
 const source=Object.values(final.state.runtime.sources).find(s=>s.entry_id===coords.uid);
 assert.notEqual(source.reply_sha256,coords.hash);assert.equal(source.journey_mail_original_sha256,coords.hash);
 await fresh.rewindTurnReviews(await draft());
 assert.equal(readJourneyEnvelope((await fresh.export()).state,coords),null);
});

test('new gifts follow the current item sheet without hard-coded field numbers',async()=>{
 const {request,host}=await dispatchFixture(false,false);
 const {messages}=await request();
 const rows=messages.filter(m=>m.content.includes('【礼物：'));
 assert.equal(rows.length,1);
 const delivery=rows[0].content;
 assert.match(delivery,/领取才入包，禁填礼物背包和转移/);
 assert.match(delivery,/【物品技能配方／1】按简表行号填名称、分类、未鉴定感官描述/);
 assert.doesNotMatch(delivery,/\d+\s*(?:名称|分类|未鉴定感官描述)|T_STATIC_ITEMS_SKILLS#/u);
 const sheet=messages.map(m=>m.content).join('\n').split('@TABLE(物品技能配方)\n【it】')[1]?.split('【')[0];
 assert.ok(sheet);
 for(const field of ['名称','分类','未鉴定感官描述'])assert.match(sheet,new RegExp('^\\d+：'+field,'mu'));
 assert.equal(host.latest().promptAudit.journeyMail.gift,true);
});

test('an unclaimed gift cannot enter the recipient backpack in the same review',async()=>{
 const {earlyParcelHolding}=await import('../engine/journey-mail-reviewed.mjs');
 const candidate={parcelName:'纸笺',envelope:{ownerId:'a',recipientId:'a',gift:true}};
 const after={T_DYN_HOLDINGS_INVENTORY:{h:{values:{item_ref:'i'}}},T_STATIC_ITEMS_SKILLS:{i:{values:{name:'纸笺'}}},
  M_LIST_VALUES:{l:{values:{owner_table:'T_DYN_HOLDINGS_INVENTORY',owner_row_uuid:'h',owner_field:'owner_ref',target_table:'T_SYS_ENTITIES',target_row_uuid:'a'}}}};
 assert.equal(earlyParcelHolding({},after,candidate),true);
 assert.equal(earlyParcelHolding(after,after,candidate),false);
 assert.equal(earlyParcelHolding({},after,{...candidate,parcelName:'书签'}),false);
 after.M_LIST_VALUES.l.values.target_row_uuid='b';
 assert.equal(earlyParcelHolding({},after,candidate),false);
});

test('stop racing generation end with only a user floor does not submit mail or reject an open review',async()=>{
 const {ctx,host,request}=await dispatchFixture(true);
 await request();assert.equal(ctx.chat.at(-1).is_user,true);
 const before=await host.export();
 const end=host.event('GENERATION_ENDED'),pending=host.listTurnReviews({deferCatalog:true});
 const stop=host.event('GENERATION_STOPPED');
 const [,reviews]=await Promise.all([end,pending,stop]);
 assert.ok(!reviews?.reviews.some(r=>r.status==='pending'));
 const after=await host.export();
 assert.deepEqual(after.journey_mail_candidates,before.journey_mail_candidates);
 assert.deepEqual(after.state.tables.X_JOURNEY_MAIL_DELIVERIES,before.state.tables.X_JOURNEY_MAIL_DELIVERIES);
 assert.equal(host.historyPerformanceReport().mailNoReply,1);
});

test('only a scheduled letter with active planning gets the joint delivery reminder',async()=>{
 for(const planning of [false,true]){
  const directions=planning?[{role:'system',content:designDirection({条目:[]},null)}]:[];
  const {request,service,host}=await dispatchFixture(false,false,false,directions);
  const hasNote=messages=>messages.filter(m=>m.content.includes('本轮已经安排投信'));
  const sent=await request();
  assert.equal(hasNote(sent.messages).length,Number(planning));
  if(planning)assert.match(hasNote(sent.messages)[0].content,/【信件：船夫\|匿名】/);
  await host.event('GENERATION_STOPPED');
  await service.command('settings',{prefs:{letterChance:0,giftChance:0,speed:'fast'}});
  assert.equal(hasNote((await request()).messages).length,0);
 }
});
test('重骰新候选通过校验后才保留本次邀请，确认一次只入一封信',async()=>{
 const {ctx,host,request,service}=await dispatchFixture(true);
 await service.command('settings',{prefs:{senderId:'n',recipientId:'dock'}});
 ctx.chat.push({is_user:true,mes:'继续'},{mes:'<reply><body>1 旧稿',swipe_id:0});
 await request('swipe');
 const raw='<reply><body>1 船靠岸了。</body><extra>【信件：船夫|掌柜】\n新候选。</extra><cells/><archive/></reply>';
 const native=ctx.chat.at(-1);native.mes=raw;native.swipe_id=1;
 const pending=host.defer();
 await Promise.all([pending,host.acceptCandidate(),host.acceptCandidate()]);
 assert.equal(host.dispatchReport().context.replyJoined,1);
 const coords={contextKey:chatKey(ctx),worldId:'world',uid:native.extra.tisya_engine.uid,hash:sha256(raw)};
 const saved=await host.export();assert(saved.journey_mail_candidates?.[coords.uid]);
 assert.equal(readJourneyEnvelope(saved.state,coords),null);
 const v=await host.listTurnReviews();
 await host.confirmTurn({...v.reviews.at(-1),cells:'',archive:'',contextKey:v.contextKey,expectedRevision:v.revision});
 const state=(await host.export()).state;
 assert.equal(readJourneyEnvelope(state,coords).recipientId,'dock');
 assert.equal(Object.keys(state.tables.X_JOURNEY_MAIL_DELIVERIES).length,1);
});
