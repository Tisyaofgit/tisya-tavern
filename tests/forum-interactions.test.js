import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Window} from 'happy-dom';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost} from '../engine/host.mjs';
import {initializeState} from '../engine/materials.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {baseline} from '../engine/config.mjs';
import {modelTableAllowed} from '../engine/prompt-boundary.mjs';
import {createForumInteractions,forumIdentity,FORUM_TABLE} from '../engine/forum-interactions.mjs';
import {mountForumInteractions} from '../forum-interactions.js';
import {safeDataInspection,safeForumInspection} from '../inspection-report.js';

const name='CANARY_SLOT',key='chat',config={story:{userMode:'bound',userBinding:{name,sourceMode:'prose'}}};
const identity=()=>({stamp:'one',config:structuredClone(config),nativeName:'CANARY_NATIVE'});
const packet=(contextKey=key)=>({contextKey,configs:{forum:{display:{kinds:['forum'],limit:2}}},projections:[
 {contextKey,reference:{tableId:'T_DYN_EXTENSION_BLOCKS',recordId:'a',snapshotId:'source-1'},kind:'forum',allowed:true,
  value:{title:'今日分享',text:'请留言',items:[{id:'x',floor:1,text:'现场实录',author:'鹿'},
   {id:'y',floor:2,text:'CANARY_DELETED',deleted:true},{id:'z',floor:3,text:'CANARY_LIMIT'}]}}
]});
function fixture(){
 const source=packet(),actor=identity();
 const db={contextKey:key,revision:1,state:{tables:{},runtime:{scope:{world_ref:'test',branch_ref:'a'}}}};
 let disposed=0,current=true;
 source.dispose=()=>{disposed++;};
 const writes=[];
 const database={read:async()=>db,commit:async(input,{assertCurrent})=>{
  assertCurrent();writes.push(input);
  for(const {tableId,recordId,values} of input.changes){
   const table=db.state.tables[tableId]??={};
   const r=table[recordId]??={values:{}};Object.assign(r.values,values);
  }
 }};
 const options={database,getIdentity:()=>actor,readPresentation:async()=>source,assertCurrent:()=>{if(!current)throw Error('stale');}};
 return {db,actor,source,writes,options,disposed:()=>disposed,close:()=>{current=false;},open:()=>createForumInteractions(options)};
}
test('following a topic persists for its world and branch, remains tied to the snapshot and does not record a name',async()=>{
 const f=fixture(),s=f.open(),thread=(await s.read()).threads[0].key;
 await s.write({thread,target:'root',kind:'follow'});
 const followed=async()=> (await f.open().read()).threads[0].following;
 assert.equal(await followed(),true);assert.equal(safeForumInspection(f.db).followed,1);
 assert.ok(!JSON.stringify(f.writes).includes('CANARY'));
 f.db.state.runtime.scope.branch_ref='b';assert.equal(await followed(),false);
 f.db.state.runtime.scope.branch_ref='a';await s.read();await s.write({thread,target:'root',kind:'follow'});
 assert.equal(await followed(),false);
});
test('identity comes from current binding, never silently substitutes host name',()=>{
 const {db,actor}=fixture();
 assert.equal(forumIdentity(db,actor),name);
 const story=actor.config.story;
 story.userMode='ensemble';assert.equal(forumIdentity(db,actor),'');
 story.userMode='bound';story.userBinding={entityId:'v',dossierId:'v',database:true};
 assert.equal(forumIdentity(db,actor),'');
 db.state.tables.T_SYS_ENTITIES={v:{values:{}}};
 db.state.tables.T_CHAR_DOSSIER={v:{values:{name:'阿禾'},states:{name:'known'}}};
 assert.equal(forumIdentity(db,actor),'阿禾');
 story.userMode='unbound';assert.equal(forumIdentity(db,actor),'CANARY_NATIVE');
});
test('anonymous replies and reposts have no identity fields, signatures survive rename, votes toggle',async()=>{
 const f=fixture(),service=f.open(),view=await service.read(),thread=view.threads[0].key;
 assert.equal(f.disposed(),1);
 const post=async(target,kind='reply',actor='anonymous',text='楼内发言')=>{
  const id=await service.write({thread,target,kind,actor,text,signature:'spoof',avatar:'CANARY_PHOTO'});
  const view=await service.read();
  return [id,view.threads[0].lines];
 };
 const [a]=await post('source:x'),[b]=await post(a,'forward');
 assert.doesNotMatch(JSON.stringify(f.writes),/CANARY|spoof|entityId|avatar/);
 for(const {changes} of f.writes)assert(!Object.hasOwn(changes[0].values,'signature'));
 const [c]=await post(b,'reply','role');
 assert.equal((await post(a,'up'))[1].get(a).vote,1);
 assert.equal((await post(a,'down'))[1].get(a).vote,-1);
 assert.equal((await post(a,'down'))[1].get(a).vote,0);
 f.actor.config.story.userBinding.name='林夏';f.actor.stamp='two';
 await assert.rejects(service.write({thread,target:a,kind:'up'}),{code:'FORUM_CHANGED'});
 const reopened=f.open(),lines=(await reopened.read()).threads[0].lines;
 assert.equal(lines.get(a).author,'匿名观众');assert.equal(lines.get(b).author,'匿名观众');
 assert.equal(lines.get(c).author,name);assert.equal(lines.get(c).quote,b);
 assert.doesNotMatch(JSON.stringify([...lines.values()]),/CANARY_LIMIT|CANARY_DELETED/);
 await reopened.write({thread,target:a,kind:'delete'});
 const fresh=(await reopened.read()).threads[0].lines;
 assert(fresh.get(a).deleted);assert(!fresh.get(a).text);assert(!fresh.has(b));assert(!fresh.has(c));
});
test('scope and access rechecked, deleted or hidden originals cannot be targeted',async()=>{
 for(const change of [f=>f.source.projections[0].allowed=false,f=>f.source.configs.forum.display.enabled=false,
  f=>f.source.projections[0].reference.snapshotId='new',f=>f.db.state.runtime.scope.branch_ref='b',
  f=>f.db.state.runtime.scope.world_ref='east',f=>f.source.projections[0].value.items[0].deleted=true]){
  const f=fixture(),s=f.open(),thread=(await s.read()).threads[0].key;
  const input={kind:'reply',actor:'role',thread,text:'x'};
  for(const target of ['source:y','source:z','absent'])await assert.rejects(s.write({...input,target}),{code:'FORUM_CHANGED'});
  await assert.rejects(s.write({...input,target:'root',actor:'hidden'}),{code:'FORUM_INPUT'});
  change(f);
  await assert.rejects(s.write({...input,target:'source:x'}),{code:'FORUM_CHANGED'});
  assert.equal(f.writes.length,0);
 }
});
test('late projections are released and stale writes blocked inside commit',async()=>{
 const f=fixture(),s=f.open(),thread=(await s.read()).threads[0].key;
 f.options.database.commit=async(_,opts)=>{f.close();opts.assertCurrent();};
 await assert.rejects(s.write({thread,target:'root',kind:'up'}),/stale/);
 const g=fixture();g.options.readPresentation=async()=>{g.close();return g.source;};
 await assert.rejects(g.open().read(),/stale/);assert.equal(g.disposed(),1);
});
test('diagnostics expose only counts, statuses and fixed codes',()=>{
 assert.equal(safeForumInspection(null).status,'unavailable');
 const {db}=fixture();assert.equal(safeForumInspection(db).status,'empty');
 db.state.tables[FORUM_TABLE]={private:{values:{kind:'reply',anonymous:true,signature:'CANARY_PERSON',body:'CANARY_BODY'}}};
 const before=structuredClone(db),report=safeDataInspection({database:db});
 assert.equal(report.forum.error,'FORUM_SIGNATURE_INVALID');assert.equal(report.forum.anonymous,1);
 assert.doesNotMatch(JSON.stringify(report),/CANARY|private/);assert.deepEqual(db,before);
});
test('reader defaults to current persona on each send and never injects HTML',async()=>{
 const f=fixture(),win=new Window();
 try{
  const root=win.document.createElement('div');win.document.body.append(root);
  const find=(within,title)=>[...within.querySelectorAll('button')].find(b=>b.textContent===title);
  await mountForumInteractions(root,{service:f.open(),assertCurrent:f.options.assertCurrent});
  for(const mode of ['anonymous','role']){
   find(root,'评论').click();
   const form=root.querySelector('form'),named=find(form,'本人 · '+name);
   assert.equal(named.getAttribute('aria-pressed'),'true');
   if(mode==='anonymous')find(form,'匿名观众').click();
   form.querySelector('textarea').value='<img src="test">';
   form.querySelector('button[type=submit]').click();
   await new Promise(resolve=>setTimeout(resolve,10));
   assert(!root.querySelector('form'));assert(!root.querySelector('img'));
   assert.equal(root.textContent.includes(name),mode==='role');
   assert(root.textContent.includes('匿名观众'));
  }
 }finally{win.close();}
});
test('real Matrix stores an anonymous row, rejects stale revisions and omits program table from prompt',async()=>{
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const context={chatId:'forum',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro(){}};
 const host=createMatrixHost({getContext:()=>context,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>catalog,storage:indexedStorage(new IDBFactory()),persistSettings:async()=>true,persistMetadata:async()=>true,expand:s=>s});
 host.register();await host.import({state:initializeState(catalog,{world_ref:'west',session_ref:context.chatId,branch_ref:'main'})});
 const db=await host.readDatabase(),source=packet(db.contextKey);
 const service=createForumInteractions({database:{read:host.readDatabase,commit:host.commitDatabase},readPresentation:async()=>source,getIdentity:identity,assertCurrent(){}});
 const thread=(await service.read()).threads[0].key;
 const id=await service.write({thread,target:'root',kind:'reply',actor:'anonymous',text:'现场'});
 const saved=await host.readDatabase();
 assert.equal(saved.state.tables[FORUM_TABLE][id].values.body,'现场');
 assert.equal(modelTableAllowed(FORUM_TABLE,saved.state.schema[FORUM_TABLE]),false);
 assert.doesNotMatch(JSON.stringify(saved.state.tables[FORUM_TABLE]),/CANARY/);
 assert.equal((await service.read()).threads[0].lines.get(id).author,'匿名观众');
 await assert.rejects(host.commitDatabase({expectedRevision:db.revision,contextKey:db.contextKey,operationId:'stale',changes:[]}),{code:'SAVE_CONFLICT'});
});
test('forward destinations are checked at send and on every reread, including nested comments and independent follows',async()=>{
 const f=fixture(),v=f.source.projections[0].value;
 v.forumRoutes=[{key:'allowed',name:'乙组',allowed:true},{key:'other',name:'丙组',allowed:false}];
 const s=f.open(),thread=(await s.read()).threads[0].key;
 const action={kind:'forward',target:'root',actor:'anonymous',thread,text:'CANARY_FORWARD'};
 for(const destination of ['not-registered','other'])await assert.rejects(s.write({...action,destination}),{code:'FORUM_INPUT'});
 const id=await s.write({...action,destination:'allowed'});
 assert.equal((await s.read()).threads[0].lines.get(id).source,'乙组');
 await s.write({kind:'follow',thread,target:id});
 const t=(await s.read()).threads[0];assert.equal(t.following,false);assert.equal(t.lines.get(id).following,true);
 const reply=await s.write({kind:'reply',actor:'anonymous',thread,target:id,text:'CANARY_REPLY'});
 assert.equal((await s.read()).threads[0].lines.get(reply).source,'乙组');
 assert.equal(safeDataInspection({database:f.db}).forum.routed,1);
 v.forumRoutes[0].allowed=false;
 await assert.rejects(s.write({...action,destination:'allowed'}),{code:'FORUM_CHANGED'});
 const after=(await f.open().read()).threads[0].lines;
 assert(!after.has(id));assert(!after.has(reply));
 assert.doesNotMatch(JSON.stringify([...after.values()]),/CANARY/);
});
test('forum reader hides a withdrawn quote, releases the subscription and invalidates an open form',async()=>{
 const f=fixture(),w=new Window();let notify;
 try{
  const root=w.document.createElement('div');w.document.body.append(root);
  const ui=await mountForumInteractions(root,{service:f.open(),assertCurrent:f.options.assertCurrent,subscribe:fn=>{notify=fn;return ()=>{notify=null}}});
  const click=label=>[...root.querySelectorAll('button')].find(b=>b.textContent===label).click();
  click('评论');root.querySelector('textarea').value='CANARY_EDIT';notify();
  assert.equal(notify,null);assert(!root.querySelector('form'));assert.doesNotMatch(root.textContent,/CANARY|今日分享/);ui.dispose();
 }finally{w.close()}
});
