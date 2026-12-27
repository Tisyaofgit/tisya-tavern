import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {worldAtlasData} from '../engine/world-atlas-data.mjs';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {dossierDocument,renderDossier,parseDossier,receivePerson,adaptationNote,personImportPatch} from '../engine/atlas-transfer.mjs';
import {createGenesisAI} from '../engine/genesis-ai.mjs';
import {genesisForms} from '../engine/genesis-forms.mjs';
import {defaultWorld} from '../config/core.js';
import {pairedPreset} from '../tables/paired-preset.js';
import {safeDataInspection} from '../inspection-report.js';
function story(source){
 const e=new Runtime(initializeState(catalog,{session_ref:source?'old':'new',branch_ref:'main'}));
 if(source){
  e.newRecord('T_CHAR_DOSSIER',{name:'苏荷',true_name:'CANARY',diction:'说话总报准点',hair_color:'墨黑',public_identity:'磅房女工',signature_quote:'<img src=x onerror=bad()>'},'person-original');
  e.newRecord('T_CHAR_ANCHORS',{char_ref:'person-original',name:'听音',speech:'砣轻了'},'anchor-original');
 }else{
  e.newRecord('T_STATIC_WORLDS',{name:'白塔',core_proposition:'城中以钟声报时'},'w');
  e.newRecord('T_STATIC_WORLD_RULES',{name:'禁钟',proposition:'CANARY未选世界规则'},'rule');
 }
 return {contextKey:'world',revision:3,state:e.data};
}
function getDoc(data){return dossierDocument(worldAtlasData(data),'T_CHAR_DOSSIER#person-original')}
const text=doc=>renderDossier(doc,'yaml');
test('readable export has no identity edges, hidden name, credentials or active markup. Same-name and YAML alias rejection',()=>{
 const data=story(true),doc=getDoc(data),yaml=text(doc),md=renderDossier(doc,'md');
 assert.match(md,/谈吐与声线/);assert.match(md,/砣轻了/);assert.match(md,/&lt;img/);
 assert.doesNotMatch(yaml+md,/CANARY|person-original|anchor-original|T_CHAR_DOSSIER/);
 assert.deepEqual(parseDossier(yaml),doc);
 const rows=receivePerson(doc,data).rows;
 assert.throws(()=>personImportPatch(data,rows),/同名/);
 assert.throws(()=>parseDossier(yaml+'\n引用: &a hi\n复用: *a'));
 assert.throws(()=>parseDossier(yaml+'\n名称: 改名'));
 assert.throws(()=>parseDossier(yaml.replace('类型: person','类型: place')));
 assert.throws(()=>receivePerson({...doc,档案:[...doc.档案,...doc.档案]},data));
 const diag=safeDataInspection({worldAtlas:{status:'available',transfer:{status:'error',error:'ATLAS_IMPORT',fields:3,input:yaml}}});
 assert.deepEqual(diag.worldAtlas.transfer,{status:'error',error:'ATLAS_IMPORT',fields:3});
 assert.doesNotMatch(JSON.stringify(diag),/苏荷/);
});
const until=async predicate=>{for(let i=0;i<90;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5))}assert.fail('view not ready')};
function environment(snapshot,service,readAtlasSnapshot=async()=>snapshot){
 const w=new Window(),doc=w.document;
 const drawer=mountWorldDrawer(doc,{readAtlasSnapshot,atlasTransfer:()=>({read:async()=>snapshot,...service}),workspace:{report:()=>({})}});
 const root=()=>doc.querySelector('.tw-atlas').shadowRoot;
 const button=n=>root().querySelector('[data-transfer="'+n+'"]');
 return {w,doc,drawer,root,button};
}
test('actual creation preset prepares once. Only the editable occupation is returned. Unchecking the edit keeps the source value',async()=>{
 const target=story(false),registry=genesisForms(target.state),source=getDoc(story(true));
 let sent=0,saved=null,compiled='';
 const genesis=async()=>registry,host={
  taskPreset:()=>pairedPreset({task:'tableGenesis',configuration:{world:defaultWorld()}}),
  prepareGenesis(messages){
   compiled=messages.map(m=>m.content).join('\n');
   return {ready:true,target:'隔离',send:async()=>{sent++;return '<reply><body>1. 调整生计。</body><extra><cells>【人物原点档案】\n25：白塔守钟人</cells><vars/></extra><archive/><proposals/><actions/></reply>'}};
  }
 };
 const {w,root,drawer,button}=environment(target,{genesis,genesisAI:current=>createGenesisAI({read:genesis,host,current}),
  commit:async(p,guard)=>{guard();saved=p;return target}});
 try{
  await drawer.open('atlas');
  root().querySelector('[data-import-person]').click();
  root().querySelector('textarea').value=text(source);
  button('parse').click();await until(()=>button('adapt'));button('adapt').click();
  button('prepare').click();await until(()=>button('send'));
  assert.equal(sent,0);assert.equal(saved,null);
  assert.ok(compiled.includes(adaptationNote));assert.match(compiled,/城中以钟声报时/);assert.match(compiled,/说话总报准点/);
  assert.match(compiled,/磅房女工/);assert.doesNotMatch(compiled,/CANARY|砣轻了|person-original/);
  button('send').click();button('send').click();await until(()=>root().querySelector('.after'));
  assert.equal(sent,1);assert.equal(saved,null);
  assert.equal(root().querySelector('.after').textContent,'白塔守钟人');
  root().querySelector('.item input').click();button('save').click();await until(()=>button('view'));
  assert.equal(saved.changes[0].values.public_identity,'磅房女工');assert.equal(saved.changes[0].values.diction,'说话总报准点');
  assert.equal(saved.changes.length,3);assert.equal(saved.expectedRevision,3);
 }finally{drawer.invalidate();await w.happyDOM.abort()}
});
test('export revalidates attached forms and cancels an outstanding read when the drawer closes',async()=>{
 const data=story(true),saved=[];
 const {drawer,w,button}=environment(data,{exportFile:async(blob,name)=>saved.push([await blob.text(),name])});
 try{
  await drawer.open('atlas');await drawer.openRecord('T_CHAR_DOSSIER#person-original');
  button('md').click();await until(()=>saved.length===1);
  assert.equal(saved[0][1],'苏荷.md');assert.match(saved[0][0],/砣轻了/);
  data.state.tables.T_CHAR_ANCHORS['anchor-original'].values.speech='不再可见';
  button('yaml').click();await until(()=>drawer.report().atlas.transfer.status==='error');
  assert.equal(saved.length,1);
  button('md').click();drawer.invalidate();await new Promise(r=>setImmediate(r));
  assert.equal(saved.length,1);
 }finally{await w.happyDOM.abort()}
});

test('only the selected checkpoint is read. Cancelled reads cannot write or prepare a request, and a changed target cannot receive an old selection',async()=>{
 const {sha256Async}=await import('../engine/common.mjs');
 const src=story(true),dst=story(false),entries={},blocks={};
 for(const [slot,data]of [['meta',{local_revision:1,state:{schema:src.state.schema,runtime:src.state.runtime}}],['table:T_CHAR_DOSSIER',src.state.tables.T_CHAR_DOSSIER]]){
  const content=JSON.stringify(data),hash=await sha256Async(content);blocks[slot]=hash;
  entries[slot]={content,disable:true,extensions:{tisyaChatArchive:'tisya.chat-archive/2',block_slot:slot,block_hash:hash}};
 }
 entries.header={disable:true,extensions:{tisyaChatArchive:'tisya.chat-archive/2'},content:JSON.stringify({format:'tisya.chat-archive/2',chat_uid:'from',owner_chat_key:'source',blocks,hash_algorithm:'json-sha256',revision:1})};
 let books=[],calls=0,release=null,saved;
 const {w,root,drawer,button}=environment(dst,{list:async()=>['旧档','别的书'],book:async name=>{books.push(name);if(books.length===1)await new Promise(r=>release=r);return {entries}},genesisAI(){calls++},commit:async p=>{saved=p;return dst}});
 const read=async()=>{
  await drawer.open('atlas');
  root().querySelector('[data-import-person]').click();
  button('books').click();await until(()=>button('load'));button('load').click();
 };
 try{
  await read();await until(()=>release);
  drawer.invalidate();release();await new Promise(r=>setImmediate(r));
  assert.equal(drawer.report().atlas.status,'unavailable');
  await read();await until(()=>button('select'));button('select').click();await until(()=>button('save'));
  dst.revision++;button('save').click();await until(()=>drawer.report().atlas.transfer.status==='error');
  assert.equal(saved,undefined);
  await read();await until(()=>button('select'));button('select').click();await until(()=>button('save'));
  button('save').click();await until(()=>button('view'));
  assert.equal(calls,0);assert.equal(saved.changes[0].values.public_identity,'磅房女工');
  assert.equal(saved.changes[0].values.name,'苏荷');assert.deepEqual(books,['旧档','旧档','旧档']);
  assert.doesNotMatch(JSON.stringify(saved),/CANARY|person-original|anchor-original/);
 }finally{drawer.invalidate();await w.happyDOM.abort()}
});

function returnFixture(){
 const e=new Runtime(initializeState(catalog,{world_ref:'paper',session_ref:'cast',branch_ref:'main'}));
 for(let i=0;i<36;i++)e.newRecord('T_CHAR_DOSSIER',{name:'艺人'+i,public_identity:'ROLE_TEST',summary:'短记'+i},'p'+i);
 const db={state:e.data,revision:1,contextKey:'cast'},people=db.state.tables.T_CHAR_DOSSIER;
 let writes=0,read=async()=>db;
 const f=environment(db,{commit:async(patch,guard)=>{
  guard();writes++;
  for(const c of patch.changes)Object.assign(people[c.recordId].values,c.values);
  db.revision++;return db;
 }},()=>read());
 const get=s=>f.root()?.querySelector(s),back=()=>f.doc.querySelector('.tw-back-btn').click();
 const enter=async()=>{
  await f.drawer.open('atlas');get('main [data-search]').click();
  const input=get('#find');input.value='ROLE_TEST';input.oninput();get('[data-more]').click();
  get('main').scrollTop=215;
  const pick=[...get('#matches').querySelectorAll('button')].at(-1);
  const name=pick.querySelector('b').textContent;
  pick.click();return name;
 };
 const edit=async()=>{get('[data-edit-person]').click();await until(()=>f.button('cancelEdit'));};
 const close=async()=>{f.drawer.dispose();await f.w.happyDOM.abort()};
 return {...f,get,back,enter,edit,close,people,db,writes:()=>writes,setRead:fn=>{read=fn}};
}
test('atlas return keeps the exact search, paging and selected entry after editing through the record page',async()=>{
 const f=returnFixture();
 try{
  const name=await f.enter();
  f.doc.querySelector('.tw-atlas-action').click();
  await f.edit();
  f.button('cancelEdit').click();
  await until(()=>f.get('[data-edit-person]'));
  assert.ok(f.get('main.record'),'return to the record that opened the editor');
  f.back();assert.ok(f.get('main.detail'));f.back();
  assert.equal(f.get('#find')?.value,'ROLE_TEST');
  assert.equal(f.root().querySelectorAll('#matches [data-id]').length,36);
  assert.equal(f.get('main').scrollTop,215);
  assert.equal(f.root().activeElement?.querySelector('b')?.textContent,name);
  assert.equal(f.writes(),0);
 }finally{await f.close()}
});
test('atlas return after save uses fresh data and resolves a stable record key, not a list offset',async()=>{
 const f=returnFixture();
 try{
  const name=await f.enter();
  await f.edit();
  const input=f.get('[data-edit-value]');assert.equal(input.value,name);
  input.value='新艺名';input.oninput();
  f.button('editPreview').click();await until(()=>f.button('commitLocal'));
  delete f.people[Object.keys(f.people).find(k=>f.people[k].values.name!==name)];
  f.button('commitLocal').click();await until(()=>f.get('[data-edit-person]'));
  assert.match(f.get('main').textContent,/新艺名/);f.back();
  assert.equal(f.get('#find')?.value,'ROLE_TEST');
  assert.equal(f.root().activeElement?.querySelector('b')?.textContent,'新艺名');
  assert.equal(f.writes(),1);
 }finally{await f.close()}
});
test('atlas return discards old routes on scope change, never reports queries or record IDs',async()=>{
 const f=returnFixture();
 try{
  for(const key of ['branch_ref','session_ref','world_ref','contextKey']){
   await f.enter();await f.edit();
   const scope=key==='contextKey'?f.db:f.db.state.runtime.scope,old=scope[key];
   scope[key]+='changed';
   f.button('cancelEdit').click();
   await until(()=>f.get('main.landing'));
   scope[key]=old;
   assert.ok(!f.get('#find')&&!f.get('[data-edit-person]'));
   const nav=f.drawer.report().atlas.navigation;
   assert.deepEqual(nav,{status:'unavailable',depth:0,error:'ATLAS_RETURN_SCOPE'});
   const report=safeDataInspection({worldAtlas:{...f.drawer.report().atlas,navigation:{...nav,query:'CANARY',id:'PRIVATE'}}});
   assert.deepEqual(report.worldAtlas.navigation,nav);
   assert.doesNotMatch(JSON.stringify(report),/ROLE_TEST|PRIVATE|CANARY|艺人/);
  }
  assert.equal(f.writes(),0);
 }finally{await f.close()}
});
test('atlas return drops a missing record even if its name and temporary index reappear',async()=>{
 const f=returnFixture();
 try{
  const name=await f.enter();await f.edit();
  const key=Object.keys(f.people).find(k=>f.people[k].values.name===name);
  const replacement=structuredClone(f.people[key]);
  delete f.people[key];f.people.replacement=replacement;
  f.button('cancelEdit').click();
  await until(()=>f.get('#find'));
  assert.equal(f.root().activeElement,f.get('#find'));
  assert.equal(f.get('#find').value,'ROLE_TEST');
  assert.ok(!f.get('[data-edit-person]'));
  assert.equal(safeDataInspection({worldAtlas:f.drawer.report().atlas}).worldAtlas.navigation.error,'ATLAS_RETURN_MISSING');
  assert.equal(f.writes(),0);
 }finally{await f.close()}
});
test('atlas return never opens an earlier edit in a newer drawer after a late read',async()=>{
 const f=returnFixture();
 try{
  await f.enter();await f.edit();
  let resume;
  f.setRead(()=>new Promise(resolve=>{resume=()=>resolve(f.db)}));
  f.button('cancelEdit').click();await until(()=>resume);
  f.setRead(async()=>f.db);
  await f.drawer.open('atlas');assert.ok(f.get('main.landing'));
  resume();await new Promise(r=>setImmediate(r));
  assert.ok(f.get('main.landing'));assert.ok(!f.get('#find'));
  assert.equal(f.drawer.report().atlas.navigation,undefined);
 }finally{await f.close()}
});
test('atlas return follows a reordered person to the next batch and keeps category focus',async()=>{
 const f=returnFixture();
 try{
  await f.drawer.open('atlas');
  f.get('main [data-g="0"]').click();
  const first=f.get('main .entry'),name=first.querySelector('b').textContent;
  first.click();await f.edit();
  const key=Object.keys(f.people).find(k=>f.people[k].values.name===name);
  const same=f.people[key];delete f.people[key];f.people[key]=same;
  f.button('cancelEdit').click();await until(()=>f.get('[data-edit-person]'));
  assert.equal(safeDataInspection({worldAtlas:f.drawer.report().atlas}).worldAtlas.navigation.status,'available');
  f.back();assert.ok(f.get('main.category'));
  assert.equal(f.root().activeElement?.querySelector('b')?.textContent,name);
  assert.equal(f.writes(),0);
 }finally{await f.close()}
});
