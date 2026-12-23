import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMatrixHost} from '../engine/host.mjs';
import {chatKey} from '../engine/controller.mjs';
import {programOwnedTable} from '../engine/prompt-boundary.mjs';
import {createPhoneWorkspace,phoneCards,parsePhoneApps,PHONE_PRIVATE_TABLE as table,phoneDeskInspection} from '../engine/phone-workspace.mjs';
import {safeDataInspection} from '../inspection-report.js';
const format='tisya.phone/1',pack={format,apps:[{id:'paper',type:'feed',name:'校刊',items:[{title:'开学日',body:'<script>alert(1)</script>'}]},{id:'wall',type:'notes',name:'留言墙'},{id:'post',type:'sms',name:'信箱'}]};
const cards=[{name:'CANARY_A',avatar:'a.png',data:{extensions:{tisya_phone:pack}}},{name:'CANARY_B',avatar:'b.png'}];
const routes=[{name:'CANARY_NAME',id:'profile:CANARY',model:'CANARY_MODEL',secret:'SENSITIVE'}];
function simulated(){
 let db=null,selection='A',writes=0,fail=false;
 const make=()=>createPhoneWorkspace({database:{read:async()=>db,commit:async(patch,guard)=>{
  guard();if(fail)throw Error('failed');assert.equal(patch.expectedRevision,db.revision);const rows=db.state.tables[table];
  for(const {recordId,values,remove} of patch.changes){if(remove)delete rows[recordId];else rows[recordId]={values}}
  db.revision++;writes++;return db;
 }},ensure:async()=>db={contextKey:'session',revision:0,state:{tables:{[table]:{}}}},
 getScope:()=>({key:'session',selection}),getCards:()=>cards,connections:()=>routes});
 return {make,change:x=>selection=x,fail:()=>fail=true,get db(){return db},get writes(){return writes}};
}
test('declarative card apps accept literal text, restrict shapes and isolate bad cards',()=>{
 const desk=phoneCards([...cards,{avatar:'c',extensions:{tisya_phone:{...pack,script:'x'}}}]);
 assert.equal(desk.invalidCards,1);assert.equal(desk.apps.length,3);assert.equal(desk.contacts.length,3);
 assert.deepEqual(parsePhoneApps(JSON.stringify(pack)),pack.apps);
 for(const apps of [[pack.apps[0],pack.apps[0]],[{id:'bad',type:'script',name:'x'}],[{...pack.apps[0],url:'https://x'}],[{...pack.apps[1],route:'native'}]])
  assert.throws(()=>parsePhoneApps({format,apps}),{code:'PHONE_APP_INVALID'});
 for(const text of ['apps: []\napps: []','format: tisya.phone/1\napps: [ &a {id: a, name: a, type: notes}, *a ]','a'.repeat(160001)])
  assert.throws(()=>parsePhoneApps(text),{code:'PHONE_APP_INVALID'});
});
test('local SMS stays paged, per recipient, per app, independent of configuration and never requests a reply',async()=>{
 const f=simulated(),s=f.make(),[a,b]=s.catalog.contacts.map(c=>c.key),key='builtin/sms',custom=s.catalog.apps[2].key;
 assert.deepEqual(await s.desktop(),[]);assert.equal(f.writes,0);
 for(let i=0;i<53;i++)await s.record(key,a,'CANARY_'+i,i%2?'in':'out');
 const latest=await s.messages(key,a);assert.equal(latest.page,2);assert.equal(latest.rows.length,13);assert.equal((await s.messages(key,a,1)).rows.length,20);
 assert.equal((await s.messages(key,b)).rows.length,0);assert.equal((await s.messages(custom,a)).rows.length,0);
 await assert.rejects(s.record(custom,b,'x','in'),{code:'PHONE_DESK_CHANGED'});
 await assert.rejects(s.retract(key,a,latest.rows[0].id),{code:'PHONE_DESK_CONFLICT'});
 await s.retract(key,a,latest.rows.at(-1).id);assert.equal((await f.make().messages(key,a)).rows.length,12);
 assert.equal(f.writes,54);assert.ok(!('send' in s));assert.equal((await s.preferences()).route,null);
 f.change('B');await assert.rejects(s.messages(key,a),{code:'PHONE_DESK_CHANGED'});assert.equal((await f.make().messages(key,a)).rows.length,0);
});
test('notes, task state, card install, route references, stale edits and privacy',async()=>{
 const f=simulated(),s=f.make(),k='local/tasks',app={id:'tasks',name:'CANARY_APP',type:'tasks'},raw={format,apps:[app]};
 await s.install(raw);await assert.rejects(s.install(raw),{code:'PHONE_APP_DUPLICATE'});
 assert.equal((await f.make().desktop())[0].key,k);
 await s.saveNote(k,'tasks',{title:'CANARY_TITLE',body:'CANARY_BODY'});
 const one=(await s.list(k,'tasks')).rows[0],original={...one,page:0};
 await s.saveNote(k,'tasks',{...await s.note(k,'tasks',one),done:true},original);
 await assert.rejects(s.saveNote(k,'tasks',{title:'x',body:''},original),{code:'PHONE_DESK_CONFLICT'});
 assert.equal((await s.list(k,'tasks')).rows[0].done,true);
 await assert.rejects(s.saveRoute('native','',null),{code:'PHONE_API_UNSET'});
 await s.saveRoute('profile:CANARY','CANARY_MODEL',null);
 assert.ok(!JSON.stringify(f.db).includes('SENSITIVE'));
 const route=(await f.make().preferences()).route;assert.equal(route.model,'CANARY_MODEL');
 await assert.rejects(s.saveRoute('profile:CANARY','',null),{code:'PHONE_DESK_CONFLICT'});
 const report=safeDataInspection({database:f.db});assert.equal(report.phoneDesk.notes,1);assert.equal(report.phoneDesk.connections,1);
 assert.ok(!JSON.stringify(report).includes('CANARY'));assert.equal(phoneDeskInspection(null).status,'unavailable');
 assert.equal(phoneDeskInspection({state:{tables:{}}}).status,'empty');
 assert.deepEqual(phoneDeskInspection({state:{tables:{[table]:{bad:{}}}}}),{status:'error',error:'PHONE_DESK_INVALID'});
 await s.saveRoute(null,'',route);assert.equal((await s.preferences()).route,null);
 await s.removeApp(k);assert.deepEqual(await s.desktop(),[]);await s.install(raw);
 const item=(await s.list(k,'tasks')).rows[0];await s.saveNote(k,'tasks',{}, {...item,page:0},true);
 assert.deepEqual((await s.list(k,'tasks')).rows,[]);
 f.fail();await assert.rejects(s.record('builtin/sms',s.catalog.contacts[0].key,'hello','out'));assert.equal((await s.messages('builtin/sms',s.catalog.contacts[0].key)).rows.length,0);
});
test('actual Matrix commits and reopens the private records without seeding a phone, changing native messages or sharing the model table',async()=>{
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const ctx={chatId:'test',characterId:0,chat:[{is_user:true,mes:'原聊天'}],chatMetadata:{},extensionSettings:{},saveChat:async()=>true},disk=new Map();
 const storage={get:async id=>structuredClone(disk.get(id)),set:async(id,v)=>disk.set(id,structuredClone(v)),commit:async(id,n,v)=>{if((disk.get(id)?.local_revision??0)!==n)return false;disk.set(id,structuredClone(v));return true}};
 const open=()=>{
  const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true});
  const service=createPhoneWorkspace({database:{read:host.readDatabase,record:host.readPhoneDeskRecord,commit:host.commitDatabase},ensure:host.ensureDatabase,
   getScope:()=>({selection:'a',key:chatKey(ctx),chat:ctx.chat,metadata:ctx.chatMetadata}),getCards:()=>cards,connections:()=>routes});
  return {host,service};
 };
 const {host,service}=open();assert.equal(disk.size,0);
 await service.saveNote('builtin/notes','notes',{title:'测试',body:'仅本机'});
 await service.record('builtin/sms',service.catalog.contacts[0].key,'本机短信','out');
 await service.saveRoute('profile:CANARY','model',null);
 const {rows}=await service.directory();
 rows[0].fields.address='海角街五号';rows[0].fields.phone_number='C-122';
 assert.equal(await service.saveDirectory(rows),2);
 const db=await host.readDatabase();
 assert.ok(programOwnedTable(table,db.state.schema[table]));assert.ok(!db.state.tables.X_PHONE_BINDINGS?.['tisya-phone-current']);
 assert.deepEqual(ctx.chat.map(m=>m.mes),['原聊天']);
 const cold=open().service;
 const saved=await cold.directory();assert.equal(saved.rows[0].fields.address,'海角街五号');
 assert.equal(saved.rows[0].fields.phone_number,'C-122');assert.equal(await cold.saveDirectory(saved.rows),0);
 assert.equal((await cold.list('builtin/notes','notes')).rows[0].preview,'仅本机');
 assert.equal((await cold.messages('builtin/sms',cold.catalog.contacts[0].key)).rows[0].text,'本机短信');
 assert.equal((await cold.preferences()).route.model,'model');
 await cold.install(pack);assert.equal((await cold.desktop()).length,pack.apps.length);
 const routeId=Object.keys(db.state.tables[table]).find(k=>db.state.tables[table][k].values.kind==='api');
 const single=await host.readPhoneDeskRecord(routeId);
 assert.deepEqual(Object.keys(single.state.tables),[table]);
 assert.deepEqual(Object.keys(single.state.tables[table]),[routeId]);
});

test('archive index damage is private and gives a fixed read-only diagnostic',()=>{
 const database={state:{tables:{[table]:{key:{values:{kind:'head',value:{queuedMemos:[{page:0,slot:20,id:'CANARY'}]}}}}}}};
 const before=structuredClone(database),report=safeDataInspection({database});
 assert.deepEqual(report.phoneDesk,{status:'error',error:'PHONE_SMS_INDEX_INVALID'});
 assert.doesNotMatch(JSON.stringify(report),/CANARY/);assert.deepEqual(database,before);
});
