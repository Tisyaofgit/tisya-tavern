import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createSource,duplicateSource,emptyPlan,measureSource,measurePlan,normalizePlan,createExtensionSources,selectEvidence,visibleLength} from '../engine/extension-sources.mjs';
import {mountExtensionSources} from '../extension-source-settings.js';
import {safeDataInspection} from '../inspection-report.js';
import {modelFieldAllowed} from '../engine/prompt-boundary.mjs';
import {EXTENSION_PREFERENCE_TABLE as table} from '../extension-preferences.mjs';
const fresh=()=>({forum:{enabled:true,sources:[createSource('forum',0),createSource('forum',1)]},danmaku:{enabled:true,sources:[createSource('danmaku',0),createSource('danmaku',1)]}});
function start(){
 const app={contextKey:'test',revision:4,state:{tables:{T_STATIC_WORLDS:{w:{},w2:{}},T_SYS_ENTITIES:{u:{}},[table]:{}},runtime:{scope:{branch_ref:'one',session_ref:'chat'}}}};
 let scope={ownerId:'u',worldId:'w'};
 const patches=[];
 const database={read:async()=>structuredClone(app),commit:async(p,{assertCurrent})=>{
  assertCurrent();assert.equal(p.contextKey,app.contextKey);assert.equal(p.expectedRevision,app.revision);
  patches.push(p);
  for(const c of p.changes){
   const rows=app.state.tables[c.tableId]??={};
   const row=rows[c.recordId]??={values:{row_uuid:c.recordId}};
   Object.assign(row.values,structuredClone(c.values));
  }
  app.revision++;return structuredClone(app);
 }};
 const open=delivery=>createExtensionSources({database,delivery,getScope:()=>scope,assertIdle(){}});
 return {open,app,patches,switchWorld:()=>{scope={...scope,worldId:'w2'}}};
}
test('two boards, two chat feeds, zeroes, and independent visible-character budgets',()=>{
 const draft=fresh();
 assert.deepEqual(measurePlan(draft),{posts:6,replies:24,lines:16,min:648,max:3208});
 const g=draft.forum.sources[0];g.posts=0;assert.equal(measureSource(g).replies,0);
 g.posts=3;g.replies=0;assert.equal(measureSource(g).replies,0);
 g.replies=6;g.distribution='total';assert.equal(measureSource(g).replies,6);
 g.show=0;assert.equal(normalizePlan('forum',draft.forum).sources[0].show,0);
 draft.forum.enabled=false;assert.equal(measurePlan(draft).lines,16);assert.equal(measurePlan(draft).posts,0);
 assert.equal(visibleLength('嗨， 👩‍🚀\n好！'),5);
 g.postMax=1;assert.throws(()=>normalizePlan('forum',draft.forum),{code:'AUDIENCE_RANGE'});
});
test('a copy keeps style, never permission or a link to an old thread',()=>{
 const a=createSource('forum',0);a.mode='all';a.name='CANARY_SCOPE';
 const b=duplicateSource(a);assert.notEqual(a.id,b.id);assert.equal(b.mode,'public');assert.deepEqual(b.levels,[]);
 assert.equal(b.voice,a.voice);b.mode='levels';assert.throws(()=>normalizePlan('forum',{enabled:true,sources:[b]}),{code:'AUDIENCE_ACCESS'});
 b.levels=['L3'];assert.throws(()=>normalizePlan('forum',{enabled:true,sources:[b,b]}),{code:'AUDIENCE_DUPLICATE'});
});
test('material selection cannot widen scope via channel, secret tier, time, nickname or all',()=>{
 const s=createSource('forum',0),scope={world:'w',branch:'b',session:'s',at:4};
 const m={...scope,fieldApproved:true,adopted:true,channel:'scene',kind:'public',text:'a'};
 const rows=[m,{...m,kind:'secret',level:'L1'},{...m,kind:'secret',level:'L3'},{...m,kind:'private'},
  ...[{at:5},{at:null},{adopted:false},{fieldApproved:false},{branch:'c'},{world:'w2'},{session:'other'},{kind:'missing'}].map(x=>({...m,...x}))];
 assert.deepEqual(selectEvidence(s,rows,scope),[m]);
 s.mode='levels';s.levels=['L3'];assert.deepEqual(selectEvidence(s,rows,scope),[m,rows[2]]);
 s.mode='all';assert.deepEqual(selectEvidence(s,rows,scope),rows.slice(0,4));
 s.enabled=false;assert.deepEqual(selectEvidence(s,rows,scope),[]);
});
test('settings use guarded per-view Matrix writes, retain legacy counts and never expose text to diagnostics',async()=>{
 const {open,app,patches,switchWorld}=start();
 const old={world_ref:'w',owner_ref:'u',view_id:'forum',generate_count:42,enabled:true,display_limit:13};
 app.state.tables[table].old={values:{...old}};
 const api=open();const initial=await api.read();assert.equal(initial.forum.sources.length,0);
 const draft=fresh();draft.forum.sources[0].name='CANARY_AUDIENCE';
 await api.save(draft);assert.equal(patches.length,1);assert.equal(patches[0].changes.length,2);
 const spec=patches[0].schema.find(s=>s.id===table).fields.find(f=>f.key==='source_plan');
 assert.equal(modelFieldAllowed(spec),false);
 const back=await open().read();assert.equal(back.forum.sources[0].name,'CANARY_AUDIENCE');
 assert.equal(app.state.tables[table].old.values.generate_count,42);
 const next=open(),d=await next.read();d.danmaku.enabled=false;await next.save(d);
 assert.equal(patches.at(-1).changes.length,1);
 const report=safeDataInspection({database:app});assert.equal(report.extensionSources.sources,4);
 assert.equal(report.extensionSources.lines,0);assert.ok(!JSON.stringify(report).includes('CANARY_'));
 const stale=open(),v=await stale.read();v.forum.enabled=false;app.revision++;
 await assert.rejects(stale.save(v),{code:'AUDIENCE_CHANGED'});
 switchWorld();assert.deepEqual((await open().read()).forum,emptyPlan());assert.equal(patches.length,2);
});
test('actual settings DOM supports dual views, zero limits, undo, and durable reopening',async()=>{
 const w=new Window(),document=w.document,root=document.createElement('div');document.body.append(root);
 const {open,patches}=start();
 const panel=()=>mountExtensionSources(document,root,{service:open()});
 let ui=panel();
 try{
  const el=s=>{const n=root.querySelector(s);assert.ok(n,s);return n};
  const click=async s=>{el(s).click();await ui.settled()};
  await click('[data-source-open]');await click('[data-preset="0"]');
  await click('[data-source-view="danmaku"]');await click('[data-preset="0"]');
  const count=el('[data-source-field="count"]');count.value='0';count.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.equal(ui.requestLeave().allowed,false);await click('[data-source-save]');assert.equal(patches.length,1);
  assert.equal(ui.requestLeave().allowed,true);ui.dispose();ui=panel();await click('[data-source-open]');
  await click('[data-source-view="danmaku"]');assert.equal(el('[data-source-field="count"]').value,'0');
  await click('[data-source-copy]');await click('[data-source-undo]');assert.equal(root.querySelectorAll('[data-source-select]').length,1);
 }finally{ui.dispose();w.close()}
});

test('starter cards add mixed members across all three views with one save and no background scans',async()=>{
 const w=new Window(),root=w.document.createElement('div'),{open,patches}=start();
 w.document.body.append(root);
 const panel=()=>mountExtensionSources(w.document,root,{service:open(),listBooks:()=>assert.fail('unexpected list'),scanBooks:()=>assert.fail('unexpected scan')});
 let ui=panel();
 const get=s=>{const n=root.querySelector(s);assert.ok(n,s);return n};
 const click=async s=>{get(s).click();await ui.settled()};
 const field=(k,v)=>{const el=get('[data-source-field="'+k+'"]');el.value=v;el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input'))};
 const member=s=>[...root.querySelectorAll('[data-source-field=member]')].find(n=>n.value===s);
 try{
  await click('[data-source-open]');await click('[data-source-lens="高维"]');
  assert.equal(ui.requestLeave().allowed,true);assert.equal(root.querySelectorAll('[data-source-starter]').length,4);
  await click('[data-source-starter="读者"]');
  assert.ok(member('读者').disabled);
  member('玩家').click();field('identity','只看这一场');
  assert.equal(get('[data-source-identity-preview]').textContent,'高维 · 读者、玩家｜只看这一场');
  assert.equal(get('[data-source-field=mode]').value,'public');
  field('realm','同世界');assert.equal(get('[data-source-field=identity]').value,'只看这一场');
  await click('[data-source-view="danmaku"]');await click('[data-source-lens="同世界"]');
  await click('[data-source-starter="同世界人物"]');await click('[data-source-starter="观众"]');
  await click('[data-source-view="theater"]');
  await click('[data-source-starter="读者"]');await click('[data-source-starter="玩家"]');
  member('观众').click();field('direction','一起看看门边的人。');await click('[data-source-field=planEnabled]');
  assert.equal(patches.length,0);
  await click('[data-source-save]');assert.equal(patches.length,1);
  const saved=await open().read();
  assert.deepEqual(saved.forum.sources[0].members,['读者','玩家']);assert.equal(saved.forum.sources[0].identity,'同世界 · 读者、玩家｜只看这一场');
  assert.equal(saved.danmaku.sources.filter(x=>x.enabled).length,2);
  assert.equal(saved.theater.sources.length,3);
  assert.deepEqual(saved.theater.sources.filter(s=>s.enabled).map(s=>s.direction),['同世界 · 玩家、观众｜一起看看门边的人。']);
  ui.dispose();ui=panel();await click('[data-source-view=theater]');
  assert.ok(member('观众').checked);assert.equal(get('[data-source-field=direction]').value,'一起看看门边的人。');
  field('realm','');assert.equal(get('[data-source-field=direction]').value,'一起看看门边的人。');
  await click('[data-source-undo]');assert.ok(member('观众').checked);
 }finally{ui.dispose();w.close()}
});
test('picker, installed package and pasted worldbook preview all three at once without applying an active plan',async()=>{
 const {asWorldbook,builtinSourceBook}=await import('../engine/extension-source-book.mjs');
 const {SOURCE_PACK_YAML}=await import('../engine/extension-source-defaults.mjs');
 const {parseWorldlinePack}=await import('../engine/worldline-package.mjs');
 const w=new Window(),root=w.document.createElement('div'),{open,patches}=start();
 const scans=[],books=['甲','乙'],ui=mountExtensionSources(w.document,root,{service:open(),listBooks:async()=>books,
  activePacks:()=>[parseWorldlinePack(SOURCE_PACK_YAML)],scanBooks:async names=>{scans.push(names);return [builtinSourceBook()]}});
 const get=s=>{const n=root.querySelector(s);assert.ok(n,s);return n};
 const click=async s=>{get(s).click();await ui.settled()};
 try{
  await click('[data-source-open]');await click('[data-source-scan]');
  const pick=get('[data-source-book-name]');pick.value='乙';pick.dispatchEvent(new w.Event('change'));
  assert.deepEqual(scans,[]);await click('[data-source-load-book]');assert.deepEqual(scans,[['乙']]);
  assert.match(get('[data-source-import]').textContent,/24/);assert.equal(ui.requestLeave().allowed,true);
  await click('[data-source-import]');assert.equal(patches.length,0);
  await click('[data-source-packages]');await click('[data-source-import]');
  const box=get('[data-source-text]');box.value=JSON.stringify(asWorldbook(SOURCE_PACK_YAML));box.dispatchEvent(new w.Event('input'));
  await click('[data-source-parse]');await click('[data-source-import]');await click('[data-source-save]');
  const draft=await open().read();assert.equal(patches.length,1);
  for(const plan of Object.values(draft)){assert.equal(plan.templates.length,8);assert.equal(plan.enabled,false)}
  assert.equal(draft.forum.sources.length+draft.danmaku.sources.length,0);
  assert.equal(draft.theater.sources.length,1);
  await click('[data-source-view=danmaku]');await click('[data-source-template]');
  assert.equal(get('[data-source-field=mode]').value,'public');
 }finally{ui.dispose();w.close()}
});

test('changing pasted YAML clears stale previews, invalid input never changes the saved plan',async()=>{
 const {SOURCE_PACK_YAML}=await import('../engine/extension-source-defaults.mjs');
 const w=new Window(),root=w.document.createElement('div'),{open,patches}=start();
 const ui=mountExtensionSources(w.document,root,{service:open()});
 const q=s=>root.querySelector('[data-source-'+s+']');
 const paste=value=>{q('text').value=value;q('text').dispatchEvent(new w.Event('input'))};
 try{
  q('open').click();await ui.settled();paste(SOURCE_PACK_YAML);q('parse').click();await ui.settled();
  assert.ok(q('import'));paste('format: [');assert.equal(q('import'),null);
  q('parse').click();await ui.settled();
  assert.match(root.textContent,/SOURCE_BOOK_INVALID/);assert.ok(ui.requestLeave().allowed);assert.equal(patches.length,0);
 }finally{ui.dispose();w.close()}
});

test('extension receipts are lazy, use only returned public items, and never execute markup',async t=>{
 const w=new Window(),root=w.document.createElement('div');
 let reads=0;
 const ui=mountExtensionSources(w.document,root,{service:{},readBulletins:async()=>{
  reads++;return {rows:[{origin:{count:4},items:[{label:'论坛',text:'<img src=x>渡口重开'}]}],page:0,last:0};
 }});
 t.after(async()=>{ui.dispose();await w.happyDOM.abort()});
 assert.equal(reads,0);root.querySelector('[data-source-bulletins]').click();await ui.settled();
 assert.equal(reads,1);assert.equal(root.querySelector('img'),null);
 assert.match(root.textContent,/第 4 轮 · 论坛/);assert.match(root.textContent,/渡口重开/);
});

test('templates restore an off phone route, preserve the queue, and send the actual selected sources after one save',async t=>{
 const {templateDelivery}=await import('../engine/phone-workspace.mjs');
 const {mainProjection,companionRecord}=await import('../engine/companion-policy.mjs');
 const {compileSourceGroups}=await import('../engine/extension-generation.mjs');
 const {EXTENSION_ITEM_SCHEMA:item,EXTENSION_BLOCK_SCHEMA:block}=await import('../extension-presentation.mjs');
 const {app,open,patches}=start(),w=new Window(),d=w.document;
 const scope={key:app.contextKey,selection:'person'},delivery=templateDelivery(()=>scope);
 const r=delivery.patch(app,{...delivery.read(app).routes,forum:'off'}).change;
 r.values.value.queue.push({id:'held'});app.state.tables.X_PHONE_DESK={[r.recordId]:{values:r.values}};
 app.state.schema={[item.id]:item,[block.id]:block};
 app.state.runtime.turn_order=[];
 const ui=mountExtensionSources(d,d.body,{entry:'templates',service:open(delivery)});
 t.after(async()=>{ui.dispose();await w.happyDOM.abort()});await ui.settled();
 const get=s=>d.querySelector(s),click=async s=>{get(s).click();await ui.settled();};
 const set=(field,v)=>{const el=get('[data-source-field='+field+']');el.value=v;el.dispatchEvent(new w.Event('change'));};
 assert.equal(get('[data-source-field=route]').value,'off');await click('[data-source-field=planEnabled]');
 assert.equal(get('[data-source-field=route]').value,'main');set('position','floor');
 await click('[data-source-view=danmaku]');set('route','aux');
 await click('[data-source-view=theater]');await click('[data-source-field=planEnabled]');
 await click('[data-template-save]');assert.equal(patches.length,1,d.body.textContent);
 const saved=await open(delivery).read();assert.equal(saved.controls.positions.forum,'floor');
 assert.equal(saved.theater.enabled,true);assert.equal(saved.forum.sources.length,1);
 const s=companionRecord(app,scope);assert.deepEqual(s.queue,[{id:'held'}]);assert.equal(s.options.every,0);
 assert.equal(s.options.views.forum,'main');assert.equal(s.options.views.danmaku,'aux');
 const main=()=>compileSourceGroups(mainProjection(app,s.options.views).state,{worldId:'w',ownerId:'u'});
 assert.deepEqual([...main().groups.keys()],['F1']);
 await click('[data-source-view=forum]');await click('[data-source-field=planEnabled]');await click('[data-template-save]');
 assert.equal(main().groups.size,0);
 const reopen=await open(delivery).read();assert.equal(reopen.forum.sources.length,1);
 assert.equal(reopen.forum.enabled,false);
});
