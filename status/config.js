// Layouts contain only field definitions. A person, a direction, a third party,
// their readings and their history are always local to their Matrix world.
export const themes = { heart: '各怀心事', gift: '特殊设定' };
export const pages = { heart: ['感情', '心理', '黑化', '生理', '事业', '流转'], gift: ['前世', '攻略', '自建'] };
const baseItems = { heart: ['f003', 'f002', 'f052', 'f009', 'f029', 'z17mood', 'z17energy', 'z17project'], gift: [] };
export const defaults = (t) => ({
  version: 1,
  lead: false,
  focus: false,
  pages: [...pages[t]],
  lens: '全知',
  layout: { items: baseItems[t].map((fid) => ({ fid })), custom: [] },
  templates: []
});
export const enabled = (p, profile, except) =>
  Object.hasOwn(except, p.id) ? except[p.id] : p.lead ? profile.lead : p.focus && profile.focus;
export function layoutOf({ rows, custom, route, pins }) {
  const items = rows.map(({ fid, alias, guide, hide, on, loc, color, lock }) => ({
    fid,
    alias,
    guide,
    hide,
    on,
    loc,
    color,
    lock
  }));
  return JSON.parse(
    JSON.stringify({
      items,
      custom: custom
        .filter((f) => items.some((x) => x.fid === f.id))
        .map(({ id, name, kind, scope, page, ask, levels, private: secret }) => ({
          id,
          name,
          kind,
          scope,
          page,
          ask,
          levels,
          private: secret,
          group: '自建'
        })),
      route,
      pins: pins?.map((id) => rows.find((x) => x.id === id)?.fid).filter(Boolean)
    })
  );
}
export function checkLayout(t, recipe, get, themeOf, darkIds) {
  const check = (b) => {
    if (!b) throw Error('配方与本栏不匹配。请检查字段、类型和顺序。');
  };
  const named = (n) => typeof n === 'string' && /^[^\s｜|]{2,4}$/u.test(n);
  check(Array.isArray(recipe?.items) && Array.isArray(recipe.custom));
  const custom = new Map();
  for (const f of recipe.custom) {
    check(
      /^z[a-z0-9]+$/.test(f.id) &&
        !custom.has(f.id) &&
        named(f.name) &&
        ['P', 'R', 'T'].includes(f.scope) &&
        ['+', '阶', '次', '文'].includes(f.kind) &&
        typeof f.ask === 'string' &&
        f.ask.trim() &&
        Array.isArray(f.levels) &&
        f.levels.every((n) => typeof n === 'string' && n.trim()) &&
        (f.kind !== '阶' || new Set(f.levels).size >= 2)
    );
    check(
      [...pages[t], ...(t === 'heart' ? ['私密'] : [])].includes(f.page) &&
        !['黑化', '流转'].includes(f.page) &&
        f.private === (f.page === '私密') &&
        f.group === '自建'
    );
    const old = get(f.id);
    check(
      !old ||
        ['name', 'kind', 'page', 'scope', 'ask', 'private', 'levels'].every(
          (k) => JSON.stringify(old[k]) === JSON.stringify(f[k])
        )
    );
    custom.set(f.id, f);
  }
  const seen = new Set();
  for (const item of recipe.items) {
    const f = get(item.fid) || custom.get(item.fid);
    check(f && !seen.has(f.id) && themeOf(f) === t && ['P', 'R', 'T'].includes(f.scope));
    check(!item.alias || named(item.alias));
    check(!item.guide || typeof item.guide === 'string');
    check(item.color == null || (Number.isInteger(item.color) && item.color >= 0 && item.color < 6));
    check(!item.loc || (pages[t].includes(item.loc) && !['黑化', '流转'].includes(item.loc)));
    check(['on', 'hide', 'lock'].every((k) => item[k] === undefined || typeof item[k] === 'boolean'));
    seen.add(f.id);
  }
  if (recipe.route)
    check(
      Array.isArray(recipe.route) &&
        recipe.route.length &&
        recipe.route.every((i) => darkIds.includes(i)) &&
        new Set(recipe.route).size === recipe.route.length
    );
  if (recipe.pins) check(Array.isArray(recipe.pins) && recipe.pins.length <= 2 && recipe.pins.every((i) => seen.has(i)));
  return recipe;
}
export function archiveAxis(axes, x, f) {
  if (f.kind !== '+' || f.scope !== 'R' || f.private || f.group === '自建') return null;
  const names = new Set([f.name, f.previous, f.id === 'f003' ? '爱情' : null].filter(Boolean));
  const hits = [...names].map((n) => axes.get(x.o + '.' + x.d + '.' + n)).filter((v) => v !== undefined);
  return hits.length === 1 ? hits[0] : null;
}
