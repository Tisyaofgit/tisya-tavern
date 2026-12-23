import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {chatKey} from '../engine/controller.mjs';
import {createExtensionPresentationService,matrixPresentationProjections} from '../extension-host.mjs';
import {createSource,normalizePlan} from '../engine/extension-sources.mjs';
import {sourceEvidence,compileSourceGroups,stampSourceGroups} from '../engine/extension-generation.mjs';
import {sha256} from '../engine/common.mjs';
import {EXTENSION_BLOCK_SCHEMA as block,EXTENSION_ITEM_SCHEMA as item,renderPresentation} from '../extension-presentation.mjs';
import {EXTENSION_PREFERENCE_TABLE as prefs} from '../extension-preferences.mjs';
import {modelFieldAllowed} from '../engine/prompt-boundary.mjs';
const entry='main/example@1',line='渡口刚刚宣布开市。',scope={worldId:'w',ownerId:'p',outputConfigId:null};
function sample(){
 const state={schema:{[block.id]:block,[item.id]:item},runtime:{scope:{world_ref:'w',branch_ref:'main',session_ref:'s',audience:'author'},turn_order:[entry],
  sources:{[entry]:{branch:'main',body_raw:line,body_sha256:sha256(line),fragments:[{paragraph_id:'P1',chunk_text:line}],settlement:{}}}},
  tables:{T_STATIC_WORLDS:{w:{}},[prefs]:{},[block.id]:{},[item.id]:{}}};
 const evidence=sourceEvidence(state,scope);
 for(const v of ['forum','danmaku']){
  const sources=[createSource(v,0),createSource(v,1)];
  state.tables[prefs][v]={values:{row_uuid:v,owner_ref:'p',world_ref:'w',view_id:v,
   source_plan:normalizePlan(v,{enabled:true,sources,materials:evidence.map(m=>m.ref)})}};
 }
 return {state,evidence};
}
test('actual host sends the second draft once with shared evidence, independent zero counts, and original fallback',async()=>{
 const {state,evidence}=sample();assert.equal(evidence.length,1);
 const w=new Window(),ctx={chatId:'c',characterId:'char',groupId:null};
 try{
  const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,getScope:()=>scope,
   database:{peek:async()=>({contextKey:chatKey(ctx),revision:1,state})}});
  const read=async()=>(await service.compilePreferences()).prompt;
  const result=await read();
  assert.equal(result.split(line).length,2);assert.equal(result.split('[EXTENSION.CONFIG]').length,2);
  const {views}=JSON.parse(result.split('\n')[1]);assert.equal(views.length,2);
  assert.deepEqual(views.flatMap(v=>v.sources.map(s=>s.source)),['F1','F2','D1','D2']);assert.match(result,/title,text,source_key/);
  const f=state.tables[prefs].forum.values.source_plan,d=state.tables[prefs].danmaku.values.source_plan;
  f.enabled=false;assert.ok(!(await read()).includes('F1'));d.sources[0].count=0;assert.ok(!(await read()).includes('D1'));
  d.materials=[];assert.match(await read(),/D2/);assert.ok(!(await read()).includes(line));f.enabled=true;state.runtime.scope.branch_ref='fork';assert.equal(await read(),'');
  assert.ok(!service.contract.includes('title,text,source_key'));
 }finally{w.close()}
});
test('source field is writable only on blocks, changed evidence and revoked permissions do not return a historical title',()=>{
 const {state,evidence}=sample();
 const f=block.fields.find(f=>f.key==='source_key');
 assert.equal(modelFieldAllowed(f,block),true);assert.equal(modelFieldAllowed(f,{id:'X_OTHER'}),false);
 const values={kind:'forum',title:'CANARY_TITLE',text:'投影',source_key:'F1',visibility:'public'};
 state.tables[block.id].b={values,metadata:{}};
 const changes=[{tableId:block.id,recordId:'b',values}];
 const plan=state.tables[prefs].forum.values.source_plan;
 assert.equal(stampSourceGroups(state,changes,scope).rejected,0);
 const snapshot={state:structuredClone(state),contextKey:'k',snapshotId:'src'};
 const options={contextKey:'k',sourceId:'src',scope,requests:[{kind:'forum',reference:{tableId:block.id,recordId:'b',snapshotId:'src'}}],liveState:state};
 const read=()=>matrixPresentationProjections(snapshot,options).projections;
 assert.equal(read().length,1);assert.ok(JSON.stringify(read()).includes('路人广场'));
 plan.sources[0].voice='已改';assert.equal(read().length,1);
 plan.materials=[];assert.deepEqual(read(),[]);
 plan.materials=[evidence[0].ref];state.runtime.sources[entry].body_raw='替换';assert.deepEqual(read(),[]);
 assert.deepEqual(sourceEvidence(state,scope),[]);
});
test('unknown or mixed group ids are quarantined. Deleted authors and quote labels stay hidden',()=>{
 const {state}=sample(),values={kind:'forum',visibility:'public',source_key:'D1'};
 state.tables[block.id].b={values,metadata:{}};
 assert.equal(stampSourceGroups(state,[{tableId:block.id,recordId:'b',values}],scope).rejected,1);
 const reference={tableId:block.id,recordId:'post',snapshotId:'s'},request={reference,kind:'forum'};
 const html=renderPresentation(request,{contextKey:'k',projections:[{...request,allowed:true,contextKey:'k',value:{title:'正题',items:[
  {id:'a',deleted:true,floor:1,text:'CANARY_POST',author:'CANARY_AUTHOR'},
  {id:'b',floor:2,text:'回复',quote:{floor:1,label:'CANARY_LABEL'}}]}}]});
 assert.ok(!html.includes('CANARY'));assert.match(html,/#1/);
});
test('empty or invalid authority never emits a generation group',()=>{
 const {state}=sample();state.schema[block.id]={...block,fields:block.fields.filter(f=>f.key!=='source_key')};
 assert.equal(compileSourceGroups(state,scope).prompt,'');
});

test('real Matrix sheets accept a source key, stamp the producing version, and keep disabled templates out of the model form',async()=>{
 const {Runtime}=await import('../engine/runtime.mjs'),{initializeState}=await import('../engine/materials.mjs');
 const {readFileSync}=await import('node:fs'),{acceptReply}=await import('../engine/reply.mjs');
 const {prepareMatrixSheets}=await import('../tables/foundation/engine.js');
 const {EXTENSION_PREFERENCE_SCHEMA}=await import('../extension-preferences.mjs');
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const e=new Runtime(initializeState(catalog,{world_ref:'w',session_ref:'s',branch_ref:'main',audience:'author'}));
 for(const t of [EXTENSION_PREFERENCE_SCHEMA,block])for(const f of t.fields)if(!e.data.schema[t.id].fields.some(old=>old.key===f.key))e.declareField(t.id,f);
 e.newRecord('T_STATIC_WORLDS',{name:'试验世界'},'w');
 const reply=(body,cells='')=>'<reply><title>渡口</title><body>1 '+body+'</body><extra/>'+(cells?'<cells>'+cells+'</cells>':'<cells/>')+'<vars/><archive/><actions/></reply>';
 acceptReply(e,reply(line),'baseline');
 const s=createSource('forum',0),m=sourceEvidence(e.data);assert.equal(m.length,1);
 const plan=normalizePlan('forum',{enabled:true,materials:[m[0].ref],sources:[s]});
 e.newRecord(prefs,{view_id:'forum',world_ref:'w',source_plan:plan},'settings');
 const config=compileSourceGroups(e.data);assert.ok(config.prompt.includes('F1'));
 const c=prepareMatrixSheets({state:e.data},{operationId:'example',kind:'rows',task:'main',mode:'revise'});
 const t=c.catalog.templates.find(t=>t.id===block.id);
 assert.ok(c.formSections.find(z=>z.tableId===block.id).text.includes('当轮来源'));
 assert.ok(!c.formSections.find(z=>z.tableId===prefs)?.text.includes('扩展来源配置'));
 const values={kind:'forum',title:'今日茶楼',text:'有人看见了吗？',source_key:'F1',visibility:'public'};
 const text='【'+t.label+'／1】\n'+Object.entries(values).map(([key,v])=>{const f=t.fields.find(f=>f.key===key);return f.row+' '+f.label+'：'+v+' | P1'}).join('\n');
 const raw=reply('岸边新开了一家茶楼。',text);
 const receipt=acceptReply(e,raw,'news');
 assert.equal(receipt.result.operations[0].status,'COMMITTED',JSON.stringify(receipt.result.operations));
 const [id,row]=Object.entries(e.rows(block.id))[0];assert.equal(row.metadata.extension_group.sourceId,s.id);
 const snapshot={state:e.data,contextKey:'c',snapshotId:'m'};
 const p=matrixPresentationProjections(snapshot,{sourceId:'m',contextKey:'c',liveState:e.data,requests:[{kind:'forum',reference:{tableId:block.id,recordId:id}}]});
 assert.equal(p.projections[0]?.value.sourceName,s.name);
 // Exercise the precise pointers written by acceptReply with no inline markup.
 const ctx={chatId:'demo',characterId:'card'},contextKey=chatKey(ctx),w=new Window();
 const message={mes:raw,extra:{tisya_engine:{uid:'news'}}};
 const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,database:{
  peek:async()=>({contextKey,revision:2,state:e.data}),
  snapshot:async({sourceId})=>({...snapshot,contextKey,revision:1,sourceId,uid:'news',hostMessageSha256:sha256(raw)})
 }});
 try{
  const read=await service.forMessage(message);
  assert.deepEqual(read?.audienceEntries,['forum']);
  assert.equal(read.projections[0].value.title,'今日茶楼');
  await read.dispose();
 }finally{await w.happyDOM.abort()}
});

test('the live evidence resolver separates selected tiers and approved private facts, filters record and field revocation',()=>{
 const {state}=sample(),src=state.runtime.sources[entry];
 const material=(tableId,id,field,text,extra)=>{
  state.schema[tableId]??={id:tableId,fields:[{key:field,type:'TEXT'}]};
  const record={metadata:{[field]:{source_pointer:{source_key:entry,body_sha256:src.body_sha256}}},values:{[field]:text,...extra}};
  (state.tables[tableId]??={})[id]=record;return record;
 };
 material('T_CHAR_SECRETS','low','fact_proposition','L1_CANARY',{lock_level:'L1'});
 material('T_CHAR_SECRETS','high','fact_proposition','L3_CANARY',{lock_level:'L3'});
 const privateText=material('T_DYN_MESSAGE_CONTENT','mine','text','PRIVATE_CANARY',{visibility:'private',owner_ref:'p'});
 material('T_DYN_MESSAGE_CONTENT','foreign','text','DENIED_CANARY',{visibility:'private',owner_ref:'other'});
 const refs=sourceEvidence(state,scope);assert.equal(refs.length,4);
 const f=state.tables[prefs].forum.values.source_plan,d=state.tables[prefs].danmaku.values.source_plan;
 f.materials=d.materials=refs.map(m=>m.ref);f.sources[1].mode='levels';f.sources[1].levels=['L3'];d.sources[1].mode='all';
 const build=options=>compileSourceGroups(state,scope,options).prompt;
 const raw=build(),v=JSON.parse(raw.split('\n')[1]);
 const byGroup=v.views.flatMap(x=>x.sources).map(s=>s.evidence.map(k=>v.evidence[k].scope));
 assert.deepEqual(byGroup,[['public'],['public','L3'],['public'],['public','private','L1','L3']]);
 assert.ok(!raw.includes('DENIED_CANARY'));
 assert.ok(!build({authorizeRecord:({recordId})=>recordId!=='high'}).includes('L3_CANARY'));
 state.schema.T_CHAR_SECRETS.fields[0].program_owned=true;
 privateText.metadata.text.source_pointer.source_key='other@2';
 assert.ok(!build().includes('_CANARY'));
});
test('forum routing checks both historical and current target grants without publishing raw evidence',()=>{
 const {state,evidence}=sample(),values={kind:'forum',title:'一期',text:'打招呼',source_key:'F1',visibility:'public'};
 state.tables[prefs].forum.values.source_plan.sources[1].channels=['scene','notice'];
 state.tables[block.id].a={values,metadata:{}};
 stampSourceGroups(state,[{tableId:block.id,recordId:'a',values}],scope);
 const snapshot={state:structuredClone(state),contextKey:'k',snapshotId:'src'};
 const options={contextKey:'k',sourceId:'src',scope,requests:[{kind:'forum',reference:{tableId:block.id,recordId:'a',snapshotId:'src'}}],liveState:state};
 const routes=()=>matrixPresentationProjections(snapshot,options).projections[0].value.forumRoutes;
 assert.equal(routes().length,1);assert.equal(routes()[0].allowed,true);
 assert(!JSON.stringify(routes()).includes(evidence[0].ref));
 const dest=state.tables[prefs].forum.values.source_plan.sources[1];
 dest.channels=['scene'];assert.equal(routes()[0].allowed,false);dest.channels=['scene','notice'];
 dest.enabled=false;assert.deepEqual(routes(),[]);
 dest.enabled=true;dest.show=0;assert.deepEqual(routes(),[]);
 dest.show=2;snapshot.state.tables[prefs].forum.values.source_plan.sources[1].enabled=false;
 assert.deepEqual(routes(),[]);
});
test('non-public items suppress cross-group routes even for an owner who may read the original',()=>{
 const {state}=sample(),values={kind:'forum',title:'公开区',text:'发言',source_key:'F1',visibility:'public'};
 state.tables[block.id].origin={values,metadata:{}};
 state.tables[item.id].answer={values:{block_ref:'origin',floor:1,text:'私人回复',visibility:'private',owner_ref:'p'}};
 stampSourceGroups(state,[{tableId:block.id,recordId:'origin',values}],scope);
 const snapshot={state:structuredClone(state),contextKey:'k',snapshotId:'src'};
 const options={contextKey:'k',sourceId:'src',scope,requests:[{kind:'forum',reference:{tableId:block.id,recordId:'origin',snapshotId:'src'}}],liveState:state};
 const result=matrixPresentationProjections(snapshot,options).projections[0].value;
 assert.equal(result.items.length,1);assert.deepEqual(result.forumRoutes,[]);
});

test('audience choices use only the existing identity field, deduplicate public evidence and have no authority of their own',async()=>{
 const {builtinSourceBook}=await import('../engine/extension-source-book.mjs');
 const {setAudience}=await import('../engine/extension-sources.mjs');
 const {state,evidence}=sample(),pack=builtinSourceBook();
 for(const kind of ['forum','danmaku']){
  const s=pack.sources.find(x=>x.view===kind&&x.realm==='高维');
  setAudience(s,'高维',['读者','玩家'],'只看片段');
  state.tables[prefs][kind].values.source_plan=normalizePlan(kind,{enabled:true,sources:[s],templates:pack.sources.filter(x=>x.view===kind&&x!==s),materials:evidence.map(x=>x.ref)});
 }
 const w=new Window(),ctx={chatId:'c',characterId:'char',groupId:null};
 try{
  const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,getScope:()=>scope,
   database:{peek:async()=>({contextKey:chatKey(ctx),revision:1,state})}});
  const result=(await service.compilePreferences()).prompt;
  const out=JSON.parse(result.split('\n')[1]);assert.equal(Object.keys(out.evidence).length,1);
  assert.equal(result.split('[EXTENSION.CONFIG]').length,2);assert.equal(out.views.length,2);
  for(const v of out.views){
   assert.equal(v.sources.length,1);
   assert.equal(v.sources[0].identity,'高维 · 读者、玩家｜只看片段');
   assert.ok(!('realm' in v.sources[0]||'members' in v.sources[0]));
  }
  assert.doesNotMatch(result,/街巷闲谈|本地读报会|各有各忙/);
  for(const p of Object.values(state.tables[prefs]))p.values.source_plan.materials=[];
  const automatic=JSON.parse((await service.compilePreferences()).prompt.split('\n')[1]);
  assert.deepEqual(automatic.evidence,{});
  assert.deepEqual(automatic.views.map(v=>v.sources[0].access.mode),['public','public']);
 }finally{w.close()}
});
test('phone lists only scoped public sources and the selected card’s feed, without exposing runtime keys',async()=>{
 const {phoneTargets}=await import('../engine/phone-targets.mjs');
 const {state}=sample();
 const apps=[{key:'card:one',contact:'a',name:'渡口通知',type:'feed',items:[{title:'渡口',body:'船期'}]},
  {key:'card:two',contact:'b',name:'另一个人',type:'feed',items:[{title:'CANARY',body:'private'}]}];
 const get=(s=scope)=>phoneTargets({state,contextKey:'qa'},s,apps,'a','港口');
 const targets=get();assert.equal(targets[0].kind,'app');
 for(const k of ['forum','danmaku'])assert.ok(targets.some(i=>i.kind===k&&i.evidence.includes(line)));
 assert.doesNotMatch(JSON.stringify(targets),/CANARY|private|另一个人/);
 assert.equal(get({...scope,ownerId:'b'}).length,1);
 for(const row of Object.values(state.tables[prefs]))row.values.source_plan.enabled=false;
 assert.equal(get().length,1);
});

test('one batch for two enabled forum sources, inline danmaku stays with P1, revoking a source removes the bulletin',async()=>{
 const {createPhoneWorkspace}=await import('../engine/phone-workspace.mjs');
 const {phonePersona}=await import('../engine/phone-prompt.mjs');
 const {state}=sample(),db={state,contextKey:'qa',revision:4};const calls=[];
 const desk=createPhoneWorkspace({getScope:()=>({key:'qa',selection:'a',extensions:scope,user:'A'}),getCards:()=>[],
  database:{read:async()=>structuredClone(db),commit:async(p,guard)=>{
   guard();assert.equal(db.revision,p.expectedRevision);
   for(const c of p.changes){const t=state.tables[c.tableId]??={};t[c.recordId]={values:c.values}}
   db.revision++;return structuredClone(db);
  }},connections:()=>[{id:'profile:aux'}],getPersona:async()=>phonePersona({prompts:{},story:{}},{},{}),
  request:async({messages})=>{calls.push(messages);return '<reply><handset><item n="1">新帖开张</item><item n="2">又有船靠岸。</item></handset></reply>'}});
 await desk.saveRoute('profile:aux','');
 const api=desk.companion,config=await api.preferences();config.options.views.forum='aux';
 await api.configure(config.options,config.token);
 const projected=api.before(db).snapshot;
 const compiled=compileSourceGroups(projected.state,scope,{contextKey:'qa'});
 assert.deepEqual([...compiled.groups.keys()],['D1','D2']);
 const view=await api.preferences();assert.equal(await api.run('aux',view.token),true);
 assert.equal(calls.length,1);
 const actual=calls[0][10].content;
 assert.match(actual,/论坛/);assert.doesNotMatch(actual,/弹幕/);assert.match(actual,/渡口刚刚宣布开市/);
 assert.equal((await api.bulletins()).rows[0].items.length,2);
 assert.deepEqual(api.chapterBulletins(db).flatMap(r=>r.items).map(i=>[i.kind,i.text]),[['forum','新帖开张'],['forum','又有船靠岸。']]);
 state.tables[prefs].forum.values.source_plan.enabled=false;
 assert.equal((await api.bulletins()).rows.length,0);
 assert.deepEqual(api.chapterBulletins(db),[]);
});

test('archive-only chat can select an adopted paragraph, compile both views and read its own scoped history',async()=>{
 const {createExtensionSources,extensionSourceInspection}=await import('../engine/extension-sources.mjs');
 const {state}=sample();delete state.runtime.scope.world_ref;
 state.tables.T_STATIC_WORLDS={};state.tables[prefs]={};
 const db={contextKey:'private-chat',state,revision:0};
 const database={read:async()=>structuredClone(db),commit:async patch=>{
  assert.equal(patch.expectedRevision,db.revision);
  for(const c of patch.changes){
   const rows=state.tables[c.tableId]??={};
   rows[c.recordId]={values:{row_uuid:c.recordId,...c.values}};
  }
  db.revision++;return structuredClone(db);
 }};
 const editor=createExtensionSources({database,getScope:()=>({}),listMaterials:sourceEvidence});
 const draft=await editor.read(),materials=editor.materials();
 assert.equal(materials.length,1);assert.equal(materials[0].text,line);
 assert.equal(Object.keys(state.tables.T_STATIC_WORLDS).length,0);
 for(const view of ['forum','danmaku']){
  Object.assign(draft[view],{enabled:true,sources:[createSource(view,0)],materials:[materials[0].ref]});
 }
 await editor.save(draft);
 const world=editor.world().id,report=extensionSourceInspection(db);
 assert.equal(report.archiveWorld,true);assert.equal(report.worlds,1);
 for(const canary of [line,world,db.contextKey,'路人广场'])assert.ok(!JSON.stringify(report).includes(canary));
 const compiled=compileSourceGroups(state,{});
 assert.deepEqual([...compiled.groups.keys()],['F1','D1']);
 assert.ok(compiled.prompt.includes(line));
 const values={kind:'forum',title:'本档归属',text:'公告',source_key:'F1',visibility:'public'};
 state.tables[block.id].b={values,metadata:{}};
 state.tables.X_RECORD_META.b={values:{table_id:block.id,record_id:'b',scope_world_id:world}};
 assert.equal(stampSourceGroups(state,[{tableId:block.id,recordId:'b',values}],{}).rejected,0);
 const snapshot={state:structuredClone(state),contextKey:'k',snapshotId:'src'};
 const read=()=>matrixPresentationProjections(snapshot,{contextKey:'k',sourceId:'src',requests:[{kind:'forum',
  reference:{tableId:block.id,recordId:'b',snapshotId:'src'}}],liveState:state}).projections;
 assert.equal(read().length,1);
 state.runtime.scope.branch_ref='other';
 assert.equal(read().length,0);assert.equal(compileSourceGroups(state,{}).prompt,'');
});

test('accepted grouped blocks without inline marks open only on their own reply and recheck access on cache hits',async()=>{
 const {state}=sample(),uid='example',revision=1,raw='渡口刚刚宣布开市。';
 const w=new Window(),ctx={chatId:'c',characterId:'test',groupId:null},contextKey=chatKey(ctx);
 const message={extra:{tisya_engine:{uid}},mes:raw};
 const source=state.runtime.sources[entry];Object.assign(source,{entry_id:uid,revision,host_message_sha256:sha256(raw)});
 const changes=[];
 for(const [recordId,kind,source_key] of [['b','forum','F1'],['c','danmaku','D1'],['b2','forum','F2'],['c2','danmaku','D2'],['other','forum','F2']]){
  const values={kind,source_key,visibility:'public',title:recordId,text:'渡口'};
  const pointer={source_key:entry,entry_id:recordId==='other'?'previous':uid,revision,body_sha256:source.body_sha256};
  state.tables[block.id][recordId]={values,metadata:{source_key:{source_pointer:pointer}}};
  changes.push({tableId:block.id,recordId,values});
 }
 assert.equal(stampSourceGroups(state,changes,scope).rejected,0);
 state.tables[item.id].one={values:{visibility:'public',block_ref:'c',at_seconds:0,text:'桥上还有人！'}};
 state.tables[item.id].two={values:{visibility:'public',block_ref:'c2',at_seconds:0,text:'第二路观众'}};
 const saved=structuredClone(state);
 const database={peek:async()=>({contextKey,revision,state}),snapshot:async({sourceId})=>({
  uid,revision,state:saved,contextKey,snapshotId:'past',sourceId,hostMessageSha256:sha256(raw)
 })};
 const service=createExtensionPresentationService({document:w.document,getContext:()=>ctx,getScope:()=>scope,database});
 try{
  const packet=await service.forMessage(message);
  assert.deepEqual(packet?.audienceEntries,['forum','danmaku']);
  assert.deepEqual(packet.messageReferences.map(x=>x.recordId),['b','c','b2','c2']);
  await packet.dispose();
  const {createForumInteractions}=await import('../engine/forum-interactions.mjs');
  const {mountForumInteractions}=await import('../forum-interactions.js');
  const {mountDanmakuReplay}=await import('../danmaku-replay.js');
  const root=w.document.createElement('div');w.document.body.append(root);
  const read=()=>service.forMessage(message),assertCurrent=()=>{};
  const board=createForumInteractions({database:{read:database.peek},readPresentation:read,assertCurrent,
   getIdentity:()=>({stamp:'test',config:{story:{}},nativeName:''})});
  const forum=await mountForumInteractions(root,{service:board,assertCurrent});
  assert.match(root.textContent,/渡口/);assert.equal(root.querySelectorAll('.tisya-forum-card').length,2);
  assert.doesNotMatch(root.textContent,/other/);forum.dispose();
  const replay=await mountDanmakuReplay(root,{read,assertCurrent});
  assert.match(root.textContent,/桥上还有人/);assert.match(root.textContent,/播放/);
  replay.dispose();
  const {readingLibrary}=await import('../reader-library.js');
  const {capture,validate}=await import('../model.js');
  const {mountMessageReader,inspectMessage}=await import('../reader.js');
  ctx.chat=[message];ctx.getCurrentChatId=()=>ctx.chatId;
  const clicks=[];
  const library=readingLibrary({context:()=>ctx,validate,capture:i=>capture(ctx,i),chapters:{
   openTopic:(token,data)=>clicks.push(data),openRoom:(token,floor)=>clicks.push(floor),
   document:w.document,peek:database.peek,bulletins:()=>[],project:m=>m,inspect:inspectMessage,getPresentation:read,
   mountAudience:(root,token,kind,assertCurrent)=>kind==='forum'?
    mountForumInteractions(root,{service:board,assertCurrent}):mountDanmakuReplay(root,{read,assertCurrent})
  }});
  const chapters=library.forMessage(capture(ctx,0),{filter:'type:danmaku'});
  const [chapter]=await chapters.chapter.shelf.load();
  assert.deepEqual(chapter.types,['forum','danmaku']);
  const gallery=library.mountWorld(root,'./');
  await gallery.ready;
  root.querySelector('[data-collection=forum]').click();
  assert.equal(root.querySelectorAll('.tg-entry').length,2);
  root.querySelector('.tg-entry').click();
  const topic=clicks.pop();
  assert.equal(topic.topic[1],'root');
  const detail=w.document.createElement('section');w.document.body.append(detail);
  let back=false;
  const single=await mountForumInteractions(detail,{service:board,assertCurrent,initialTopic:topic.topic,onBack:()=>{back=true}});
  assert.match(detail.textContent,/渡口/);assert.doesNotMatch(detail.textContent,/other/);
  detail.querySelector('.tisya-forum-bar button').click();assert.ok(back);single.dispose();
  root.querySelector('[data-collection=danmaku]').click();
  assert.equal(root.querySelectorAll('.tg-entry').length,1);
  root.querySelector('.tg-entry').click();assert.equal(clicks.pop(),1);
  const room=await mountDanmakuReplay(detail,{read,assertCurrent,chapterPage:[raw]});
  assert.equal(detail.querySelector('.tisya-danmaku-page').textContent,raw);assert.match(detail.textContent,/桥上还有人/);assert.match(detail.textContent,/第二路观众/);
  room.dispose();gallery.dispose();
  const mounted=mountMessageReader(w.document,root,{source:raw,message,library:chapters,getPresentation:read,formatBody:x=>x});
  await w.happyDOM.whenAsyncComplete();
  assert.match(root.textContent,/桥上还有人/);assert.equal(root.querySelector('[data-chapter-type=forum]'),null);
  mounted.dispose();
  state.tables[prefs].forum.values.source_plan.materials=[];
  const after=await service.forMessage(message);
  assert.deepEqual(after.audienceEntries,['danmaku']);await after.dispose();
  const [revoked]=await library.forMessage(capture(ctx,0)).chapter.shelf.load();
  assert.deepEqual(revoked.types,['danmaku']);
 }finally{await w.happyDOM.abort()}
});

test('first reply needs no previous evidence, later detailed reading checks the original body and access',()=>{
 const {state}=sample(),f=state.tables[prefs].forum.values.source_plan;
 delete f.materials;state.tables[prefs].danmaku.values.source_plan.materials=[];
 f.sources[0].mode='all';
 const r=state.runtime,body=r.sources[entry];
 r.turn_order=[];delete r.sources[entry];
 const original=compileSourceGroups(state,scope);
 assert.deepEqual([...original.groups.keys()],['F1','F2','D1','D2']);
 assert.deepEqual(JSON.parse(original.prompt.split('\n')[1]).evidence,{});
 assert.match(original.prompt,/刚写完的完整 body/);
 r.turn_order.push(entry);r.sources[entry]=body;
 const values={kind:'forum',title:'暗处的船',text:'心声',visibility:'public',source_key:'F1'};
 state.tables[block.id].first={values,metadata:{}};
 const report=stampSourceGroups(state,[{tableId:block.id,recordId:'first',values}],scope);
 assert.equal(report.blocks,1);
 const snapshot={state:structuredClone(state),contextKey:'c',snapshotId:'m'};
 const read=()=>matrixPresentationProjections(snapshot,{contextKey:'c',sourceId:'m',liveState:state,scope,
  requests:[{kind:'forum',reference:{tableId:block.id,recordId:'first'}}]}).projections;
 assert.equal(read()[0].value.forumRoutes[0].allowed,false);
 r.turn_order.push('next');r.sources.next={...body,body_raw:'新的正文',body_sha256:sha256('新的正文')};
 assert.equal(read().length,1);
 f.sources[0].mode='public';assert.equal(read().length,0);
 f.sources[0].mode='all';body.body_raw='换过的第一轮';body.body_sha256=sha256(body.body_raw);
 assert.equal(read().length,0);
});

test('one full 19-paragraph body per selected auxiliary request, no private tables or prior turn substitution',async()=>{
 const {createPhoneWorkspace}=await import('../engine/phone-workspace.mjs');
 const {phoneTargets}=await import('../engine/phone-targets.mjs');
 const {phonePersona,smsMessages}=await import('../engine/phone-prompt.mjs');
 const {setAudience}=await import('../engine/extension-sources.mjs');
 const {state}=sample(),r=state.runtime,db={state,contextKey:'qa',revision:9};
 const all=state.tables[prefs].forum.values.source_plan,dm=state.tables[prefs].danmaku.values.source_plan;
 delete all.materials;dm.materials=[];
 all.sources[0].mode='all';setAudience(all.sources[0],'高维',['读者'],'追更');
 all.sources[1].mode='levels';all.sources[1].levels=['L2'];dm.sources[1].enabled=false;
 const body=Array.from({length:19},(_,i)=>i===18?'19 末段：船底还有人。':(i+1)+' '+'水'.repeat(i===0?600:5)+(i===0?'超过四百八十字。':'')).join('\n');
 const key='main/new@1',src={branch:'main',world_ref:'w',body_raw:body,body_sha256:sha256(body),
  reply_raw:'CANARY_PRIVATE_ENVELOPE',settlement:{},fragments:[]};
 r.turn_order.push(key);r.sources[key]=src;
 state.tables.T_DYN_MESSAGE_CONTENT={hidden:{values:{text:'CANARY_SMS',visibility:'private',owner_ref:'p'}}};
 const persona=phonePersona({prompts:{},story:{}},{},{}),calls=[];
 const desk=createPhoneWorkspace({getScope:()=>({key:'qa',selection:'a',extensions:scope,user:'A'}),getCards:()=>[],
  database:{read:async()=>structuredClone(db),commit:async(p,guard)=>{
   guard();assert.equal(db.revision,p.expectedRevision);
   for(const c of p.changes){const t=state.tables[c.tableId]??={};t[c.recordId]={values:c.values}}
   db.revision++;return structuredClone(db);
  }},connections:()=>[{id:'profile:aux'}],getPersona:async()=>persona,
  request:async({messages})=>{calls.push(messages);return '<reply><handset><item n="1">船底是谁？</item><item n="3">闸门落了。</item></handset></reply>'}});
 await desk.saveRoute('profile:aux','');
 const api=desk.companion,config=await api.preferences();config.options.views.forum=config.options.views.danmaku='aux';
 await api.configure(config.options,config.token);
 assert.equal(compileSourceGroups(api.before(db).snapshot.state,scope).prompt,'');
 assert.equal(calls.length,0);
 await api.run('aux',(await api.preferences()).token);
 assert.equal(calls.length,1);
 const allText=calls[0].map(m=>m.content).join('\n');
 assert.equal(allText.split('船底还有人。').length,2);assert.match(allText,/超过四百八十字/);
 assert.doesNotMatch(allText,/CANARY_|渡口刚刚宣布开市/);
 const input=JSON.parse(calls[0].find(m=>m.content.startsWith('[本轮资料] ')).content.slice('[本轮资料] '.length));
 assert.equal(input.本轮正文,body);
 assert.deepEqual(input.清单.map(t=>t.access.mode),['all','levels','public']);
 assert.deepEqual(input.清单[1].access.levels,['L2']);
 assert.equal(api.chapterBulletins(db)[0].items.length,2);
 const targets=()=>phoneTargets(db,scope,[],null,''),sms=targets=>smsMessages({persona,recipient:{name:'船夫'},history:[{side:'out',text:'开船？'}],targets}).map(m=>m.content).join('\n');
 assert.equal(sms(targets()).split(body).length,2);assert.doesNotMatch(sms([]),/船底还有人|论坛、弹幕共用/);
 const next='main/third@1';r.turn_order.push(next);
 r.sources[next]={...src,body_raw:'3 新一轮',body_sha256:sha256('3 新一轮')};
 assert.equal(api.chapterBulletins(db)[0].items.length,2);
 assert.equal(targets()[0].body,'3 新一轮');
 for(const altered of [{settlement:null},{body_raw:'篡改'},{world_ref:'another'},{branch:'another'}]){
  r.sources[next]={...src,...altered};assert.deepEqual(targets(),[]);
 }
 desk.dispose();
});
