import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with { type: 'json' };
import { Runtime } from '../engine/runtime.mjs';
import { initializeState } from '../engine/materials.mjs';
import { acceptReply } from '../engine/reply.mjs';
import { heartScope, heartSchema, heartId, HEART_WORLD } from '../engine/heart-store.mjs';
import { fateMessages, fateGroups } from '../engine/fate-turn.mjs';
import {
  newPage,
  entryKey,
  pageDraft,
  proposal,
  applyDraft,
  validEdit,
  currentChapter
} from '../status/folio-state.js';
import { blankChapter } from '../status/chapters.js';
import { weave, narration, formatRow } from '../status/fate-guide.js';
import { safeDataInspection } from '../inspection-report.js';
import { decks } from '../status/volumes.js';
import { diaryIds } from '../status/field-bank.js';

const load = (i = 5) => {
  const e = new Runtime(
    initializeState(catalog, { world_ref: 'world', session_ref: 'session', branch_ref: 'main', audience: 'author' })
  );
  for (const [k, name] of [
    ['a', '守门人'],
    ['u', '来客']
  ])
    e.newRecord('T_CHAR_DOSSIER', { name }, k);
  const { key, people } = heartScope({ state: e.data });
  const a = people.find((p) => p.entity === 'a').id,
    u = people.find((p) => p.entity === 'u').id;
  e.data.schema[HEART_WORLD] = heartSchema(HEART_WORLD);
  const put = (panel, payload) =>
    e.newRecord(
      HEART_WORLD,
      { scope_key: key, panel, payload: { version: 1, cast: true, ...payload } },
      heartId(key, panel, a)
    );
  const x = {
    id: ['f005', a, u, ''].join('.'),
    fid: 'f005',
    o: a,
    d: u,
    c: '',
    on: true,
    use: '续填',
    value: '0',
    hist: []
  };
  const k = entryKey(i, u),
    b = newPage(i, u);
  b.setup[0] = 'PRIVATE-BEFORE';
  b.values[0] = 'PRIVATE-PAST';
  b.mode = '续填';
  b.cue = '{{本人}}问{{主控}}，你从哪里来？';
  b.approved = true;
  b.chapters = ['今夜的钥匙', 'PRIVATE-FUTURE'].map((t) => {
    const c = blankChapter();
    c.approved = true;
    c.fields[1] = 'PRIVATE-BOOK';
    c.fields[10] = t;
    return c;
  });
  put('folio', { leadId: u, entries: { [k]: b } });
  put('heart', { items: [x] });
  const read = (p) => e.record(HEART_WORLD, heartId(key, p, a)).values.payload;
  return {
    e,
    x: () => read('heart').items[0],
    b: () => read('folio').entries[k],
    groups: () => Object.fromEntries(fateGroups(e.data).map((g) => [g.kind, '【奇' + g.code + '】']))
  };
};
const reply = (cells) =>
  '<reply><title>来客</title><body>1 门开了，钥匙交给了旁人。\n\n2 来客挽起了袖子。</body><cells>' +
  cells +
  '</cells><archive/></reply>';
const send = (f, lines, n = 'one') => acceptReply(f.e, reply(lines.join('\n')), n);
test('private diary fields stay out of both messages even with stale reference or refill flags', () => {
  const f = load(), x = f.x();
  f.b().mode = '内页';
  assert.ok(fateMessages(f.e.data).length);
  assert.ok(diaryIds.size);
  for (const fid of diaryIds) {
    x.fid = fid;
    x.id = [fid, x.o, x.d, x.c].join('.');
    x.value = 'PRIVATE-DIARY';
    for (const use of ['参考', '续填']) {
      x.use = use;
      assert.deepEqual(fateMessages(f.e.data), []);
    }
  }
});

test('each chapter owns its only approved cue even for identical casts and reversed group order', () => {
  const f = load(), db = f.e.data;
  const owner = fateGroups(db).find((g) => g.kind === 'chapter');
  const entries = db.tables[HEART_WORLD][owner.rid].values.payload.entries;
  for (const [i] of decks.entries()) {
    const b = newPage(i, f.b().target);
    b.mode = '续填';
    b.chapters = structuredClone(f.b().chapters);
    b.chapters[0].fields[10] = '当班信物第' + i + '件';
    entries[entryKey(i, b.target)] = b;
  }
  const groups = fateGroups(db);
  assert.equal(groups.filter((g) => g.kind === 'chapter').length, decks.length);
  for (const list of [groups, groups.toReversed()]) {
    const [scene, cells] = narration(list).map((m) => m.content);
    assert.doesNotMatch(scene + cells, /PRIVATE/);
    assert.doesNotMatch(scene, /当场可核/);
    assert.equal(cells.split('先认组头下那一件事').length, 2);
    for (const g of list.filter((v) => v.kind === 'chapter')) {
      assert.equal(cells.split(g.lines[0]).length, 2);
      assert.ok(cells.includes('【奇' + g.code + '】\n1 当场进度　' + g.lines[0] + '\n'));
    }
  }
});

test('two namesakes can cite the same transfer for opposite chapter outcomes and separate scores', () => {
  const f = load(), e = f.e;
  e.newRecord('T_CHAR_DOSSIER', { name: '守门人' }, 'b');
  const { key, people } = heartScope({ state: e.data });
  const b = people.find((p) => p.entity === 'b').id;
  const actor = f.x().o;
  const record = (id, panel) => e.record(HEART_WORLD, heartId(key, panel, id)).values.payload;
  for (const panel of ['heart', 'folio']) {
    const payload = structuredClone(record(actor, panel));
    if (panel === 'heart') {
      const x = payload.items[0];
      x.o = b;
      x.id = [x.fid, b, x.d, x.c].join('.');
    } else {
      Object.values(payload.entries)[0].chapters[0].fields[10] = '来客把钥匙转交旁人';
    }
    e.newRecord(HEART_WORLD, { scope_key: key, panel, payload }, heartId(key, panel, b));
  }
  const plan = fateGroups(e.data);
  const section = (id, kind) => {
    const rid = heartId(key, kind === 'heart' ? kind : 'folio', id);
    return '【奇' + plan.find((g) => g.kind === kind && g.rid === rid).code + '】';
  };
  assert.equal(new Set(plan.map((g) => g.code)).size, 6);
  const cells = fateMessages(e.data).at(-1).content;
  assert.ok(cells.includes(section(b, 'chapter') + '\n1 当场进度　当场可核　来客把钥匙转交旁人'));
  assert.ok(cells.includes(section(actor, 'chapter') + '\n1 当场进度　当场可核　今夜的钥匙'));
  send(f, [
    section(b, 'chapter'), '1：应验／钥匙交给了旁人 | P1',
    section(actor, 'heart'), '1：8 | P1',
    section(b, 'heart'), '1：83 | P1',
    section(actor, 'chapter'), '1：走岔／钥匙交给了旁人 | P1'
  ]);
  assert.equal(f.x().value, '8');
  assert.equal(record(b, 'heart').items[0].value, '83');
  assert.equal(f.b().chapters[0].state, '走岔');
  assert.equal(Object.values(record(b, 'folio').entries)[0].chapters[0].state, '应验');
});

test('opportunity hints respect pending, already opened and concluded opportunities', () => {
  const f = load(), chapter = f.b().chapters[0];
  const prompts = () => fateMessages(f.e.data).at(-1).content;
  const old = f.groups().chapter;
  assert.doesNotMatch(prompts(), /不再填开启/);
  chapter.chance = '开启';
  assert.ok(!prompts().includes(old));
  assert.match(prompts(), /2 机缘进度　只看这件事，已开启，不再填开启/);
  for (const chance of ['取得', '旁落', '关闭']) {
    chapter.chance = chance;
    assert.doesNotMatch(prompts(), /机缘进度/);
    assert.match(prompts(), /今夜的钥匙/);
    assert.match(prompts(), /3 人物凭据/);
  }
  f.b().chapters[1].approved = false;
  chapter.state = '走岔';
  assert.doesNotMatch(prompts(), /PRIVATE|今夜的钥匙|先认组头/);
});

test('share score guidance only for writable scores and keep exact scales, overrides, zero and group hashes', () => {
  const f = load();
  f.b().mode = '内页';
  const x = f.x();
  x.guide = '要紧的事，还肯托付几件？';
  x.alias = '托付';
  const groups = fateGroups(f.e.data), before = structuredClone(groups);
  const [scene, cells] = narration(groups, 'my_cells').map((m) => m.content);
  assert.match(scene, /托付　0/);
  assert.match(cells, /<my_cells>/);
  assert.match(cells, /要紧的事，还肯托付几件？ 50 托付小事，100 敢把退路交出去。/);
  assert.match(cells, /空白是未知/);
  assert.match(cells, /别从一种情绪推满一排/);
  assert.equal(cells.split('0–100').length, 2);
  assert.deepEqual(groups, before);
  assert.match(groups[0].fill[0].hint, /75 影响明显/);
  const one = (f) => narration([{ kind: 'heart', name: '甲', lines: [],
    fill: [{ f, n: 1, name: f.name, hint: formatRow(f) }] }]).map((m) => m.content).join('\n');
  for (const spec of [{kind:'文'}, {kind:'次'}, {kind:'次',unit:'次/分'}, {kind:'阶',levels:['一','二']}]) {
    const prompt = one({ ...spec, scope: 'P', name: '自定', ask: '亲见何事？' });
    assert.match(prompt, /亲见何事/);
    assert.doesNotMatch(prompt, /0–100|托付什么|当场进度/);
  }
  const personal = one({kind:'+', scope:'P', name:'完成度', ask:'交了几成？'});
  assert.match(personal, /75 已交四分之三/);
  assert.doesNotMatch(personal, /托付什么/);
  x.lock = true;
  assert.equal(fateMessages(f.e.data).length, 1);
  assert.doesNotMatch(fateMessages(f.e.data)[0].content, /要紧的事|0–100/);
});

test('on-demand fate prompt inspection exposes only counts and fixed errors, never the cue or dossier', () => {
  const read = (state) => safeDataInspection({database: state && {state}}).journeyFatePrompt;
  assert.equal(read().status, 'unavailable');
  const f = load(), db = f.e.data;
  f.b().chapters[0].chance = '开启';
  const before = structuredClone(db);
  assert.deepEqual(read(db), {status:'available', groups:3, scores:1, chapters:1, linked:1,
    opportunities:1, opened:1, error:null});
  assert.deepEqual(db, before);
  f.b().mode = '内页';
  f.x().lock = true;
  assert.equal(read(db).status, 'empty');
  f.x().lock = false;
  f.x().hist = null;
  f.x().value = '';
  const invalid = read(db);
  assert.equal(invalid.error, 'FATE_PROMPT_READ');
  assert.doesNotMatch(JSON.stringify(invalid), /PRIVATE|守门人|来客|信任度|钥匙/);
});
test('chapters project only the current authorised clue, zero and literal names, never the book', () => {
  const f = load(),
    out = () => JSON.stringify(fateMessages(f.e.data));
  assert.match(out(), /守门人问来客/);
  assert.match(out(), /今夜的钥匙/);
  assert.match(out(), /信任度　0/);
  assert(!out().includes('PRIVATE'));
  f.b().chapters[0].approved = false;
  assert(!out().includes('今夜'));
  f.b().mode = '参考';
  f.b().chapters[0].approved = true;
  assert(!out().includes('今夜'));
  assert(!f.groups().chapter);
  f.b().approved = false;
  assert(!out().includes('从哪里来'));
  f.x().lock = true;
  assert(!out().includes('FATE.CELLS'));
  f.b().mode = '内页';
  f.x().use = '内页';
  assert.equal(out(), '[]');
  assert.equal(weave('有{{格}}', { 格: 0 }), '有0');
  assert.equal(weave('有{{格}}', {}), '');
});
test('chapter, opportunity, witness and a number follow one journal transaction without replaying evidence', () => {
  const f = load(),
    g = f.groups();
  const lines = [
    g.heart,
    '1：25 | P1、P2',
    g.folio,
    '3：今天变了 | P1',
    g.chapter,
    '1：碰面／门开了 | P1',
    '2：旁落／钥匙交给了旁人 | P1',
    '3：来客挽起了袖子。 | P2'
  ];
  const r = send(f, lines);
  assert.equal(f.x().value, '25', JSON.stringify(r).slice(-1200));
  assert.equal(f.b().values[2], '今天变了');
  assert.equal(f.b().chapters[0].log.length, 3);
  assert.equal(f.b().chapters[0].chance, '旁落');
  assert.equal(currentChapter(f.b()), 0);
  assert.equal(send(f, lines).status, 'REPLAY');
  assert.equal(f.b().chapters[0].log.length, 3);
  assert(!JSON.stringify(fateMessages(f.e.data)).includes('机缘进度'));
  send(f, [f.groups().chapter, '1：走岔／门开了 | P1'], 'two');
  assert.equal(currentChapter(f.b()), 1);
  assert.match(JSON.stringify(fateMessages(f.e.data)), /PRIVATE-FUTURE/);
  assert(!JSON.stringify(f.e.data.tables.T_SYS_CHANGE_LOG || {}).includes('PRIVATE'));
});
test('bad references, quotes, wrong slot, duplicate group, scale, stale group and invalid ordinary sheet roll back together', () => {
  for (const bad of [
    '1：碰面／门开了 | P2',
    '1：碰面／门开了 | P9',
    '1：碰面／无中生有 | P1',
    '4：未知 | P1',
    '1：错过／门开了 | P1\n【不存在的表】\n1：否',
    '1：走岔／门开了 | P1\n【奇aaaaaaaaaaaa】\n3：门开了 | P1'
  ]) {
    const f = load(),
      g = f.groups();
    send(f, [g.heart, '1：12 | P1', g.chapter, bad]);
    assert.equal(f.x().value, '0');
    assert.equal(f.b().chapters[0].log.length, 0);
  }
  for (const v of ['101', '1.2', '-1', '3 | P1\n1：2']) {
    const f = load();
    send(f, [f.groups().heart, '1：' + v + ' | P1']);
    assert.equal(f.x().value, '0');
  }
  const f = load(),
    g = f.groups();
  send(f, [g.chapter, '3：门开了 | P1', g.chapter, '1：应验／门开了 | P1']);
  assert.equal(f.b().chapters[0].log.length, 0);
  send(f, [g.heart, '1：34 | P1'], 'two');
  assert.equal(f.x().value, '0');
});
test('all eight drafts omit locks and unselected fields; chapter allocation is unbounded and tuning can only revise witnessed judgements', () => {
  for (const [i, d] of decks.entries()) {
    const b = newPage(i);
    b.locks[0] = true;
    b.chapters = Array.from({ length: 110 }, blankChapter);
    const make = (s) => pageDraft(d, b, '甲', '乙', '丙', s);
    const plan = make('design');
    assert(!plan.allowed.has('V1'));
    assert(!plan.allowed.has('V' + d.fields.length));
    assert(plan.allowed.has('S1309'));
    const rows = proposal('{"S100":"章名","S102":"跳过","S103":"假记忆","A":"走开"}', plan.allowed, d);
    const page = applyDraft(b, rows);
    assert.equal(page.chapters[0].fields[3], '');
    assert(!page.approved);
    assert.throws(() => proposal('{"V1":"锁定"}', plan.allowed, d));
    assert.throws(() => proposal('{"S102":"全知"}', plan.allowed, d));
    b.chapters[1].log.push({ label: '人物凭据', quote: '我来了。' });
    const tune = make('tune');
    assert(!tune.allowed.has('V109'));
    assert(tune.allowed.has('V120'));
    assert(!tune.allowed.has('S1'));
  }
  const b = newPage(7);
  b.values[0] = '甲乙丙';
  b.values[1] = '甲丙';
  assert(validEdit(decks[7], b));
  b.values[1] = '丙';
  assert(!validEdit(decks[7], b));
});

import { fixture } from './fixtures/turn-review-host.js';
import { openHeartStore } from '../engine/heart-store.mjs';
import { describeReviewForms, editReviewDocument } from '../engine/review-form-document.mjs';
test('confirmed turn, ordinary rows and chapter progression share replay and undo, with editable evidence', async () => {
  const f = await fixture(),
    { host } = f,
    db = await host.readDatabase();
  await host.commitDatabase({
    operationId: 'fate-person',
    contextKey: db.contextKey,
    expectedRevision: db.revision,
    changes: [{ tableId: 'T_CHAR_DOSSIER', recordId: 'keeper', values: { name: '司灯' } }]
  });
  const store = await openHeartStore({
    world: { read: () => host.readDatabase(), commit: (v, o) => host.commitDatabase(v, o) },
    global: { read: async () => ({}) },
    getScope: () => ({}),
    assertCurrent() {}
  });
  const p = store.scope.people.find((x) => x.name === '司灯'),
    b = newPage(0);
  b.mode = '续填';
  b.chapters = [blankChapter()];
  b.chapters[0].approved = true;
  b.chapters[0].fields[10] = '船夫收信';
  await store.save('world', [['folio', p.id, { version: 1, cast: true, entries: { '0:': b } }]]);
  const state = (await host.readDatabase()).state,
    g = fateGroups(state).find((g) => g.kind === 'chapter');
  const cells = '【奇' + g.code + '】\n1：碰面／信已交给船夫 | P1\n2：开启／信已交给船夫 | P1';
  const view = describeReviewForms(state, { cells }).cells;
  assert.equal(view.groups[0].rows[0].label, '当场进度');
  assert.equal(view.groups[0].rows[1].label, '机缘进度');
  const edited = editReviewDocument(view, { [view.groups[0].rows[0].start]: '应验／信已交给船夫' });
  assert.equal(edited, cells.replace('碰面', '应验'));
  const now = async () =>
    (await host.readDatabase()).state.tables[HEART_WORLD][g.rid].values.payload.entries[g.key].chapters[0];
  f.ctx.chat.push({ mes: f.reply().replace('<cells>', '<cells>' + edited + '\n') });
  await host.sync();
  assert.equal((await now()).state, '未至');
  await host.confirmTurn(await f.draft());
  assert.equal(await f.hp(), 7);
  assert.equal((await now()).state, '应验');
  assert.equal((await now()).chance, '开启');
  await host.sync();
  assert.equal((await now()).log.length, 2);
  f.ctx.chat.pop();
  await host.sync();
  assert.equal(await f.hp(), 10);
  assert.equal((await now()).log.length, 0);
});
