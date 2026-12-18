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
 const open=()=>createExtensionSources({database,getScope:()=>scope,assertIdle(){}});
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
