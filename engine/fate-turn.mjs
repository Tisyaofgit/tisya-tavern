import { clone, digest, fail } from './common.mjs';
import { HEART_WORLD, heartId, heartScope } from './heart-store.mjs';
import { F } from '../status/catalog.js';
import { localFields } from '../status/field-bank.js';
import { archiveAxis, enabled } from '../status/config.js';
import { decks } from '../status/volumes.js';
import { currentChapter, validatePage, entryKey, validEdit } from '../status/folio-state.js';
import { beats, chances, witness } from '../status/chapters.js';
import { formatRow, narration, weave } from '../status/fate-guide.js';

const fields = new Map([...F, ...localFields].map((x) => [x.id, x]));
const clean = (v) =>
  typeof v === 'string'
    ? v
        .replace(/\s+/g, ' ')
        .replaceAll('<', '＜')
        .replaceAll('>', '＞')
        .replaceAll('{{', '｛｛')
        .replaceAll('}}', '｝｝')
        .trim()
    : '';
const valid = (v, code = 'FATE_FORM') => {
  if (!v) fail(code, '命途续填与本轮授权或正文不符，请检查篇目、行号、读数和逐段原文。');
};
export const fateHeading = /^【奇([0-9a-f]{12})】$/u;
const never = new Set(['f029', 'z18wish', 'z18excuse']);
export function fateGroups(state, selection = {}) {
  const table = state?.tables?.[HEART_WORLD];
  if (!table || !Object.values(table).some((r) => r.values?.payload?.cast === true)) return [];
  let scope;
  try {
    scope = heartScope({ state }, selection);
  } catch (e) {
    if (e.code === 'HEART_WORLD') return [];
    throw e;
  }
  const people = new Map(scope.people.map((p) => [p.id, p]));
  const name = (p) =>
    clean(p.name) + (scope.people.some((x) => x.id !== p.id && x.name === p.name) ? '·' + p.id.slice(-4) : '');
  const result = [],
    branch = state.runtime?.scope?.branch_ref ?? 'main',
    step = state.runtime?.turn_order?.length ?? 0;
  const read = (t, id = '') => {
    const rec = table[heartId(scope.key, t, id)]?.values;
    if (rec?.scope_key === scope.key && rec.panel === t && rec.payload?.version === 1) return rec.payload;
  };
  const permitted = read('heart');
  const push = (rid, key, actors, lines, fill, extra = {}) => {
    if (!lines.length && !fill.length) return;
    const group = { rid, key, name: actors.map(name).join(' → '), lines, fill, ...extra };
    group.code = digest([
      branch,
      step,
      rid,
      key,
      actors.map((p) => p.id),
      lines,
      fill.map(({ n, name, hint, id }) => [n, name, hint, id || ''])
    ]).slice(0, 12);
    result.push(group);
  };
  for (const owner of scope.people) {
    const h = read('heart', owner.id);
    if (
      h?.cast &&
      Array.isArray(h.items) &&
      (!permitted || enabled(owner, permitted.profile || h.range || {}, permitted.except ?? {}))
    ) {
      const custom = new Map((h.custom || []).map((f) => [f.id, f])),
        byPair = new Map();
      for (const [index, x] of h.items.entries()) {
        const f = fields.get(x.fid) || custom.get(x.fid);
        if (
          !x.on ||
          !f ||
          never.has(x.fid) ||
          f.private ||
          f.page === '私密' ||
          !['参考', '续填'].includes(x.use) ||
          x.o !== owner.id ||
          x.id !== [x.fid, x.o, x.d, x.c].join('.')
        )
          continue;
        const actors = [owner];
        if (f.scope !== 'P') actors.push(people.get(x.d));
        if (f.scope === 'T') actors.push(people.get(x.c));
        if (actors.includes(undefined) || new Set(actors).size !== actors.length) continue;
        const k = actors.map((y) => y.id).join('.');
        if (!byPair.has(k)) byPair.set(k, { actors, lines: [], fill: [] });
        const { lines, fill } = byPair.get(k);
        const value = x.value !== '' ? x.value : !x.hist.length && !x.lock ? archiveAxis(scope.axes, x, f) : null;
        const label = clean(x.alias || f.name);
        if (value != null && value !== '') lines.push(label + '　' + clean(String(value)));
        if (!x.lock && x.use === '续填' && !owner.lead && !h.isLead)
          fill.push({ n: index + 1, name: label, hint: clean(formatRow(f, x.guide)), f, index, id: x.id });
      }
      for (const [k, g] of byPair)
        push(heartId(scope.key, 'heart', owner.id), k, g.actors, g.lines, g.fill, { kind: 'heart' });
    }
    const record = read('folio', owner.id);
    if (!record?.cast || !record.entries) continue;
    for (const [key, b] of Object.entries(record.entries)) {
      const d = decks[Number(key.split(':')[0])];
      if (
        !d ||
        !validatePage(d, b) ||
        !validEdit(d, b) ||
        key !== entryKey(decks.indexOf(d), b.target) ||
        !b.on ||
        b.mode === '内页'
      )
        continue;
      const target = people.get(b.target);
      if (b.target && (!target || target === owner)) continue;
      const actors = target ? [owner, target] : [owner];
      const lines = [d.public],
        fill = [];
      const lead = scope.people.find((p) => p.lead) || people.get(record.leadId);
      const labels = { 本人: name(owner), 对象: target ? name(target) : '', 主控: lead ? name(lead) : '' };
      if (b.approved && b.cue && !owner.lead && !record.isLead) {
        const cue = weave(b.cue, labels);
        if (cue) lines.push('本人可试　' + clean(cue));
      }
      if (b.mode === '续填')
        for (const n of d.live) {
          const j = n - 1;
          if (b.options[j] && !b.locks[j]) {
            const hint = weave(b.guide[j] || d.fields[j][1], labels);
            if (hint) fill.push({ n, name: d.fields[j][0], hint: clean(hint) });
          }
        }
      const rid = heartId(scope.key, 'folio', owner.id);
      push(rid, key, actors, lines, fill, { kind: 'folio' });
      const index = currentChapter(b),
        c = b.chapters[index];
      const clue = c?.approved && weave(c.fields[10], labels);
      if (b.mode === '续填' && clue) {
        const rows = witness.flatMap(([name, hint], i) =>
          i === 1 && ['取得', '旁落', '关闭'].includes(c.chance) ? [] : [{ n: i + 1, name, hint }]
        );
        push(rid, key, actors, ['当场可核　' + clean(clue)], rows, { kind: 'chapter', index, opened: c.chance === '开启' });
        result.at(-1).code = digest([result.at(-1).code, index, c.state, c.chance]).slice(0, 12);
      }
    }
  }
  return result;
}
export function fateMessages(state, tag, selection) {
  return narration(fateGroups(state, selection), tag);
}
// Only the on-demand inspection builds this preview. Never export IDs, labels,
// evidence, values, or the generated instructions themselves.
export function fatePromptStatus(database, storyBinding) {
  const state = database?.state;
  const empty = {
    status: state?.tables ? 'empty' : 'unavailable',
    groups: 0, scores: 0, chapters: 0, linked: 0, opportunities: 0, opened: 0, error: null
  };
  if (!state?.tables?.[HEART_WORLD]) return empty;
  try {
    const groups = fateGroups(state, { storyBinding });
    const active = groups.filter((g) => g.fill.length);
    if (!active.length) return empty;
    const out = { ...empty, status: 'available', groups: active.length };
    const rows = narration(groups).at(-1).content.split('\n');
    const heads = new Map();
    for (const [i, row] of rows.entries()) {
      const code = fateHeading.exec(row)?.[1];
      if (code) heads.set(code, heads.has(code) ? -1 : i);
    }
    for (const g of active) {
      const i = heads.get(g.code);
      if (!(i >= 0)) out.error = 'FATE_PROMPT_BINDING';
      if (g.kind === 'heart') out.scores += g.fill.filter((x) => x.f.kind === '+' && !x.f.unit).length;
      if (g.kind !== 'chapter') continue;
      out.chapters++;
      if (i >= 0 && rows[i + 1] === '1 ' + witness[0][0] + '　' + g.lines[0]) out.linked++;
      if (g.fill.some((x) => x.n === 2)) out.opportunities++;
      if (g.opened) out.opened++;
    }
    if (heads.size !== active.length || out.linked !== out.chapters) out.error = 'FATE_PROMPT_BINDING';
    if (out.error) out.status = 'error';
    return out;
  } catch {
    return { ...empty, status: 'error', error: 'FATE_PROMPT_READ' };
  }
}
export const fateRow = /^([1-9]\d*)：(.+?)\s*\|\s*(P[1-9]\d*(?:、P[1-9]\d*)*)$/u;
export function separateFate(parsed) {
  const other = [],
    groups = [];
  let group;
  for (const [i, raw] of parsed.original_delta_ops.entries()) {
    const match = fateHeading.exec(raw);
    if (match) {
      group = { code: match[1], rows: [] };
      groups.push(group);
      continue;
    }
    if (/^(?:\*\*|__)?(?:【|\[|［)/.test(raw)) group = null;
    if (group) group.rows.push(raw);
    else other.push(parsed.delta_ops[i]);
  }
  return { groups, other };
}
function valueOK(f, v, old) {
  if (f.kind === '文') return true;
  if (f.kind === '阶') return f.levels.includes(v);
  if (!/^(0|[1-9]\d*)$/.test(v) || !Number.isSafeInteger(+v)) return false;
  if (f.kind === '+') return +v <= 100;
  return f.kind === '次' && (f.unit || +v === Number(old || 0) + 1);
}
function changeChapter(c, n, v, origin, quotes) {
  const cut = v.indexOf('／'),
    quote = n === 3 ? v : v.slice(cut + 1).trim(),
    label = n === 3 ? '人物凭据' : v.slice(0, cut);
  valid(quote && quotes.some((q) => q.includes(quote)), 'FATE_QUOTE');
  if (n === 1) {
    valid(beats.includes(label) && cut > 0, 'FATE_BEAT');
    c.state = label;
  }
  if (n === 2) {
    valid(chances.includes(label) && cut > 0 && !(label === '开启' && c.chance === '开启'), 'FATE_WINDOW');
    c.chance = label;
  }
  valid(!c.log.some((r) => r.label === label && r.quote === quote && r.origin?.source === origin.source));
  c.log.push({ label, quote, origin });
}
export function applyFate(e, plan, groups, parsed, source) {
  const pending = new Map(),
    seen = new Set();
  for (const part of groups) {
    const g = plan.find((x) => x.code === part.code);
    valid(g && g.fill.length && !seen.has(g.code) && part.rows.length, 'FATE_OWNER');
    seen.add(g.code);
    if (!pending.has(g.rid)) pending.set(g.rid, clone(e.record(HEART_WORLD, g.rid).values.payload));
    const rec = pending.get(g.rid),
      used = new Set();
    for (const row of part.rows) {
      const m = fateRow.exec(row);
      valid(m && m[2].trim() && !m[2].includes('|') && !/[<>]/.test(m[2]));
      const n = Number(m[1]),
        f = g.fill.find((x) => x.n === n),
        v = m[2].trim(),
        refs = m[3].split('、');
      valid(f && !used.has(n), 'FATE_ROW');
      used.add(n);
      const quotes = refs.map((ref) => parsed.fragments[Number(ref.slice(1)) - 1]?.chunk_text);
      valid(quotes.every(Boolean) && new Set(refs).size === refs.length, 'FATE_REFERENCE');
      const origin = { source, refs };
      if (g.kind === 'heart') {
        const x = rec.items[f.index];
        valid(x.id === f.id && valueOK(f.f, v, x.value), 'FATE_SCALE');
        if (x.value !== v) {
          x.hist.push({ value: x.value, why: x.why });
          x.value = v;
          x.why = '据正文 ' + refs.join('、');
          x.evidence = origin;
        }
      } else {
        const page = rec.entries[g.key];
        if (g.kind === 'chapter') changeChapter(page.chapters[g.index], n, v, origin, quotes);
        else {
          if (decks[Number(g.key.split(':')[0])].id === 'fate01' && n === 8)
            valid(
              quotes.some((q) => q.includes(v)),
              'FATE_QUOTE'
            );
          page.values[n - 1] = v;
          page.evidence[n - 1] = origin;
        }
      }
    }
  }
  for (const [id, payload] of pending) e.set([HEART_WORLD, id, 'payload', []], payload);
  return seen.size;
}
