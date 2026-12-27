import { decks } from './volumes.js';
import { chapterFields, awareness, beats, chances, chapterLines, chapterRule } from './chapters.js';
import { draftMessages } from './fate-guide.js';

export const blankFolio = () => ({ version: 1, lead: false, focus: false, books: [] });
export function newPage(i, target = '') {
  const d = decks[i];
  return {
    target,
    mode: '内页',
    on: true,
    hide: false,
    setup: d.setup.map(() => ''),
    values: d.fields.map(() => ''),
    options: d.fields.map((_, k) => k < d.fields.length - 2),
    locks: d.fields.map(() => false),
    guide: d.fields.map(() => ''),
    brief: '',
    style: '',
    cue: '',
    approved: false,
    chapters: [],
    evidence: {}
  };
}
export function validatePage(d, b) {
  const array = (xs, n, t) => Array.isArray(xs) && xs.length === n && xs.every((x) => typeof x === t);
  if (
    !b ||
    !['内页', '参考', '续填'].includes(b.mode) ||
    !array(b.setup, d.setup.length, 'string') ||
    !array(b.values, d.fields.length, 'string') ||
    !array(b.options, d.fields.length, 'boolean') ||
    !array(b.guide, d.fields.length, 'string') ||
    !array(b.locks, d.fields.length, 'boolean') ||
    !array([b.style, b.brief, b.cue, b.target], 4, 'string') ||
    !array([b.approved, b.on, b.hide], 3, 'boolean') ||
    !Array.isArray(b.chapters) ||
    !b.evidence
  )
    return false;
  return b.chapters.every(
    (c) =>
      c &&
      array(c.fields, chapterFields.length, 'string') &&
      awareness.includes(c.fields[2]) &&
      [...beats, '未至'].includes(c.state) &&
      [...chances, '未开'].includes(c.chance) &&
      Array.isArray(c.log) &&
      c.log.every(
        (r) => typeof r?.label === 'string' && typeof r?.quote === 'string' && Array.isArray(r.origin?.refs)
      ) &&
      typeof c.approved === 'boolean'
  );
}
export const currentChapter = (b) => b.chapters.findIndex((c) => ['未至', '碰面'].includes(c.state));
export const unknown = (c) => ['跳过', '未知'].includes(c.fields[2]);
export const entryKey = (i, target) => i + ':' + target;
export function folioPages(person, record, defaults, people) {
  const enabled = person.lead ? defaults.lead : person.focus && defaults.focus;
  const all = { ...record?.entries };
  if (enabled)
    for (const i of defaults.books)
      if (!Object.keys(all).some((k) => k.startsWith(i + ':'))) {
        all[entryKey(i, '')] = newPage(i);
      }
  return Object.entries(all).flatMap(([key, b]) => {
    const i = Number(key.split(':')[0]),
      d = decks[i];
    if (
      !d ||
      !validatePage(d, b) ||
      key !== entryKey(i, b.target) ||
      !b.on ||
      b.hide ||
      (b.target && !people.some((p) => p.id === b.target)) ||
      (!b.setup.some(Boolean) && !b.values.some((v, j) => b.options[j] && v) && !b.chapters.length && !b.cue)
    )
      return [];
    return [{ key, b, d, i }];
  });
}
export function pageDraft(d, b, owner, target, lead, stage) {
  const basis = { ...b, deck: d, owner, target, lead, stage };
  const m = draftMessages(basis);
  const allowed = new Set();
  if (stage === 'design')
    b.setup.forEach((v, j) => {
      if (!v) allowed.add('S' + (j + 1));
    });
  b.values.forEach((v, j) => {
    if (b.options[j] && !b.locks[j] && (!v || stage !== 'design') && m[1].content.includes('\nV' + (j + 1) + ' '))
      allowed.add('V' + (j + 1));
  });
  allowed.add('A');
  if (b.chapters.length) {
    m[0].content += '\n' + chapterRule;
    const lines = chapterLines(b.chapters, stage === 'design');
    for (const line of lines) {
      const k = /^([SV]\d+) /.exec(line);
      if (k) allowed.add(k[1]);
    }
    const pos = m[1].content.lastIndexOf('\nA　');
    m[1].content = m[1].content.slice(0, pos) + '\n' + lines.join('\n') + m[1].content.slice(pos);
  }

  return { messages: m, allowed };
}
export function draftSlot(d, k) {
  if (k === 'A') return { key: 'cue', label: '下一步' };
  const n = Number(k.slice(1)),
    s = k[0] === 'S';
  if (n >= 100) {
    const c = Math.floor((n - 100) / chapterFields.length),
      j = (n - 100) % chapterFields.length;
    return { key: 'fields', c, j, label: '第' + (c + 1) + '章 · ' + chapterFields[j][0] };
  }
  return { key: s ? 'setup' : 'values', j: n - 1, label: (s ? d.setup : d.fields)[n - 1][0] };
}
export function proposal(raw, allowed, d) {
  const data = JSON.parse(raw);
  if (!data || Array.isArray(data) || typeof data !== 'object') throw Error('FATE_DRAFT');
  return Object.entries(data).map(([k, v]) => {
    if (!allowed.has(k) || typeof v !== 'string' || !v.trim() || /[\r\n]/.test(v)) throw Error('FATE_DRAFT');
    const slot = draftSlot(d, k);
    if (slot.c != null && slot.j === 2 && !awareness.includes(v)) throw Error('FATE_KNOWLEDGE');
    return { ...slot, value: v.trim() };
  });
}
export function applyDraft(b, rows) {
  const copy = structuredClone(b);
  for (const { key, c, j, value } of rows) {
    if (c != null) {
      copy.chapters[c].fields[j] = value;
      copy.chapters[c].approved = false;
    } else if (j != null) {
      copy[key][j] = value;
      if (key === 'values') delete copy.evidence[j];
    } else copy.cue = value;
  }
  for (const c of copy.chapters) if (unknown(c)) c.fields[3] = '';
  copy.approved = false;
  return copy;
}
export function validEdit(d, b) {
  if (d.id !== 'fate19' || !b.values[1]) return true;
  const old = Array.from(b.values[0]);
  return old.some((_, j) => old.filter((_, k) => k !== j).join('') === b.values[1]);
}
