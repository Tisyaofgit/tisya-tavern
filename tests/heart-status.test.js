import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import catalog from '../engine/catalog.json' with { type: 'json' };
import { baseline } from '../engine/config.mjs';
import { createMatrixHost } from '../engine/host.mjs';
import { HEART_DEFAULT, HEART_WORLD, heartScope, heartStatus, openHeartStore } from '../engine/heart-store.mjs';
import { mountHeartHost } from '../engine/heart-host.mjs';
import { worldlineValues, WORLDLINE_RECORD, WORLDLINE_TABLE } from '../engine/worldline-config.mjs';
import { modelTableAllowed } from '../engine/prompt-boundary.mjs';
import { layoutOf, enabled, defaults, archiveAxis, checkLayout } from '../status/config.js';
import { F, extra } from '../status/catalog.js';
import { mountStatus } from '../status/view.js';
import { safeDataInspection } from '../inspection-report.js';
const clone = structuredClone;

async function fixture() {
  const macros = new Map(),
    disk = new Map(),
    ctx = {
      extensionSettings: {},
      chatMetadata: {},
      chatId: 'editor',
      characterId: 0,
      characters: [{ name: '世界' }],
      chat: [{ is_user: true, mes: '开场' }],
      registerMacro: (name, fn) => macros.set(name, fn),
      saveChat: async () => true
    };
  const source = { prompts: clone(baseline.prompts), order: clone(baseline.prompt_order[1].order) };
  const storage = {
    get: async (k) => clone(disk.get(k)),
    set: async (k, v) => disk.set(k, clone(v)),
    commit: async (k, n, v) => {
      if ((disk.get(k)?.local_revision ?? 0) !== n) return false;
      disk.set(k, clone(v));
      return true;
    }
  };
  const expand = (s) =>
    s.replace(/\{\{([^{}]+)\}\}/g, (raw, k) =>
      macros.has(k) ? macros.get(k)() : k === 'user' ? '屏幕用户' : k === 'char' ? '世界' : raw
    );
  const options = {
    getContext: () => ctx,
    getSource: () => source,
    loadCatalog: async () => catalog,
    storage,
    persistSettings: async () => true,
    persistMetadata: async () => true,
    expand
  };
  const host = createMatrixHost(options);
  host.register();
  await host.initialize();
  return { host, ctx, source, options, expand, disk };
}

const services = (h) => ({
  global: { read: () => h.readGlobalPreferences(), commit: (x) => h.commitGlobalPreferences(x) },
  world: { read: () => h.readDatabase(), commit: (x, o) => h.commitDatabase(x, o) },
  getScope: () => ({}),
  assertCurrent() {}
});
const canary = 'PRIVATE-HEART-CANARY';
test('status page commits to the Matrix journal and global defaults survive another story, never reaching host messages', async () => {
  const { host, options, source, expand, ctx } = await fixture();
  await host.ensureDatabase();
  const api = services(host),
    s = await openHeartStore(api),
    other = await openHeartStore(api);
  const common = {
    ...defaults('heart'),
    focus: true,
    templates: [{ label: canary + '-template', layout: { items: [], custom: [] } }]
  };
  await s.save('global', [['heart', '', common]]);
  await assert.rejects(other.save('global', [['heart', '', defaults('heart')]]), { code: 'SAVE_CONFLICT' });
  const own = {
    version: 1,
    except: {},
    adult: false,
    profile: { ...defaults('heart'), templates: [{ label: canary + '-world', layout: { items: [], custom: [] } }] }
  };
  await s.save('world', [
    ['heart', '', own],
    ['gift', '', { version: 1, except: {}, adult: false, profile: null }]
  ]);
  const before = await host.readDatabase();
  assert.equal(heartStatus(before).count, 2);
  assert(!modelTableAllowed(HEART_WORLD, before.state.schema[HEART_WORLD]));
  assert(!modelTableAllowed(HEART_DEFAULT, (await host.readGlobalPreferences()).state.schema[HEART_DEFAULT]));
  assert.equal(before.state.tables[HEART_DEFAULT], undefined);
  assert(!JSON.stringify(await host.readGlobalPreferences()).includes(canary + '-world'));
  await s.save('world', [['heart', '', own]]);
  assert.equal((await host.readDatabase()).revision, before.revision);
  await assert.rejects(other.save('world', [['gift', '', { version: 1, except: {} }]]), { code: 'SAVE_CONFLICT' });
  const cold = createMatrixHost(options);
  cold.register();
  const same = await openHeartStore(services(cold));
  assert.deepEqual(same.read('world', 'heart'), own);
  assert.deepEqual(same.read('global', 'heart'), common);
  await cold.before('normal');
  const active = new Set(source.order.filter((p) => p.enabled).map((p) => p.identifier));
  const payload = {
    messages: source.prompts
      .filter((p) => !p.marker && active.has(p.identifier) && expand(p.content).trim())
      .map((p) => ({ role: p.role, content: expand(p.content) }))
  };
  await cold.payloadReady(payload);
  assert(!JSON.stringify(payload).includes(canary));
  ctx.chatId = 'another-world';
  ctx.chatMetadata = {};
  const another = createMatrixHost(options);
  another.register();
  await another.initialize();
  await another.ensureDatabase();
  const next = await openHeartStore(services(another));
  assert.equal(next.read('world', 'heart'), null);
  assert.deepEqual(next.read('global', 'heart'), common);
  await assert.rejects(next.save('global', [['heart', '', { ...common, layout: { items: [{ fid: 'f003', value: '0' }] } }]]), {
    code: 'HEART_FORMAT'
  });
});
function sample() {
  const row = (values) => ({ values, states: Object.fromEntries(Object.keys(values).map((k) => [k, 'known'])) });
  const tables = {
    [WORLDLINE_TABLE]: {
      [WORLDLINE_RECORD]: row(worldlineValues({ user_ref: 'u', interaction_target_ref: 'a', focus_character_refs: ['a', 'b'] }))
    },
    T_CHAR_DOSSIER: {
      u: row({ name: '主角', age_raw: 'x' }),
      a: row({ name: '同名', age_raw: 'y' }),
      b: row({ name: '同名', age_raw: 'z' }),
      d: row({ name: '不可见', lock_level: 'D' }),
      e: row({ name: '配角' })
    },
    M_QUANTITIES: { x: row({ value: 28 }), y: row({ value: 30 }), z: row({ value: 13 }) },
    T_DYN_RELATIONS_PACTS: { r: row({ subject_ref: 'a', target_ref: 'u' }) },
    T_DYN_RELATION_AXES: { s: row({ relation_ref: 'r', axis_family: '爱慕', value: 0, minimum: 0, maximum: 100 }) }
  };
  const schema = Object.fromEntries(
    Object.entries(tables).map(([id, rs]) => [
      id,
      { fields: Object.keys(Object.values(rs)[0].values).map((key) => ({ key, type: 'TEXT' })) }
    ])
  );
  return { state: { tables, schema, runtime: { scope: {} } }, contextKey: 'here', revision: 0 };
}
test('watch list, role exceptions, restricted actors, stable identity and directional axes', () => {
  const db = sample(),
    s = heartScope(db);
  assert.equal(s.people.length, 4);
  const [u, a, b, e] = s.people;
  assert(u.lead && a.focus && b.focus && !e.focus);
  assert.notEqual(a.id, b.id);
  assert(u.adult && a.adult && !b.adult && !e.adult);
  const p = { ...defaults('heart'), focus: true };
  assert(enabled(a, p, {}));
  assert(!enabled(a, p, { [a.id]: false }));
  assert(enabled(e, p, { [e.id]: true }));
  assert(!enabled(u, p, {}));
  const f = F.find((f) => f.id === 'f003');
  assert.equal(archiveAxis(s.axes, { o: a.id, d: u.id }, f), '0');
  assert.equal(archiveAxis(s.axes, { o: u.id, d: a.id }, f), null);
  db.state.tables.T_DYN_RELATION_AXES.t = clone(db.state.tables.T_DYN_RELATION_AXES.s);
  assert.equal(archiveAxis(heartScope(db).axes, { o: a.id, d: u.id }, f), null);
  assert.notEqual(heartScope(db, { worldId: 'other' }).key, s.key);
  assert.equal(F.length, 128);
  assert.equal(extra.length, 8);
});
test('layout whitelist omits data, rejects mismatched themes and diagnostic report retains no story text', () => {
  const r = layoutOf({ rows: [{ fid: 'f003', o: 'secret', value: canary, readings: [canary], hist: [canary] }], custom: [] });
  assert(!JSON.stringify(r).includes(canary));
  assert.throws(() =>
    checkLayout(
      'gift',
      r,
      (id) => F.find((x) => x.id === id),
      () => 'heart',
      []
    )
  );
  const db = sample();
  db.state.tables[HEART_WORLD] = { [canary]: { values: { panel: 'heart', payload: { version: 1, text: canary } } } };
  const diag = safeDataInspection({ database: db }).journeyHeart;
  assert.deepEqual(diag, { status: 'available', count: 1, error: null });
  delete db.state.tables[HEART_WORLD][canary].values.payload;
  assert.equal(heartStatus(db).error, 'HEART_FORMAT');
  assert.equal(heartStatus().status, 'unavailable');
  assert.equal(heartStatus(sample()).status, 'empty');
});
test('late status reads are invalidated when changing chats', async () => {
  const w = new Window(),
    slot = w.document.createElement('div');
  let resolve,
    key = 'a';
  const view = mountHeartHost(slot, {
    chatKey: () => key,
    load: async () => ({ mountStatus }),
    getScope: () => ({}),
    world: { read: () => new Promise((r) => (resolve = r)) },
    global: { read: async () => sample() }
  });
  key = 'b';
  view.dispose();
  resolve(sample());
  await view.ready;
  assert.equal(slot.childNodes.length, 0);
  await w.happyDOM.abort();
});

test('two independent themes, per-person exclusions and templates survive a changed watch list', async (t) => {
  const w = new Window({ settings: { disableCSSFileLoading: true } });
  t.after(() => w.happyDOM.abort());
  const db = sample(),
    globalDB = sample(),
    journal = [];
  let reject = false;
  const service = (d) => ({
    read: async () => clone(d),
    async commit(input) {
      if (reject) throw Object.assign(Error('commit conflict'), { code: 'SAVE_CONFLICT' });
      assert.equal(input.expectedRevision, d.revision);
      journal.push(input);
      for (const c of input.changes) (d.state.tables[c.tableId] ??= {})[c.recordId] = { values: clone(c.values) };
      d.revision++;
      return clone(d);
    }
  });
  const mount = async () => {
    const host = w.document.createElement('div');
    w.document.body.appendChild(host);
    const store = await openHeartStore({
      world: service(db),
      global: service(globalDB),
      getScope: () => ({}),
      assertCurrent() {}
    });
    const editor = mountStatus(host, { store });
    const select = (theme) => host.shadowRoot.querySelector('button[data-theme="' + theme + '"]').click();
    const q = (s) => host.shadowRoot.querySelector('section:not([hidden])').shadowRoot.querySelector(s);
    const go = (action, v) => {
      const b = q((q('dialog[open]') ? 'dialog ' : '') + '[data-a="' + action + '"]' + (v == null ? '' : '[data-v="' + v + '"]'));
      assert(b, action);
      b.click();
    };
    return { editor, q, go, select, store };
  };
  const { editor, q, go, select, store } = await mount();
  const [u, a, b, e] = store.scope.people;
  assert.equal(editor.dirty(), false);
  go('range');
  q('#focus').click();
  assert(q('#who' + b.id).checked);
  q('#who' + b.id).click();
  q('#who' + e.id).click();
  go('applyRange');
  go('tri', 1);
  q('#tg1').value = '没走成';
  q('#why1').value = canary;
  go('saveTri');
  go('swap');
  go('close');
  assert(q('#app').textContent.includes('没走成'));
  go('swap');
  go('enableReverse');
  assert(!q('#app').textContent.includes('没走成'));
  go('swap');
  // A renamed existing field and a new field can be shared without cloning any readings.
  q('[data-a="edit"][data-v^="f003."]').click();
  q('#alias').value = '倾心';
  go('saveCell');
  go('page', '心理');
  go('library');
  go('custom');
  q('#customName').value = '归家念';
  q('#ask').value = '最想回哪间屋子？';
  q('#scope').value = 'P';
  q('#kind').value = '文';
  go('create');
  q('#inputValue').value = '北房';
  go('saveCell');
  go('schemes');
  go('uniform');
  go('confirmUniform');
  go('schemes');
  go('storeTemplate');
  q('#recipeName').value = '重逢';
  go('keepTemplate');
  assert(await editor.save(true));
  const common = store.read('global', 'heart');
  assert.equal(common.templates[0].label, '重逢');
  for (const k of [u.id, a.id, b.id, e.id, canary, '没走成', '北房']) assert(!JSON.stringify(common).includes(k));
  select('gift');
  go('range');
  q('#who' + e.id).click();
  go('applyRange');
  go('page', 'book');
  go('takeDeck');
  reject = true;
  assert.equal(await editor.save(), false);
  assert(editor.dirty());
  assert.equal(db.revision, 0);
  reject = false;
  assert(await editor.save());
  assert(!editor.dirty());
  assert.equal(db.revision, 1);
  assert.equal(journal.length, 2);
  assert.equal(store.read('world', 'heart').except[b.id], false);
  assert.equal(store.read('world', 'heart').except[u.id], true);
  assert.equal(store.read('world', 'gift', a.id), null);
  assert(store.read('world', 'gift', e.id).items.length > 0);
  const items = store.read('world', 'heart', a.id).items;
  assert.equal(items.find((x) => x.fid === 'f003').value, '');
  assert.equal(items.find((x) => x.fid === 'f029').readings[1].why, canary);
  const reverse = store.read('world', 'heart', u.id);
  assert.equal(reverse.items.find((x) => x.fid === 'f003').alias, '倾心');
  assert(!JSON.stringify(reverse).includes('北房'));
  assert.equal(common.layout.custom[0].name, '归家念');
  editor.dispose();
  db.state.tables[WORLDLINE_TABLE][WORLDLINE_RECORD].values = worldlineValues({ user_ref: 'u', focus_character_refs: ['b'] });
  const next = await mount();
  next.go('range');
  assert(!next.q('#who' + a.id).checked);
  assert(!next.q('#who' + b.id).checked);
  assert(next.q('#who' + e.id).checked);
  next.q('[data-reset="' + b.id + '"]').click();
  assert(next.q('#who' + b.id).checked);
  next.go('applyRange');
  next.select('gift');
  next.go('range');
  assert(!next.q('#who' + b.id).checked);
  assert(next.q('#who' + e.id).checked);
  next.editor.dispose();
});

import {newPage,entryKey} from '../status/folio-state.js';
import {blankChapter} from '../status/chapters.js';
import {mountFate} from '../status/folio-reader.js';
import {fateGroups} from '../engine/fate-turn.mjs';
test('the final Matrix payload carries one approved clue without leaking the chapter, even on cold reload',async()=>{
 const {host,source,options,expand}=await fixture();await host.ensureDatabase();
 const db=await host.readDatabase();
 await host.commitDatabase({operationId:'actor-fate',contextKey:db.contextKey,expectedRevision:db.revision,changes:[
 {tableId:'T_CHAR_DOSSIER',recordId:'person',values:{name:'司灯人'}}
 ]});
 const api=await openHeartStore(services(host));
 const a=api.scope.people.find(p=>p.name==='司灯人');
 assert(a);
 const b=newPage(5);b.mode='续填';b.setup[0]=canary;b.values[0]=canary;
 const c=blankChapter();c.fields[1]=canary;c.fields[10]='风吹开窗';c.approved=true;b.chapters=[c];
 await api.save('world',[['folio',a.id,{version:1,cast:true,entries:{[entryKey(5,'')]:b}}]]);
 const cold=createMatrixHost(options);cold.register();
 const fresh=await cold.readDatabase();
 assert.equal(fateGroups(fresh.state).length,2);
 await cold.before('normal');
 const active=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
 const payload={messages:source.prompts.filter(p=>!p.marker&&active.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
 await cold.payloadReady(payload);
 const text=JSON.stringify(payload.messages);
 assert(!text.includes(canary));
 assert.equal(payload.messages.filter(m=>m.content.startsWith('[FATE.CELLS]')).length,1);
 assert.match(text,/当场可核　风吹开窗/);
});
test('editor previews a single private request, requires adoption, persists two independent pages, invalidates edits and hides the shelf',async(t)=>{
 const win=new Window({settings:{disableCSSFileLoading:true}});t.after(()=>win.happyDOM.abort());
 const db=sample(),common=sample();
 const service=d=>({read:async()=>clone(d),commit:async(input)=>{
 for(const c of input.changes)(d.state.tables[c.tableId]??={})[c.recordId]={values:clone(c.values)};
 d.revision++;return clone(d);
 }});
 const store=await openHeartStore({world:service(db),global:service(common),getScope:()=>({}),assertCurrent(){}});
 const doc=win.document,host=doc.createElement('div');doc.body.append(host);
 let issued=0;
 const ui=mountStatus(host,{store,prepare:messages=>{
 assert.match(messages[1].content,/关联　主角/);assert(!messages[1].content.includes(store.scope.people[0].id));
 return {ready:true,send:async live=>{live();issued++;return JSON.stringify({S1:'今宵',S100:canary,S110:'那盏灯',A:'起身'})}};
 }});
 host.shadowRoot.querySelector('button[data-theme=folio]').click();
 const q=s=>host.shadowRoot.querySelector('section[data-theme=folio]').shadowRoot.querySelector(s);
 const click=k=>q('[data-do="'+k+'"]').click();
 const edit=(k,v)=>{const el=q('[data-k="'+k+'"]');if(v===undefined)el.click();else{el.value=v;el.dispatchEvent(new win.Event(el.tagName==='TEXTAREA'?'input':'change',{bubbles:true}))}};
 const wait=()=>new Promise(r=>setTimeout(r,12));
 assert.equal(ui.dirty(),false);
 click('attach');click('add');click('design');assert.equal(issued,0);
 click('send');await wait();assert.equal(issued,1);
 for(const j of [0,1,2,3])edit('adopt.'+j);
 click('apply');edit('mode','续填');edit('approved');edit('approve.0');assert(q('[data-k="approve.0"]').checked);
 edit('c.0.10','那盏灯灭了');assert(!q('[data-k="approve.0"]').checked);assert(!q('[data-k=approved]').checked);
 edit('approve.0');click('vol:1');click('choose:5');click('attach');edit('setup.0','<img src=x>');click('save');await wait();
 assert.equal(ui.dirty(),false);
 const card=doc.createElement('section');doc.body.appendChild(card);
 const dispose=mountFate(card,db);
 const el=s=>card.shadowRoot.querySelector(s);
 assert.equal(card.shadowRoot.querySelectorAll('.iceCover').length,2);
 el('.iceCover').click();assert.match(el('article').textContent,/PRIVATE-HEART/);
 el('.toy').click();assert.equal(el('.inside').dataset.on,'1');
 el('[data-vol="1"] .iceCover').click();assert(!el('img'));
 assert.equal(fateGroups(db.state).filter(g=>g.kind==='chapter').length,1);
 edit('hide');click('save');await wait();dispose();
 const next=doc.createElement('section');mountFate(next,db);assert.equal(next.shadowRoot.querySelectorAll('.iceCover').length,1);
 edit('default.5');edit('focus');click('common');await wait();assert(!JSON.stringify(common).includes('那盏灯'));
 ui.dispose();
});

test('fate diagnostics count only the first pending chapter and expose no material or names',()=>{
 const db=sample(),report=()=>safeDataInspection({database:db}).journeyFate;
 assert.equal(report().status,'empty');
 const b=newPage(0);b.mode='续填';b.setup[0]=canary;b.chapters=[blankChapter(),blankChapter()];
 b.chapters[1].approved=true;
 db.state.tables[HEART_WORLD]={[canary]:{values:{panel:'folio',payload:{version:1,entries:{[canary]:b}}}}};
 const before=clone(db);
 assert.deepEqual(report(),{status:'available',pages:1,chapters:2,automatic:1,authorised:0,error:null});assert.deepEqual(db,before);
 b.chapters[0].state='错过';assert.equal(report().authorised,1);
 delete b.chapters;assert.equal(report().error,'FATE_FORMAT');assert(!JSON.stringify(report()).includes(canary));
});

function statusFixture(t, options={}) {
  const win=new Window({settings:{disableCSSFileLoading:true}});
  const host=win.document.createElement('div');
  win.document.body.append(host);
  win.confirm=()=>true;
  const ui=mountStatus(host,{store:{scope:heartScope(sample()),read:()=>null,save:async()=>{}},...options});
  const select=theme=>host.shadowRoot.querySelector('button[data-theme="'+theme+'"]').click();
  const panel=theme=>host.shadowRoot.querySelector('section[data-theme="'+theme+'"]').shadowRoot;
  const q=s=>panel('folio').querySelector(s);
  const press=cmd=>q('[data-do="'+cmd+'"]').click();
  select('folio');
  t.after(async()=>{ui.dispose();await win.happyDOM.abort()});
  return {ui,win,host,select,q,press,panel};
}
test('status reload is exclusive across themes, keeps drafts on error and releases the lock for retry',async t=>{
  const slow=Promise.withResolvers();
  let count=0;
  const {host,ui,select,q,press}=statusFixture(t,{refresh:()=>{count++;return slow.promise}});
  press('attach');
  assert(ui.dirty());
  press('refresh');press('refresh');
  assert.equal(count,1);
  assert.equal(ui.pending(),true);
  assert.match(host.shadowRoot.querySelector('p').textContent,/重读/);
  assert.equal(await ui.save(),false);
  select('gift');
  assert.equal(host.shadowRoot.querySelector('button[aria-pressed=true]').dataset.theme,'folio');
  press('add');
  assert.equal(q('[data-k="c.0.0"]'),null);
  slow.reject(Error(canary));
  await new Promise(r=>setImmediate(r));
  assert(!ui.pending()&&ui.dirty());
  assert.match(q('[role=status]').textContent,/重读失败/);
  assert.doesNotMatch(q('[role=status]').textContent,/PRIVATE/);
  assert.equal(await ui.save(),true);
  assert.equal(ui.dirty(),false);
});
test('a world save conflict does not direct someone to export a field recipe as a backup of personal readings',async t=>{
  const {ui,press,q}=statusFixture(t,{store:{scope:heartScope(sample()),read:()=>null,save:async()=>{throw Object.assign(Error(canary),{code:'SAVE_CONFLICT'})}}});
  press('attach');
  assert.equal(await ui.save(),false);
  assert(ui.dirty());
  const text=q('[role=status]').textContent;
  assert.match(text,/草稿/);
  assert.doesNotMatch(text,/导出配方|PRIVATE/);
  assert.match(text,/重读.*(丢|放弃|替换)/);
});
test('the live host blocks leave during reload and ignores a late read after replacement or chat change',async t=>{
  const win=new Window({settings:{disableCSSFileLoading:true}});
  const slot=win.document.createElement('div');
  win.document.body.append(slot);
  const slow=Promise.withResolvers();
  let reads=0,key='here';
  const view=mountHeartHost(slot,{
    chatKey:()=>key,load:async()=>({mountStatus}),getScope:()=>({}),assertIdle(){},
    world:{read:()=>++reads===1?Promise.resolve(sample()):slow.promise},global:{read:async()=>sample()}
  });
  t.after(()=>win.happyDOM.abort());
  await view.ready;
  const root=slot.firstElementChild.shadowRoot;
  root.querySelector('button[data-theme="folio"]').click();
  const button=root.querySelector('section[data-theme="folio"]').shadowRoot.querySelector('[data-do="refresh"]');
  button.click();button.click();
  assert.equal(reads,2);
  assert.equal(view.requestLeave().allowed,false);
  assert.equal(await view.confirmLeave(),false);
  assert.deepEqual(view.diagnostic(),{status:'available',stage:'reload',busy:true,error:null});
  key='other';
  assert.equal(view.diagnostic(),undefined);
  view.dispose();
  slow.resolve(sample());
  await new Promise(r=>setImmediate(r));
  assert.equal(slot.childElementCount,0);
});
test('the status lock report is read-only, redacted and clears after an explicit save retry',async t=>{
  const db=sample(),copy=clone(db);
  let calls=0;
  const slow=Promise.withResolvers();
  const {ui,press}=statusFixture(t,{store:{scope:heartScope(db),read:()=>null,save:()=>++calls===1?slow.promise:Promise.resolve()}});
  const inspect=()=>safeDataInspection({database:db,statusControls:ui.diagnostic()}).journeyStatusControls;
  assert.equal(inspect().status,'empty');
  press('attach');
  const saving=ui.save();
  assert.equal(await ui.save(),false);
  assert.equal(calls,1);
  assert.deepEqual(inspect(),{status:'available',stage:'save',busy:true,error:null});
  slow.reject(Object.assign(Error(canary),{code:canary}));
  assert.equal(await saving,false);
  assert.deepEqual(inspect(),{status:'error',stage:'save',busy:false,error:'HEART_SAVE'});
  const report=safeDataInspection({database:db,statusControls:{stage:canary,error:canary,status:'error',contents:canary}});
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE-HEART/);
  assert.equal(report.journeyStatusControls.stage,'idle');
  assert.equal(report.journeyStatusControls.error,null);
  assert.deepEqual(db,copy);
  assert(await ui.save());
  assert.equal(calls,2);
  assert.deepEqual(inspect(),{status:'available',stage:'save',busy:false,error:null});
});

function privacyEditor(t, db, saved = new Map()) {
  const scope = heartScope(db);
  const store = {
    scope,
    read: (loc, theme, id = '') => clone(saved.get([loc, theme, id].join('/')) ?? null),
    save: async (loc, rows) => {
      for (const [theme, id, payload] of rows) saved.set([loc, theme, id].join('/'), clone(payload));
    }
  };
  const { ui, panel, select } = statusFixture(t, {store});
  select('heart');
  const q = (s) => panel('heart').querySelector(s);
  const go = (action, value) => {
    const parent = q('dialog[open]') || panel('heart');
    const b = parent.querySelector('[data-a="' + action + '"]' + (value == null ? '' : '[data-v="' + value + '"]'));
    assert(b, action + ' / ' + value);
    b.click();
  };
  const enable = (person) => {
    go('range');
    const target = q('#who' + person.id);
    if (!target.checked) target.click();
    go('applyRange');
    go('people');
    go('choose', person.id);
  };
  const modules = () => { go('options'); go('modules'); };
  const privatePage = () => go('page', '私密');
  return {ui, q, go, enable, modules, privatePage, saved, people: scope.people};
}

test('school romance and local diary work with no adult option and never enter a shared layout', async (t) => {
  const db = sample();
  db.state.tables.M_QUANTITIES.x.values.value = 16;
  const card = privacyEditor(t, db);
  const {ui, q, go, enable, modules, privatePage, saved, people: [, , pupil]} = card;
  enable(pupil);
  go('library'); go('kits');
  const kit = [...q('dialog').querySelectorAll('[data-a="kit"]')].find((k) => k.textContent.includes('放学以后'));
  assert(kit && !kit.disabled);
  kit.click();
  assert.match(q('#app').textContent, /告白勇气/);
  assert.match(q('#app').textContent, /隐秘甜头/);
  modules();
  q('#diary').click();
  assert(!q('#ns').checked);
  go('saveMods');
  privatePage();
  assert.match(q('#app').textContent, /悄悄话/);
  assert.doesNotMatch(q('#app').textContent, /器官状态|欲念/);
  go('library');
  assert(q('[data-pick="z19draft"]'));
  assert(!q('[data-pick="z17desire"]'));
  go('custom');
  assert.match(q('#dlg .msg').textContent, /悄悄话/);
  assert(!q('#where'));
  q('[data-pick="z19draft"]').click();
  go('install');
  assert(!q('#usage'));
  q('#inputValue').value = canary;
  go('saveCell');
  assert(q('#app').textContent.includes(canary));
  assert(await ui.save());
  assert(await ui.save(true));
  const common = JSON.stringify(saved.get('global/heart/'));
  assert(!/z19|confirmedAdults|privatePage|PRIVATE-HEART/.test(common));
  const item = saved.get('world/heart/' + pupil.id).items.find((x) => x.fid === 'z19draft');
  assert.equal(item.use, '内页');
  assert.equal(item.value, canary);
  const next = privacyEditor(t, db, saved);
  next.privatePage();
  assert(next.q('#app').textContent.includes(canary));
});

test('only unmarked adult roles can be confirmed locally and a later age takes priority', async (t) => {
  const db = sample();
  const {ui, go, q, enable, modules, privatePage, saved, people:[u, a, b, unknown]} = privacyEditor(t, db);
  assert(unknown.ageUnspecified && !b.ageUnspecified);
  enable(unknown);
  modules();
  q('#ns').click();
  assert(q('#diary').checked);
  assert(!q('#confirm-' + b.id) && !q('#confirm-' + a.id) && !q('#confirm-' + u.id));
  assert(!q('#confirm-' + unknown.id).checked);
  go('saveMods'); privatePage();
  assert(!q('[data-v="器官状态"]'));
  modules();
  q('#confirm-' + unknown.id).click();
  go('saveMods'); privatePage();
  assert(q('[data-v="器官状态"]'));
  go('library'); go('bucket', '');
  assert(q('[data-pick="z17attract"]'));
  go('close');
  go('target'); q('#dest').value = b.id; go('applyTarget'); privatePage();
  go('library'); go('bucket', '');
  assert(!q('[data-pick="z17attract"]'));
  assert(q('[data-pick="z19draft"]'));
  go('close');
  assert(await ui.save());
  assert.deepEqual(saved.get('world/heart/').confirmedAdults, [unknown.id]);
  assert(await ui.save(true));
  assert(!JSON.stringify(saved.get('global/heart/')).includes(unknown.id));
  const again = privacyEditor(t, db, saved);
  again.privatePage();
  assert(again.q('[data-v="器官状态"]'));
  again.modules();
  again.q('#confirm-' + unknown.id).click();
  again.go('saveMods');
  assert(!again.q('[data-v="器官状态"]'));
  for (const ref of ['z', 'missing']) {
    db.state.tables.T_CHAR_DOSSIER.e.values.age_raw = ref;
    const next = privacyEditor(t, db, saved);
    next.privatePage();
    assert(next.q('[data-v="悄悄话"]') && !next.q('[data-v="器官状态"]'));
    next.modules();
    assert(!next.q('#confirm-' + unknown.id));
  }
});

test('private three-person fields follow the third person and disappear on withdrawal without erasing data', async (t) => {
  const {ui, go, q, enable, modules, privatePage, saved, people:[u, a, b, guest]} = privacyEditor(t, sample());
  enable(a);
  modules();
  q('#ns').click();
  q('#confirm-' + guest.id).click();
  go('saveMods');
  const third = (person) => {
    go('target');
    assert.equal(q('#dest').value, u.id);
    q('#third').value = person.id;
    go('applyTarget');
    privatePage();
  };
  const create = () => {
    go('library'); go('custom');
    q('#customName').value = '三人记录';
    q('#ask').value = '记一件事';
    q('#scope').value = 'T';
    q('#kind').value = '文';
    assert(q('#where option[value="私密"][selected]'));
    q('#where').value = '私密';
    assert.equal(q('#where').value, '私密');
    go('create');
  };
  third(b); create();
  assert.match(q('#dlg .msg').textContent, /符合条件/);
  go('close');
  third(guest); create();
  q('#inputValue').value = canary;
  go('saveCell');
  assert(q('#app').textContent.includes(canary));
  third(b);
  assert(!q('#app').textContent.includes(canary));
  third(guest);
  modules();
  q('#confirm-' + guest.id).click();
  go('saveMods');
  assert(!q('#app').textContent.includes(canary));
  go('library'); go('bucket', '');
  assert(!q('#hits').textContent.includes('三人记录'));
  assert(q('[data-pick="z19draft"]'));
  go('close');
  assert(await ui.save());
  assert(saved.get('world/heart/' + a.id).items.some((x) => x.c === guest.id && x.value === canary));
});

test('private page inspection is read-only and never includes names, ages or confirmation keys', () => {
  const db=sample();
  const report=()=>safeDataInspection({database:db}).journeyHeartPrivacy;
  assert.equal(safeDataInspection({}).journeyHeartPrivacy.status,'unavailable');
  assert.equal(report().status,'empty');
  const payload={version:1, privatePage:true, adult:true, confirmedAdults:[canary]};
  db.state.tables[HEART_WORLD]={[canary]:{values:{panel:'heart',payload}}};
  const before=clone(db);
  assert.deepEqual(report(),{status:'available',pages:1,invalid:0,error:null});
  assert.deepEqual(db,before);
  payload.confirmedAdults={name:canary};
  assert.equal(report().error,'HEART_PRIVACY_FORMAT');
  assert(!JSON.stringify(report()).includes(canary));
});
