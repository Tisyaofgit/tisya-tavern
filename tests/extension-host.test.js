import test from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';
import {createForumInteractions} from '../engine/forum-interactions.mjs';
import {publicExtraInstructions,createExtensionPresentationService,publicPresentationRequests,phonePresentationProjections,matrixPresentationProjections} from '../extension-host.mjs';
import {presentationReferenceParameter} from '../extension-presentation.mjs';import {formatProse} from '../prose.js';
import {phoneSource} from '../phone-turn-host.js';import {chatKey} from '../engine/controller.mjs';import {digest,sha256} from '../engine/common.mjs';import {inversePatch} from '../engine/journal.mjs';import {databaseSnapshotAtMessage} from '../engine/database-snapshot.mjs';
import {phoneDatabaseReference} from '../engine/phone-database.mjs';import {createPhoneState,preparePhoneTurn,acceptPhoneTurn,phoneSnapshot} from '../phone-core.mjs';import {communicationAccounts,communicationDocuments} from '../social-communication.mjs';
import {publicAccounts,publicDocuments} from '../social-public.mjs';import {mediaAccounts,mediaDocuments} from '../social-media.mjs';
import {builtinExtensionDefinitions,builtinPresentationDefinitions} from '../extension-preferences.mjs';import {fixture} from './fixtures/journey-r4.cjs';
import {startReaderCache,clearReaderCache} from '../reader.js';import {IDBFactory} from 'fake-indexeddb';import {webcrypto} from 'node:crypto';
const context=()=>({chatId:'chat-1',characterId:'character-1',groupId:null});
const row=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))});
const ref=(id='message-1')=>({tableId:'T_DYN_MESSAGE_CONTENT',recordId:id,snapshotId:'@message'});
function setup(kind='text',values={}){
 const w=new Window(),ctx=context(),request={kind,reference:ref()},raw=fixture({body:'前文。\n\n〔消息:'+presentationReferenceParameter(request)+'〕记录〔/消息〕'}),message={mes:raw,extra:{tisya_engine:{uid:'uid-one'}}},state={tables:{T_DYN_MESSAGE_CONTENT:{'message-1':row({kind,text:'当时的正文',visibility:'private',owner_ref:'owner-1',...values})}},runtime:{scope:{session_ref:'chat-1',branch_ref:'main'}}};
 const entry={uid:'uid-one',role:'assistant',signature:digest({uid:'uid-one',role:'assistant',text:raw}),revision:1,settlement_status:'APPLIED',pre_turn_snapshot:{inverse_patch:[]}},bundle={state,journal:{entries:[entry]}};
 const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,phone:{source:phoneSource,snapshot:async()=>null},database:{snapshot:input=>databaseSnapshotAtMessage(bundle,input,chatKey(ctx)),read:()=>{throw Error('historical rendering must not read current');}},getScope:()=>({ownerId:'owner-1',worldId:'tisya-world-1'})});
 return {w,ctx,request,message,state,bundle,service};
}
test('service reads genuine inverse-patch history and never substitutes current database rows',async()=>{
 const s=setup();try{const old=structuredClone(s.state);s.state.tables.T_DYN_MESSAGE_CONTENT['message-1'].values.text='后来的正文';s.bundle.journal.entries.push({uid:'later',revision:1,pre_turn_snapshot:{inverse_patch:inversePatch(old,s.state)}});const options=await s.service.forMessage(s.message);assert.equal(options.projections[0].value.text,'当时的正文');assert.match(options.messageReferences[0].snapshotId,/^matrix:uid-one:1:/);const html=formatProse(s.w.document,s.message.mes.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1],x=>x,{presentation:options});assert.match(html,/当时的正文/);assert.ok(!html.includes('后来的正文'));}finally{await s.w.happyDOM.abort();}
});
test('natural prose receives archive links from its own historical snapshot without a model marker',async()=>{
 const s=setup();try{
  const raw=fixture({body:'阿青回到了渡口。'}),oldMessage=s.message.mes;s.message.mes=raw;
  s.bundle.journal.entries[0].signature=digest({uid:'uid-one',role:'assistant',text:raw});
  s.state.schema={T_SYS_ENTITIES:{id:'T_SYS_ENTITIES',label:'对象',fields:[{key:'name',type:'TEXT'},{key:'kind',type:'TEXT'},{key:'description',type:'LONG_TEXT'}]}};
  s.state.tables.T_SYS_ENTITIES={aqing:row({name:'阿青',kind:'character',description:'当时的简介'})};
  const old=structuredClone(s.state);s.state.tables.T_SYS_ENTITIES.aqing.values.name='后来的名字';s.state.tables.T_SYS_ENTITIES.aqing.values.description='后来的简介';
  s.bundle.journal.entries.push({uid:'later',revision:2,pre_turn_snapshot:{inverse_patch:inversePatch(old,s.state)}});
  const options=await s.service.forMessage(s.message);assert.equal(options.projections.length,0);assert.equal(options.archiveLinks.entries[0].title,'阿青');assert(!JSON.stringify(options.archiveLinks).includes('后来的简介'));
  const body=raw.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1],html=formatProse(s.w.document,body,text=>text,{presentation:options});assert.match(html,/data-tisya-archive-link/);assert.match(html,/当时的简介/);assert(!html.includes('后来的名字'));
  s.message.mes=oldMessage;
 }finally{await s.w.happyDOM.abort();}
});
test('unknown message UID is not invented during a historical read',async()=>{
 const s=setup();try{const message={mes:s.message.mes},before=JSON.stringify(message);await assert.rejects(()=>s.service.forMessage(message),/稳定消息/);assert.equal(JSON.stringify(message),before);}finally{await s.w.happyDOM.abort();}
});
test('public request scanner ignores machine-private blocks, code and authored cards',async()=>{
 const s=setup();try{const p=presentationReferenceParameter(s.request),mark='〔消息:'+p+'〕x〔/消息〕',raw=fixture({body:'<section class="authored">'+mark+'</section>\n<pre><code>'+mark+'</code></pre>',taskExtra:mark,extra:mark});assert.deepEqual(publicPresentationRequests(s.w.document,raw),[]);assert.equal(await s.service.forMessage({mes:raw}),null);}finally{await s.w.happyDOM.abort();}
});
test('private message and linked private media require independent access',async()=>{
 const s=setup('image',{media_ref:'other-photo',visibility:'public'});try{s.state.tables.T_SYS_MEDIA_ASSETS={'other-photo':row({kind:'图像',entity_ref:'owner-other',asset_locator:'https://example.test/PRIVATE_CANARY.png'})};const options=await s.service.forMessage(s.message);assert.deepEqual(options.projections,[]);assert.deepEqual(options.media,[]);assert.ok(!JSON.stringify(options).includes('PRIVATE_CANARY'));}finally{await s.w.happyDOM.abort();}
});
test('actual registered audio URL produces native audio while absent locator stays a transcript',async()=>{
 const s=setup('voice',{media_ref:'voice-1',text:'今晚见。'});try{s.state.tables.T_SYS_MEDIA_ASSETS={'voice-1':row({kind:'音效',entity_ref:'owner-1',asset_locator:'https://example.test/voice.mp3'})};let options=await s.service.forMessage(s.message);assert.equal(options.media[0].url,'https://example.test/voice.mp3');assert.equal(options.projections[0].value.transcript,'今晚见。');s.state.tables.T_SYS_MEDIA_ASSETS['voice-1'].values.asset_locator='local-audio-id';options=await s.service.forMessage(s.message);assert.equal(options.projections[0].value.resourceId,null);assert.equal(options.projections[0].value.resourceUnavailable,true);assert.equal(options.projections[0].value.transcript,'今晚见。');}finally{await s.w.happyDOM.abort();}
});
test('TTS voice definition is not treated as an already generated audio file',async()=>{
 const s=setup('voice',{media_ref:'voice-def'});try{s.state.tables.T_SYS_MEDIA_ASSETS={'voice-def':row({kind:'TTS声线',entity_ref:'owner-1',asset_locator:'https://example.test/model.json'})};const options=await s.service.forMessage(s.message);assert.deepEqual(options.projections,[]);assert.deepEqual(options.media,[]);}finally{await s.w.happyDOM.abort();}
});
test('matrix source ID, UID and raw digest are checked before accepting historical projections',async()=>{
 const s=setup();try{const service=createExtensionPresentationService({document:s.w.document,getContext:()=>s.ctx,phone:{source:phoneSource,snapshot:async()=>null},database:{snapshot:input=>({...databaseSnapshotAtMessage(s.bundle,input,chatKey(s.ctx)),hostMessageSha256:'wrong'})}});await assert.rejects(()=>service.forMessage(s.message),/原文摘要/);}finally{await s.w.happyDOM.abort();}
});
test('context switch during read aborts before another chat receives the projection',async()=>{
 const s=setup();try{const service=createExtensionPresentationService({document:s.w.document,getContext:()=>s.ctx,phone:{source:phoneSource,snapshot:async()=>{s.ctx.chatId='chat-2';return null;}}});await assert.rejects(()=>service.forMessage(s.message),/会话已切换/);}finally{await s.w.happyDOM.abort();}
});
test('physical inventory quantity is never rendered as a cash transfer',async()=>{
 const s=setup('transfer',{transfer_ref:'inventory-move'});try{s.state.tables.T_DYN_TRANSFERS={'inventory-move':row({from_owner_ref:'owner-1',to_owner_ref:'owner-2',quantity:900,unit:'books'})};const options=await s.service.forMessage(s.message);assert.deepEqual(options.projections,[]);}finally{await s.w.happyDOM.abort();}
});
test('phone frame maps exact codec identities and freezes later forum growth',async()=>{
 const w=new Window();try{const ctx=context(),key=chatKey(ctx);let phone=createPhoneState({accounts:{...communicationAccounts,...publicAccounts,...mediaAccounts},documents:[...communicationDocuments,...publicDocuments,...mediaDocuments]},key),reference={...phoneDatabaseReference(['suite','documents','forum-encore'],{root:phone}),snapshotId:'@message'},request={kind:'forum',reference};phone=preparePhoneTurn(phone,{requestId:'request-1',anchorUid:'user-1',at:'2026-11-09T10:00:00Z'}).state;
 const payload={requestId:'request-1',acks:[],blocks:[{type:'forum',thread:'forum-encore',items:[{by:'forum_night',text:'当时的新楼'}]}]},raw=fixture({body:'〔引用:'+presentationReferenceParameter(request)+'〕论坛〔/引用〕',extra:'<phone>'+JSON.stringify(payload)+'</phone>'}),message={mes:raw,extra:{tisya_engine:{uid:'tisya-assistant-1'}}},source=phoneSource(message);phone=acceptPhoneTurn(phone,{...source,raw,at:'2026-11-09T10:00:00Z'}).state;
 const old=JSON.stringify(phoneSnapshot(phone,source.sourceId));phone=preparePhoneTurn(phone,{requestId:'request-2',anchorUid:'user-2',at:'2026-11-09T11:00:00Z'}).state;phone=acceptPhoneTurn(phone,{sourceId:'later:hash',uid:'later',candidate:'hash',raw:'<extra><phone>'+JSON.stringify({requestId:'request-2',acks:[],blocks:[{type:'forum',thread:'forum-encore',items:[{by:'forum_night',text:'未来的新楼'}]}]})+'</phone></extra>',at:'2026-11-09T11:00:00Z'}).state;
 const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,phone:{source:phoneSource,frame:phoneSnapshot,snapshot:async id=>phoneSnapshot(phone,id)},database:{snapshot:()=>{throw Error('exact phone frame was available');}}}),options=await service.forMessage(message);assert.equal(options.projections.length,1);assert.ok(JSON.stringify(options).includes('当时的新楼'));assert.ok(!JSON.stringify(options).includes('未来的新楼'));
 const saved=service.phoneChapter(phone,source.sourceId);
 assert.equal(saved.length,1);assert.equal(saved[0].text,'当时的新楼');
 assert.deepEqual(service.phoneChapter({...phone,selectedSources:[]},source.sourceId),[]);
 const board=createForumInteractions({
  database:{read:async()=>({state:{tables:{}},contextKey:key})},assertCurrent(){},
  readPresentation:()=>service.forMessage(message),getIdentity:()=>({stamp:'active',nativeName:'鹿',config:{}})
 });
 const view=await board.read();
 assert.equal(view.threads.length,1);
 const texts=[...view.threads[0].lines.values()].map(line=>line.text);
 assert(texts.includes('当时的新楼'));assert(!texts.includes('未来的新楼'));
 assert.equal(JSON.stringify(phoneSnapshot(phone,source.sourceId)),old);}finally{await w.happyDOM.abort();}
});
test('actual preference compiler reads selected installed definitions and no other book content',async()=>{
 const w=new Window();try{const ctx=context(),source={book:'beauty',uid:'1',digest:'style-hash'},extension={book:'extensions',uid:'2',digest:'extension-hash'},pref={row_uuid:'pref-1',owner_ref:'owner-1',world_ref:'tisya-world-1',view_id:'forum',enabled:true,audience_kind:'world_fans',enabled_kinds:['text'],style_book:source.book,style_uid:source.uid,style_digest:source.digest,extension_book:extension.book,extension_uid:extension.uid,extension_digest:extension.digest,generate_count:2,display_limit:0,world_sources:[],audience_sources:[],topic_preferences:[]},state={tables:{T_PREF_EXTENSION_PRESENTATION:{'pref-1':row(pref)}}},calls=[];
 const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,database:{read:async()=>({state,revision:4,contextKey:chatKey(ctx)})},getScope:()=>({ownerId:'owner-1',worldId:'tisya-world-1'}),books:{definitions:async id=>{calls.push(id);return id==='beauty'?[{source,definition:builtinPresentationDefinitions()[0]}]:[{source:extension,definition:builtinExtensionDefinitions().find(d=>d.view==='forum')}];}}});const result=await service.compilePreferences();assert.deepEqual(calls,['beauty','extensions']);assert.match(result.prompt,/"count":2/);assert.match(result.prompt,/T_DYN_MESSAGE_CONTENT/);assert.equal(result.compiled[0].display.limit,0);assert.equal(state.tables.T_PREF_EXTENSION_PRESENTATION['pref-1'].values.display_limit,0);
 const entries=[{uid:1,content:'临海'},{uid:2,content:'听潮'}];
 let reads=0;ctx.loadWorldInfo=async()=>{reads++;return {entries};};
 pref.world_sources=entries.map(e=>({kind:'book',book:'地理',uid:String(e.uid),digest:sha256(e.content)}));
 pref.audience_sources=[pref.world_sources[1]];
 const checked=await service.compilePreferences();
 assert.equal(reads,1);
 assert.equal(checked.compiled[0].generation.materials.world.length,2);
 assert.equal(checked.compiled[0].generation.materials.audience.length,1);
 entries[0].content='已改写';
 await assert.rejects(service.compilePreferences(),/不可读取/);assert.equal(reads,2);}finally{await w.happyDOM.abort();}
});
test('media lease releases once on dispose and also releases a stale async response',async()=>{
 const s=setup('voice',{media_ref:'voice-1'});try{s.state.tables.T_SYS_MEDIA_ASSETS={'voice-1':row({kind:'音效',entity_ref:'owner-1',asset_locator:'local-audio-id'})};let released=0;
 const make=(stale=false)=>createExtensionPresentationService({document:s.w.document,getContext:()=>s.ctx,phone:{source:phoneSource,snapshot:async()=>null},database:{snapshot:input=>databaseSnapshotAtMessage(s.bundle,input,chatKey(s.ctx))},getScope:()=>({ownerId:'owner-1'}),readMedia:async({contextKey})=>{if(stale)s.ctx.chatId='new-chat';return [{id:'voice-1',kind:'audio',url:'blob:https://example.test/real-audio',contextKey,allowed:true}];},releaseMedia:()=>{released++;}});
 const options=await make().forMessage(s.message);assert.equal(options.media.length,1);options.dispose();options.dispose();assert.equal(released,1);await assert.rejects(()=>make(true).forMessage(s.message),/会话已切换/);assert.equal(released,2);
 }finally{await s.w.happyDOM.abort();}
});
test('preferences from a different output configuration are not read or compiled',async()=>{
 const w=new Window();try{const ctx=context(),state={tables:{T_PREF_EXTENSION_PRESENTATION:{other:row({row_uuid:'other',view_id:'forum',enabled:true,audience_kind:'world_fans',output_config_ref:'output-other',enabled_kinds:['text'],generate_count:2,display_limit:2})}}};
 const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,database:{read:async()=>({state,revision:1,contextKey:chatKey(ctx)})},getScope:()=>({outputConfigId:'output-current'}),books:{definitions:()=>{throw Error('should not read unused definitions');}}});const out=await service.compilePreferences();assert.deepEqual(out.compiled,[]);assert.equal(out.prompt,'');}finally{await w.happyDOM.abort();}
});
test('stored extension block joins only its authorized child rows and preserves floors',()=>{
 const state={tables:{T_DYN_EXTENSION_BLOCKS:{b:row({kind:'forum',title:'已存讨论',visibility:'public'})},T_DYN_EXTENSION_ITEMS:{a:row({block_ref:'b',floor:2,text:'公开楼层',visibility:'public'}),b:row({block_ref:'b',floor:7,text:'PRIVATE_CANARY',visibility:'private',owner_ref:'other'}),c:row({block_ref:'b',floor:9,text:'DELETED_CANARY',deleted:true,visibility:'public'}),d:row({block_ref:'unrelated',floor:1,text:'OTHER_BLOCK',visibility:'public'})}},runtime:{scope:{}}},reference={tableId:'T_DYN_EXTENSION_BLOCKS',recordId:'b',snapshotId:'matrix:one'},snapshot={state,revision:1,contextKey:'ctx',snapshotId:'matrix:one'},before=JSON.stringify(state),result=matrixPresentationProjections(snapshot,{sourceId:'matrix:one',contextKey:'ctx',scope:{ownerId:'owner'},requests:[{kind:'forum',reference}]});
 assert.deepEqual(result.projections[0].value.items.map(r=>r.floor),[2,9]);assert.ok(!JSON.stringify(result).includes('PRIVATE_CANARY'));assert.ok(!JSON.stringify(result).includes('DELETED_CANARY'));assert.ok(!JSON.stringify(result).includes('OTHER_BLOCK'));assert.equal(JSON.stringify(state),before);
});
test('presentation view settings use peek and hide cards without rewriting historical records',async()=>{
 const s=setup();try{const preference={row_uuid:'p',view_id:'messages',enabled:true,enabled_kinds:['text'],display_limit:0,generate_count:0},current={state:{tables:{T_PREF_EXTENSION_PRESENTATION:{p:row(preference)}}},revision:5,contextKey:chatKey(s.ctx)};let reads=0;
 const service=createExtensionPresentationService({document:s.w.document,getContext:()=>s.ctx,phone:{source:phoneSource,snapshot:async()=>null},database:{snapshot:input=>databaseSnapshotAtMessage(s.bundle,input,chatKey(s.ctx)),peek:async()=>current,read:()=>{reads++;throw Error('current replay must not run');}},getScope:()=>({ownerId:'owner-1'})});const before=JSON.stringify(s.bundle),options=await service.forMessage(s.message);assert.equal(options.configs.messages.display.limit,0);const html=formatProse(s.w.document,s.message.mes.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1],x=>x,{presentation:options});assert.ok(!html.includes('当时的正文'));assert.match(html,/前文/);assert.equal(reads,0);assert.equal(JSON.stringify(s.bundle),before);}finally{await s.w.happyDOM.abort();}
});
test('actual old news and live documents map their real text and author/seconds fields',()=>{
 const phone=createPhoneState({accounts:{...communicationAccounts,...publicAccounts,...mediaAccounts},documents:[...communicationDocuments,...publicDocuments,...mediaDocuments]},'ctx'),snapshot={frame:{sourceId:'source'},suite:phone.suite},requests=[['news-audio','news'],['live-encore','danmaku']].map(([id,kind])=>({kind,reference:{...phoneDatabaseReference(['suite','documents',id],{root:phone}),snapshotId:'source'}})),result=phonePresentationProjections(snapshot,{sourceId:'source',contextKey:'ctx',requests});
 assert.equal(result.length,2);assert.ok(result.find(r=>r.kind==='news').value.paragraphs.length);const live=result.find(r=>r.kind==='danmaku');assert.equal(live.value.items[0].atSeconds,0);assert.ok(live.value.items[0].author);assert.match(live.value.title,/演示素材/);
});
test('sequential message rendering shares one workspace peek until evidence or revision changes',async()=>{
 const s=setup(),listeners=new Set();let peeks=0;s.ctx.chat=[s.message];s.ctx.chatMetadata={integrity:'chat-proof'};
 const raw=fixture({body:'阿青回到了渡口。'});s.message.mes=raw;s.bundle.journal.entries[0].signature=digest({uid:'uid-one',role:'assistant',text:raw});
 const service=createExtensionPresentationService({document:s.w.document,getContext:()=>s.ctx,phone:{source:phoneSource,snapshot:async()=>null},database:{peek:async()=>{peeks++;return {state:s.state,revision:1,contextKey:chatKey(s.ctx)};},snapshot:input=>databaseSnapshotAtMessage(s.bundle,input,chatKey(s.ctx)),subscribe:fn=>listeners.add(fn)}});
 try{
  await service.forMessage(s.message);await service.forMessage(s.message);assert.equal(peeks,1,'sequential replies must not each clone the full workspace');
  s.message.mes=fixture({body:'同一条消息已被原地编辑。'});await service.forMessage(s.message);assert.equal(peeks,2,'in-place native evidence must invalidate the shared read');
  for(const notify of listeners)notify();await service.forMessage(s.message);assert.equal(peeks,3,'an authoritative revision notice must invalidate unchanged visible evidence');
  s.message.swipes=[s.message.mes,'other'];await service.forMessage(s.message);assert.equal(peeks,4);
  s.message.swipes[1]='changed';await service.forMessage(s.message);assert.equal(peeks,5);
  service.invalidate();await service.forMessage(s.message);assert.equal(peeks,6);
 }finally{await s.w.happyDOM.abort();}
});

test('automatic archive links survive a cold service, invalidate by revision and clear on demand',async()=>{
 const s=setup(),cache=startReaderCache({indexedDB:new IDBFactory(),crypto:webcrypto}),listeners=new Set();let snapshots=0,revision=7;
 try{
  const raw=fixture({body:'阿青回到了渡口。'});s.message.mes=raw;s.message.send_date='fixed';s.message.name='角色';s.bundle.journal.entries[0].signature=digest({uid:'uid-one',role:'assistant',text:raw});
  s.state.schema={T_SYS_ENTITIES:{id:'T_SYS_ENTITIES',label:'对象',fields:[{key:'name',type:'TEXT'},{key:'kind',type:'TEXT'},{key:'description',type:'LONG_TEXT'}]}};
  s.state.tables.T_SYS_ENTITIES={aqing:row({name:'阿青',kind:'character',description:'当时的简介'})};
  const database={peek:async()=>({state:s.state,revision,contextKey:chatKey(s.ctx)}),snapshot:input=>{snapshots++;return databaseSnapshotAtMessage(s.bundle,input,chatKey(s.ctx));},subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},read:()=>{throw Error('historical rendering must not read current');}};
  const make=()=>createExtensionPresentationService({document:s.w.document,getContext:()=>s.ctx,phone:{source:phoneSource,snapshot:async()=>null},database,getScope:()=>({ownerId:'owner-1',worldId:'tisya-world-1'})});
  const hot=await make().forMessage(s.message);assert.equal(hot.archiveLinks.entries[0].title,'阿青');assert.equal(snapshots,1);await cache.flush();
  const cold=await make().forMessage(s.message);assert.equal(cold.archiveLinks.entries[0].title,'阿青');assert.equal(snapshots,1,'cold service must reuse the persisted link index without replaying the snapshot');
  revision=8;for(const notify of listeners)notify();const changed=await make().forMessage(s.message);assert.equal(changed.archiveLinks.entries[0].title,'阿青');assert.equal(snapshots,2,'a new authoritative revision must be verified again');
  await clearReaderCache();const cleared=await make().forMessage(s.message);assert.equal(cleared.archiveLinks.entries[0].title,'阿青');assert.equal(snapshots,3,'cleared derived data must not be treated as current');
 }finally{await cache.dispose();await s.w.happyDOM.abort();}
});
test('公开展示指令复用启用的实际编号，不显示未授权或关闭的来源',()=>{
 const sample=(mode,name,view='forum')=>({view,source:{mode,name}});
 const groups=new Map([['F1',sample('levels','CANARY1')],['F2',sample('public','港口"风声')],['D1',sample('all','CANARY2','danmaku')],['D2',sample('public','报时','danmaku')]]);
 const s=publicExtraInstructions({prompt:'live',groups},[{view:'news',prompt:'active'},{view:'notice',prompt:''}]);
 assert.match(s,/<forum source_key="F2" name="港口&quot;风声">/);
 assert.match(s,/<danmaku source_key="D2"/);assert.match(s,/<news>/);
 assert.doesNotMatch(s,/CANARY|<notice>|F1|D1|<settlement>/);
 assert.equal(publicExtraInstructions({prompt:'',groups},[]),'');
});
