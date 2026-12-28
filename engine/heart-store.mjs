import { stableId, clone, stable, fail } from './common.mjs';
import { readWorldlineConfig } from './worldline-config.mjs';
import { matrixRecordVisible, matrixRecordIndex, matrixFieldVisible } from './prompt-boundary.mjs';
import { characterAge } from './character-age.mjs';
import { mediaTargets } from '../media-atlas.js';

export const HEART_DEFAULT = 'X_JOURNEY_HEART_DEFAULTS',
  HEART_WORLD = 'X_JOURNEY_HEART_SHEETS';
export function heartSchema(id) {
  return {
    id,
    label: id === HEART_DEFAULT ? '状态栏通用方案' : '状态栏本世界记录',
    program_owned: true,
    prompt_omit: true,
    fields: [
      ['row_uuid', 'ID', '记录'],
      ['scope_key', 'TEXT', '范围'],
      ['panel', 'TEXT', '主题'],
      ['payload', 'JSON', '内容']
    ].map(([key, type, label]) => ({ key, type, label, program_owned: true, prompt_omit: true }))
  };
}
const asId = (value) => 'h' + stableId(value).replaceAll('-', '');
const themes = ['heart', 'gift', 'folio'];
export const heartId = (scope, name, owner = '') => asId([HEART_WORLD, scope, name, owner]);
const record = (db, table, id) => db?.state?.tables?.[table]?.[id]?.values;
const validShape = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const ok = (v) => {
  if (!v) fail('HEART_FORMAT', '状态栏记录未通过校验，原记录已保留。');
};
export function checkHeartDefault(change) {
  const { recordId, values } = change;
  ok(themes.some((name) => recordId === asId([HEART_DEFAULT, name])));
  if (change.remove) return;
  ok(
    values &&
      recordId === asId([HEART_DEFAULT, values.panel]) &&
      values.scope_key === 'global' &&
      Object.keys(values).every((k) => ['panel', 'scope_key', 'payload'].includes(k))
  );
  const p = values.payload;
  if (values.panel === 'folio') {
    ok(
      validShape(p) &&
        p.version === 1 &&
        Object.keys(p).every((k) => ['version', 'lead', 'focus', 'books'].includes(k)) &&
        typeof p.lead === 'boolean' &&
        typeof p.focus === 'boolean' &&
        Array.isArray(p.books) &&
        p.books.length === new Set(p.books).size &&
        p.books.every((i) => Number.isInteger(i) && i >= 0 && i < 8)
    );
    return;
  }
  ok(
    validShape(p) &&
      p.version === 1 &&
      typeof p.lead === 'boolean' &&
      typeof p.focus === 'boolean' &&
      Array.isArray(p.pages) &&
      ['全知', '只看数值', '只看心声', '藏起'].includes(p.lens)
  );
  ok(Object.keys(p).every((k) => ['version', 'lead', 'focus', 'pages', 'lens', 'layout', 'templates'].includes(k)));
  // Cross-world settings have no subject, subject-specific overrides, or readings.
  const shape = (obj, keys) => ok(validShape(obj) && Object.keys(obj).every((k) => keys.includes(k)));
  const strings = (xs) => ok(Array.isArray(xs) && xs.every((v) => typeof v === 'string'));
  strings(p.pages);
  ok(p.pages.every((k) => ['感情', '心理', '黑化', '生理', '事业', '流转', '前世', '攻略', '自建'].includes(k)));
  function layout(r) {
    shape(r, ['items', 'custom', 'route', 'pins']);
    ok(Array.isArray(r.items) && Array.isArray(r.custom));
    for (const x of r.items) {
      shape(x, ['fid', 'alias', 'guide', 'hide', 'on', 'loc', 'color', 'lock']);
      ok(typeof x.fid === 'string' && ['alias', 'guide', 'loc'].every((k) => !(k in x) || typeof x[k] === 'string'));
      ok(
        ['hide', 'on', 'lock'].every((k) => !(k in x) || typeof x[k] === 'boolean') &&
          (!('color' in x) || Number.isInteger(x.color))
      );
    }
    for (const f of r.custom) {
      shape(f, ['id', 'name', 'kind', 'scope', 'page', 'ask', 'levels', 'private', 'group']);
      ok(
        f.private === false &&
          f.page !== '私密' &&
          ['id', 'name', 'kind', 'scope', 'page', 'ask', 'group'].every((k) => typeof f[k] === 'string')
      );
      strings(f.levels);
    }
    if ('route' in r) strings(r.route);
    if ('pins' in r) strings(r.pins);
  }
  layout(p.layout);
  ok(Array.isArray(p.templates));
  for (const t of p.templates) {
    shape(t, ['label', 'layout']);
    ok(typeof t.label === 'string');
    layout(t.layout);
  }
}
export function heartStatus(database) {
  const tables = database?.state?.tables;
  if (!tables) return { status: 'unavailable', count: 0, error: null };
  const list = Object.values(tables[HEART_WORLD] ?? {});
  const bad = list.some((r) => !themes.includes(r.values?.panel) || r.values?.payload?.version !== 1);
  return {
    status: bad ? 'error' : list.length ? 'available' : 'empty',
    count: list.length,
    error: bad ? 'HEART_FORMAT' : null
  };
}
// On-demand configuration health only. Do not report ages, confirmations,
// people, or any of the saved diary text.
export function heartPrivacyStatus(database) {
  const tables = database?.state?.tables;
  const out = { status: tables ? 'empty' : 'unavailable', pages: 0, invalid: 0, error: null };
  for (const row of Object.values(tables?.[HEART_WORLD] ?? {})) {
    const p = row?.values?.payload;
    if (row?.values?.panel !== 'heart' || !validShape(p) || Array.isArray(p.items)) continue;
    if ((p.privatePage !== undefined && typeof p.privatePage !== 'boolean') ||
        (p.adult !== undefined && typeof p.adult !== 'boolean') ||
        (p.confirmedAdults !== undefined && (!Array.isArray(p.confirmedAdults) ||
         p.confirmedAdults.some((id) => typeof id !== 'string')))) {
      out.invalid++;
    } else if (p.privatePage === true || p.adult === true) out.pages++;
  }
  if (out.invalid) {
    out.status = 'error';
    out.error = 'HEART_PRIVACY_FORMAT';
  } else if (out.pages) out.status = 'available';
  return out;
}
// Aggregates only. No names, codes, clues, answers or evidence are exported.
export function fateStatus(database) {
  const tables = database?.state?.tables;
  const out = {
    status: tables ? 'empty' : 'unavailable',
    pages: 0,
    chapters: 0,
    automatic: 0,
    authorised: 0,
    error: null
  };
  for (const r of Object.values(tables?.[HEART_WORLD] ?? {})) {
    if (r?.values?.panel !== 'folio') continue;
    const p = r.values.payload;
    if (!validShape(p) || p.version !== 1 || !(validShape(p.entries) || Array.isArray(p.books))) {
      out.error = 'FATE_FORMAT';
      continue;
    }
    for (const b of Object.values(p.entries ?? {})) {
      if (!Array.isArray(b?.chapters) || !['内页', '参考', '续填'].includes(b.mode)) {
        out.error = 'FATE_FORMAT';
        continue;
      }
      out.pages++;
      out.chapters += b.chapters.length;
      if (b.on && b.mode === '续填') {
        out.automatic++;
        if (b.chapters.find((c) => ['未至', '碰面'].includes(c?.state))?.approved) out.authorised++;
      }
    }
  }
  if (out.error) out.status = 'error';
  else if (out.pages) out.status = 'available';
  return out;
}
export function heartScope(bundle, selection = {}) {
  const state = bundle.state,
    config = readWorldlineConfig(bundle);
  const worlds = Object.keys(state.tables.T_STATIC_WORLDS ?? {});
  const selected = selection.worldId || state.runtime?.scope?.world_ref;
  if (!selected && !config.worldline_ref && worlds.length > 1)
    fail('HEART_WORLD', '请先在「世界 → 管理 → 身份」确认当前世界。');
  const world = selected || (worlds.length === 1 ? worlds[0] : '');
  const scope = { ...state.runtime?.scope, ...(world ? { world_ref: world } : {}), audience: 'reader' };
  const index = matrixRecordIndex(state);
  const visible = (t, id) => matrixRecordVisible(state, t, id, scope, index);
  const read = (t, id, k) => {
    const r = state.tables[t]?.[id],
      f = state.schema?.[t]?.fields?.find((f) => f.key === k);
    if (
      !r ||
      !f ||
      (r.states?.[k] && !['known', 'derived'].includes(r.states[k])) ||
      !matrixFieldVisible(f, r, scope, t, state, id)
    )
      return;
    return r.values[k];
  };
  const dossier = 'T_CHAR_DOSSIER',
    binding = selection.storyBinding,
    lead = binding?.entityId || config.user_ref;
  const focus = new Set(config.focus_character_refs),
    roles = new Map(config.role_rules.map((r) => [r.entity_ref, r.presence]));
  const worldName =
    (world &&
      visible('T_STATIC_WORLDS', world) &&
      !['D', 'E', 'Access D', 'Access E'].includes(read('T_STATIC_WORLDS', world, 'default_disclosure')) &&
      read('T_STATIC_WORLDS', world, 'name')) ||
    '当前世界';
  const people = [],
    ids = new Map();
  for (const { entity, table, origin_record_id: id } of mediaTargets(bundle)) {
    if (
      table !== dossier ||
      !visible(table, id) ||
      (state.tables.T_SYS_ENTITIES?.[entity] && !visible('T_SYS_ENTITIES', entity))
    )
      continue;
    const role = roles.get(entity);
    if (
      role === 'absent' ||
      (role === 'conditional' &&
        selection.conditionStates?.[config.role_rules.find((r) => r.entity_ref === entity)?.condition_ref] !==
          'matched')
    )
      continue;
    const name = read(table, id, 'name');
    if (typeof name !== 'string' || !name.trim()) continue;
    const dossierValues = state.tables[table][id].values,
      raw = read(table, id, 'age_raw'),
      age =
        raw && visible('M_QUANTITIES', raw) && read('M_QUANTITIES', raw, 'value') != null
          ? characterAge(state, { age_raw: raw })
          : null;
    const self = lead === entity || (!lead && binding?.dossierId === id);
    const key = asId(['actor', entity]);
    if (ids.has(entity)) continue;
    ids.set(entity, key);
    people.push({
      id: key,
      entity,
      name,
      type: self ? '主控' : '关注角色',
      lead: self,
      focus: focus.has(entity),
      w: worldName,
      adult: age !== null && age >= 18,
      // An inaccessible or broken age reference is not a blank dossier.
      ageUnspecified: [null, undefined, ''].includes(dossierValues?.age_raw) &&
        [null, undefined, ''].includes(dossierValues?.age),
      detail: [self ? '故事主控' : focus.has(entity) ? '关注角色' : '世界人物', age !== null ? age + ' 岁' : '']
        .filter(Boolean)
        .join(' · ')
    });
  }
  people.sort((a, b) => Number(b.lead) - Number(a.lead) || Number(b.focus) - Number(a.focus));
  // Only unambiguous directed 0..100 archive axes can supply live fallback values.
  const axes = new Map(),
    rel = 'T_DYN_RELATIONS_PACTS',
    axis = 'T_DYN_RELATION_AXES';
  for (const id of Object.keys(state.tables[axis] ?? {})) {
    if (!visible(axis, id)) continue;
    const r = read(axis, id, 'relation_ref');
    if (!r || !visible(rel, r)) continue;
    const o = ids.get(read(rel, r, 'subject_ref')),
      d = ids.get(read(rel, r, 'target_ref')),
      v = read(axis, id, 'value');
    if (
      !o ||
      !d ||
      o === d ||
      read(axis, id, 'minimum') !== 0 ||
      read(axis, id, 'maximum') !== 100 ||
      !Number.isSafeInteger(v) ||
      v < 0 ||
      v > 100
    )
      continue;
    for (const n of new Set([read(axis, id, 'axis_family'), read(axis, id, 'axis_key')]))
      if (n) {
        const k = o + '.' + d + '.' + n;
        axes.set(k, axes.has(k) ? null : String(v));
      }
  }
  return {
    key: asId(['world', world, config.worldline_ref]),
    people,
    worldName,
    axes,
    interaction: ids.get(config.interaction_target_ref)
  };
}

export async function openHeartStore({ world, global, getScope, assertCurrent, conditions }) {
  const [local, base] = await Promise.all([world.read(), global.read()]);
  assertCurrent();
  if (!local?.state) fail('HEART_DATABASE', '请先接入当前会话。');
  const refs = readWorldlineConfig(local)
    .role_rules.filter((r) => r.presence === 'conditional' && r.condition_ref)
    .map((r) => r.condition_ref);
  const conditionStates = refs.length && conditions ? await conditions(refs) : {};
  assertCurrent();
  const scope = heartScope(local, { ...getScope(), conditionStates }),
    sources = { local, base };
  const bucket = (type, name, id = '') =>
    type === 'global'
      ? [HEART_DEFAULT, asId([HEART_DEFAULT, name]), 'global']
      : [HEART_WORLD, heartId(scope.key, name, id), scope.key];
  const origin = (t) => (t === 'global' ? 'base' : 'local');
  function read(type, name, id = '') {
    const [table, key, scopeKey] = bucket(type, name, id),
      row = record(sources[origin(type)], table, key);
    if (!row) return null;
    ok(row.scope_key === scopeKey && row.panel === name && row.payload?.version === 1);
    if (type === 'global')
      checkHeartDefault({ recordId: key, values: { scope_key: scopeKey, panel: name, payload: row.payload } });
    return clone(row.payload);
  }
  let busy = false,
    pending;
  async function save(type, entries) {
    assertCurrent();
    if (busy) fail('HEART_BUSY', '正在保存，请稍候。');
    const where = origin(type),
      previous = sources[where],
      service = type === 'global' ? global : world;
    const changes = [];
    for (const [name, id, payload] of entries) {
      ok(
        themes.includes(name) &&
          ['global', 'world'].includes(type) &&
          (!id || (type === 'world' && scope.people.some((p) => p.id === id)))
      );
      const [tableId, recordId, scope_key] = bucket(type, name, id);
      if (stable(read(type, name, id)) === stable(payload)) continue;
      const change = {
        tableId,
        recordId,
        ...(payload ? { values: { scope_key, panel: name, payload: clone(payload) } } : { remove: true })
      };
      if (type === 'global') checkHeartDefault(change);
      else if (payload) ok(payload.version === 1);
      changes.push(change);
    }
    if (!changes.length) return;
    busy = true;
    try {
      const token = stable([type, previous.revision, changes]);
      if (pending?.token !== token) pending = { token, operationId: 'heart:' + crypto.randomUUID() };
      const { operationId } = pending;
      const result = await service.commit(
        {
          operationId,
          contextKey: previous.contextKey,
          expectedRevision: previous.revision,
          changes,
          ...(type === 'world' ? { schema: [heartSchema(HEART_WORLD)], source: { kind: 'journey-heart' } } : {})
        },
        { assertCurrent }
      );
      assertCurrent();
      const next = result?.state ? result : await service.read();
      assertCurrent();
      if (
        next.contextKey !== previous.contextKey ||
        !changes.every(
          (c) => stable(record(next, c.tableId, c.recordId)?.payload ?? null) === stable(c.values?.payload ?? null)
        )
      )
        fail('HEART_RECEIPT', '未核对到保存结果，请保留草稿并重读。');
      sources[where] = next;
      pending = null;
    } finally {
      busy = false;
    }
  }
  return { scope, read, save };
}
