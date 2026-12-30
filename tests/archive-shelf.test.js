import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {Window} from 'happy-dom';
import {indexedStorage} from '../engine/controller.mjs';
import {createArchiveShelf} from '../engine/archive-shelf.mjs';
import {mountArchiveShelf} from '../engine/archive-shelf-ui.mjs';
import {createGlobalPreferenceStore} from '../engine/global-preferences.mjs';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {safeDataInspection} from '../inspection-report.js';
import catalog from '../engine/catalog.json' with {type:'json'};

const owner='contractor:one',format={name:'名册',columns:[{key:'name',expression:'{x}'},{key:'diction',expression:'爱说「{x}」'}],separator:'，',template:'来客 · {{名册}}'};
const schema=Object.fromEntries(catalog.tables.map(t=>[t.id,t]));
function data(title='小满',session='旧故事',account=owner){
 const row=values=>({values,metadata:{},states:Object.fromEntries(Object.keys(values).map(key=>[key,'known']))});
 return {local_revision:1,state:{schema,tables:{
  T_CHAR_DOSSIER:{p:row({name:title,diction:'{{不展开}}',public_identity:'旅人',true_name:'HIDDEN_NAME'})},
  T_DYN_EVENTS:{e:row({title:'暴雨',spine_digest:'关门'})},T_DYN_TASKS:{task:row({name:'值夜',progress_current:0,event_ref:'e'})}
 },runtime:{scope:{owner_ref:account,session_ref:session,branch_ref:'main'}}},journal:{entries:[],baseline_messages:[{text:'HIDDEN_CHAT'}]}};
}
const until=async predicate=>{for(let i=0;i<250;i++){if(predicate())return;await new Promise(r=>setTimeout(r,8));}assert.fail('UI not ready');};
async function fixture(){
 const db=new IDBFactory(),storage=indexedStorage(db),from=crypto.randomUUID(),to=crypto.randomUUID();
 const source=data();
 await storage.set(from,source);
 await storage.set(to,data('青禾','新故事'));
 await storage.set(crypto.randomUUID(),data('HIDDEN_FOREIGN','HIDDEN_SAVE','contractor:two'));
 let profile=owner,visit=1;
 const options={account:()=>profile,active:()=>to,visit:()=>{const start=visit;return ()=>start===visit;},settled:async()=>{}};
 const create=(more={})=>{
  const disk=indexedStorage(db);
  const preferences=createGlobalPreferenceStore({storage:disk,loadCatalog:async()=>catalog,formatOwner:options.account});
  return createArchiveShelf({...options,preferences,storage:disk,...more});
 };
 const service=create(),session=service.open(),entries=await session.list();
 const first=entries.find(x=>!x.isCurrent);
 return {service,session,entries,source,from,to,storage,first,create,leave:()=>visit++,account:x=>profile=x};
}
test('only visible data leaves the shelf, format persists across cold reopen, conflicts and accounts stay isolated',async()=>{
 const f=await fixture();
 assert.equal(f.entries.length,2);
 assert.doesNotMatch(JSON.stringify(f.entries),/HIDDEN|contractor|owner|token/);
 const b=await f.first.read(),p=b.objects.find(x=>x.person);
 assert.equal(b.history[0].title,'暴雨');
 assert.ok(b.forms.some(row=>row.title==='值夜'));
 assert.doesNotMatch(JSON.stringify(b.detail(p.id)),/HIDDEN/);
 assert.doesNotMatch(await b.exportPerson(p.id,'yaml'),/HIDDEN|暴雨/);
 assert.equal(await b.preview(p.id,format),'来客 · 小满，爱说「{{不展开}}」');
 assert.equal((await b.formats(p.tableKey)).entries.length,0);
 const saved=await b.store(p.id,format,0);
 assert.deepEqual(saved.entries,[format]);
 const global=await f.storage.get('tisya-matrix-global-preferences');
 assert.doesNotMatch(JSON.stringify(global.state.tables),/小满|不展开|HIDDEN/);
 await assert.rejects(b.store(p.id,format,0),{code:'SAVE_CONFLICT'});
 const cold=f.create().open(),dest=await (await cold.list()).find(x=>x.isCurrent).read(),other=dest.objects.find(x=>x.person);
 const again=await dest.formats(p.tableKey);
 assert.deepEqual(again,saved);
 assert.equal(await dest.preview(other.id,again.entries[0]),'来客 · 青禾，爱说「{{不展开}}」');
 await assert.rejects(dest.transfer(other.id),{code:'SHELF_UNAVAILABLE'});
 assert.deepEqual(await f.storage.get(f.from),f.source);
 f.account('contractor:two');
 await assert.rejects(b.exportPerson(p.id,'yaml'),{code:'SHELF_STALE'});
 const outsider=await (await f.create().open().list())[0].read();
 assert.deepEqual((await outsider.formats(p.tableKey)).entries,[]);
 f.account(owner);
 assert.deepEqual((await dest.store(other.id,format,saved.revision,true)).entries,[]);
});
test('same revision replacement stops export and revoked tickets; stale visits never resolve into a new story',async()=>{
 const f=await fixture(),b=await f.first.read(),id=b.objects.find(x=>x.person).id;
 const ticket=await b.transfer(id);
 await f.storage.set(f.from,data('改名'));
 await assert.rejects(ticket.verify(),{code:'SHELF_STALE'});
 await assert.rejects(b.exportPerson(id),{code:'SHELF_STALE'});
 assert.equal(f.service.report().code,'SHELF_STALE');
 const session=f.create().open(),entries=await session.list();
 const renewed=await entries.find(x=>!x.isCurrent).read();
 assert.equal(renewed.objects.find(x=>x.person).title,'改名');
 f.leave();
 await assert.rejects(renewed.preview(id,format),{code:'SHELF_STALE'});
 assert.equal(b.detail(id),null);
});
test('directory errors, empty, timeout and late completions produce terminal private counts',async()=>{
 const f=await fixture();
 const project=service=>safeDataInspection({archiveShelf:{...service.report(),name:'HIDDEN_NAME',token:'HIDDEN_TOKEN'}}).archiveShelf;
 for(const [stage,storage] of [['empty',{...f.storage,listSaves:async()=>[]}],['unavailable',{}],['error',{...f.storage,listSaves:async()=>{throw Error('HIDDEN_DETAIL')}}]]){
  const service=f.create({storage});await service.open().list().catch(()=>{});
  assert.equal(project(service).stage,stage);
  assert.doesNotMatch(JSON.stringify(project(service)),/HIDDEN/);
 }
 let finish;
 const service=f.create({timeout:10,storage:{...f.storage,listSaves:()=>new Promise(r=>finish=r)}});
 const pending=service.open().list();
 assert.equal(project(service).stage,'collecting');
 await assert.rejects(pending,{code:'SHELF_TIMEOUT'});
 finish([{name:'HIDDEN'}]);await new Promise(r=>setImmediate(r));
 assert.equal(project(service).stage,'timeout');assert.equal(project(service).saves,0);
 const session=service.open(),late=session.list();await new Promise(r=>setImmediate(r));
 session.dispose();finish([]);await assert.rejects(late,{code:'SHELF_STALE'});
 assert.equal(service.report().stage,'unavailable');
});
test('shelf UI separates objects, forms and history, exports one person and opens the actual atlas transfer preview',async t=>{
 const f=await fixture(),w=new Window(),d=w.document,main=d.createElement('div');t.after(()=>w.happyDOM.close());
 main.id='tisya-archive-shelf';d.body.append(main);
 const dst={state:data('青禾','新故事').state,contextKey:'new',revision:1};
 const writes=[],files=[];
 const drawer=mountWorldDrawer(d,{workspace:{report:()=>({})},readAtlasSnapshot:async()=>dst,
  atlasTransfer:()=>({read:async()=>dst,commit:async(patch,guard)=>{guard();writes.push(patch);return dst;}})});
 const ui=mountArchiveShelf(main,{service:f.service,canImport:true,onImport:ticket=>drawer.openShelfPerson(ticket),saveFile:async(blob,name)=>files.push([await blob.text(),name])});
 const root=()=>d.querySelector('.tw-atlas')?.shadowRoot;
 const button=text=>[...main.querySelectorAll('button')].find(b=>b.textContent.includes(text));
 const press=async text=>{await until(()=>button(text)&&!main.querySelector('section')?.inert);button(text).click();};
 await ui.ready;assert.doesNotMatch(main.textContent,/HIDDEN/);
 await press('旧故事');await press('历史');await until(()=>button('暴雨'));assert.ok(!button('小满'));
 await press('表单');await press('值夜');
 await press('保存可读版');await until(()=>files.length===1);
 assert.equal(files[0][1],'值夜.md');assert.match(files[0][0],/值夜/);assert.doesNotMatch(files[0][0],/HIDDEN|关门/);
 await press('保存相关历史');await until(()=>files.length===2);
 assert.equal(files[1][1],'值夜 · 相关历史.txt');assert.match(files[1][0],/暴雨.*关门/);assert.doesNotMatch(files[1][0],/HIDDEN/);
 files.length=0;await press('返回表单');
 await press('对象');await press('小满');await press('选栏拼成简表');await press('预览');
 await until(()=>main.querySelector('.tisya-shelf-preview')?.textContent==='小满');
 await press('保存人物 YAML');await until(()=>files.length===1);
 assert.equal(files[0][1],'小满.yaml');assert.doesNotMatch(files[0][0],/HIDDEN|暴雨/);
 await press('带入当前故事');await until(()=>root()?.querySelector('[data-transfer=save]'));
 ui.dispose();assert.equal(writes.length,0);
 root().querySelector('[data-transfer=save]').click();await until(()=>writes.length);
 assert.equal(writes[0].changes[0].values.name,'小满');
 assert.doesNotMatch(JSON.stringify(writes),/HIDDEN|暴雨/);
 assert.deepEqual(await f.storage.get(f.from),f.source);drawer.dispose();
});
test('explicit cross-save search keeps namesakes distinct, reuses only authorized labels and stops on new versions',async()=>{
 const f=await fixture();
 await f.storage.set(crypto.randomUUID(),data('小满','另一场梦'));
 const disk=f.storage;let reads=0;
 const session=f.create({storage:{...disk,readSave(...args){reads++;return disk.readSave(...args);}}}).open();
 const entries=await session.list();
 assert.equal(reads,0);
 const hits=await session.find('满');
 assert.deepEqual(hits.map(h=>h.handle.name).sort(),['另一场梦','旧故事'].sort());
 assert.equal((await session.find('HIDDEN')).length,0);
 assert.equal(reads,entries.length);
 const active=await hits[0].handle.read();
 assert.equal(active.objects.filter(x=>x.person)[hits[0].index].title,'小满');
 await f.storage.set(f.from,data('清风'));
 await assert.rejects(session.find('小满'),{code:'SHELF_STALE'});
});

test('a readable shelf form uses the quantity and its actual unit once, including age zero',async()=>{
 const f=await fixture(),{tables}=f.source.state;
 const row=values=>({values,metadata:{},states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))});
 tables.T_CHAR_DOSSIER.p=row({name:'小满',age_raw:'age-record'});
 tables.M_QUANTITIES={'age-record':row({owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'p',owner_field:'age_raw',
  value_state:'known',value:0,quantity_mode:'exact',unit_ref:'unit-year'})};
 tables.M_UNITS={'unit-year':row({label:'岁'})};
 await f.storage.set(f.from,f.source);
 const book=await (await f.session.list()).find(x=>!x.isCurrent).read(),entry=book.objects.find(x=>x.person);
 const template={...format,columns:[format.columns[0],{key:'age_raw',expression:'{x}{单位}'}]};
 assert.equal(await book.preview(entry.id,template),'来客 · 小满，0岁');
 assert.equal(await book.preview(entry.id,{...template,columns:[{key:'age_raw',expression:'{x}岁'}]}),'来客 · 0岁');
 assert.doesNotMatch(JSON.stringify(book.detail(entry.id)),/unit-year|age-record/);
 await book.store(entry.id,template,0);
});
