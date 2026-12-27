import { createFolio } from './folio.js';
import { createEditor } from './editor.js';
import { themes } from './config.js';

// All opened themes share one world save and one reload boundary.
export function mountStatus(host, { store, avatar = () => '', prepare, refresh, canSave = () => {} }) {
  const root = host.attachShadow({ mode: 'open' }),
    doc = host.ownerDocument;
  const editors = new Map(),
    slots = new Map();
  let busy = false,
    operation = 'idle',
    problem = null,
    alive = true,
    theme = 'heart';
  root.innerHTML =
    '<style>:host{display:block;min-height:100%;color:#f8edcf;background:linear-gradient(#031f1bdc,#041b1bf7),url("' +
    new URL('../assets/world-panel/harbor.webp', import.meta.url).href +
    '") center/cover;padding:8px clamp(7px,2.5cqw,18px);box-sizing:border-box}nav{display:flex;gap:8px}button{cursor:pointer;color:#b1cfc1;flex:1;border:1px solid #86ad953b;background:#04221c;padding:9px 0;border-radius:10px;font:17px/1.4 var(--tisya-title-font,TisyaReading,serif)}button[aria-pressed=true]{color:#ffe1a0;border-color:#d1af6e99;background:linear-gradient(125deg,#23483b,#0d3228)}p{margin:7px 0 0;color:#bbd7c7;font:14px/1.5 var(--tisya-global-font,TisyaReading,serif)}[hidden]{display:none!important}</style><nav aria-label="状态栏主题"></nav><p role="status"></p>';
  const bar = root.querySelector('nav'),
    hint = root.querySelector('p');
  function dirty() {
    return [...editors.values()].some((e) => e.dirty());
  }
  function changed() {
    hint.textContent =
      (busy ? (operation === 'reload' ? '正在重读…' : '正在保存…') : dirty() ? '有未保存的修改　' : '') +
      (theme === 'heart' ? '心事、黑化与情感流转' : theme === 'folio' ? '回头路与书中人' : '自建及原有特殊字段') +
      ' · ' +
      store.scope.worldName;
  }
  function lock(value) {
    busy = !!value;
    if (busy) {
      operation = value;
      problem = null;
    }
    host.setAttribute('aria-busy', String(busy));
    for (const button of bar.children) button.disabled = busy;
    for (const n of slots.values()) n.inert = busy;
    changed();
  }
  const pending = () => busy || !!editors.get('folio')?.pending();
  async function reload() {
    if (!alive || pending()) return;
    // A successful host reload replaces the entire editor. Do not allow
    // another read, a save or newer edits to race that replacement.
    lock('reload');
    try {
      await refresh();
    } catch {
      if (alive) {
        problem = 'HEART_RELOAD';
        editors.get(theme).showError('重读失败，当前草稿已保留。');
      }
    } finally {
      if (alive) lock(false);
    }
  }
  async function save(common) {
    if (!alive || pending()) return false;
    const current = editors.get(theme);
    try {
      lock('save');
      canSave();
      if (common) {
        const cfg = current.publicPlan();
        await store.save('global', [[theme, '', cfg]]);
        if (alive) current.globalSaved(cfg);
      } else {
        const entries = [...editors.values()].flatMap((e) => e.entries());
        await store.save('world', entries);
        if (!alive) return false;
        for (const e of editors.values()) e.checkpoint();
        current.notify(entries.length ? '已保存当前世界' : '已是最新');
      }
      return true;
    } catch (e) {
      if (alive) {
        problem = ['SAVE_CONFLICT', 'CHAT_CHANGED'].includes(e?.code) ? e.code : 'HEART_SAVE';
        current.showError(
          problem === 'SAVE_CONFLICT'
            ? '存档已更新，草稿仍在。请先记下要保留的内容，重读会替换所有未保存的修改。'
            : problem === 'CHAT_CHANGED'
              ? '聊天已变化，未写入新聊天。'
              : '保存未确认，已保留草稿。请重试或重读。'
        );
      }
      return false;
    } finally {
      if (alive) {
        lock(false);
        for (const e of editors.values()) e.redraw();
      }
    }
  }
  function select(id) {
    if (busy || !alive || editors.get('folio')?.pending()) return;
    theme = id;
    if (!slots.has(id)) {
      const slot = doc.createElement('section');
      slot.dataset.theme = id;
      const editor = (id === 'folio' ? createFolio : createEditor)(slot, {
        prepare,
        canSave,
        store,
        theme,
        avatar,
        refresh: reload,
        save,
        dirty,
        busyNow: () => busy,
        changed
      });
      root.append(slot);
      slots.set(id, slot);
      editors.set(id, editor);
    }
    for (const [k, n] of slots) n.hidden = k !== id;
    for (const b of bar.children) b.setAttribute('aria-pressed', String(b.dataset.theme === id));
    editors.get(id).redraw();
    changed();
  }
  for (const [id, title] of Object.entries({ heart: themes.heart, folio: '命途', gift: '自建与旧表' })) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.dataset.theme = id;
    b.textContent = title;
    b.onclick = () => select(id);
    bar.append(b);
  }
  for (const p of store.scope.people) Object.defineProperty(p, 'pic', { get: () => avatar(p) || '' });
  select('heart');
  return {
    save,
    dirty,
    pending,
    diagnostic: () => ({
      status: !alive ? 'unavailable' : problem ? 'error' : operation === 'idle' ? 'empty' : 'available',
      stage: alive ? operation : 'idle',
      busy: alive && busy,
      error: alive ? problem : null
    }),
    dispose() {
      alive = false;
      for (const e of editors.values()) e.dispose();
      editors.clear();
      slots.clear();
      host.remove();
    }
  };
}
