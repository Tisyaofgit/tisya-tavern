import { openHeartStore } from './heart-store.mjs';

// Load the editor only when the player enters this page. No projection on a chat render.
export function mountHeartHost(container, { load, world, global, getScope, chatKey, conditions, prepare, avatar, assertIdle }) {
  const owner = chatKey();
  let live = true,
    editor = null,
    busy = false,
    session = 0;
  const valid = () => live && owner === chatKey();
  const assertCurrent = () => {
    if (!valid()) throw Object.assign(Error('聊天已切换，请重开状态栏。'), { code: 'CHAT_CHANGED' });
  };
  async function start() {
    const token = ++session;
    const placeholder = container.ownerDocument.createElement('p');
    placeholder.textContent = '正在读取本世界的人物…';
    if (!editor) container.replaceChildren(placeholder);
    try {
      const [module, store] = await Promise.all([load(), openHeartStore({ world, global, getScope, assertCurrent, conditions })]);
      if (!valid() || token !== session) return;
      const host = container.ownerDocument.createElement('div');
      host.className = 'tisya-status-workspace';
      const next = module.mountStatus(host, {
        store,
        avatar, prepare,
        refresh: start,
        canSave: () => {
          assertCurrent();
          assertIdle();
        }
      });
      editor?.dispose();
      editor = next;
      container.replaceChildren(host);
    } catch (e) {
      if (!valid() || token !== session) return;
      if (editor) throw e;
      const retry = container.ownerDocument.createElement('button');
      retry.type = 'button';
      retry.textContent = '重读状态栏';
      retry.onclick = () => void start();
      placeholder.textContent =
        e.code === 'HEART_WORLD' || e.code === 'HEART_DATABASE' ? e.message : '状态栏未能打开，原记录已保留。';
      container.append(retry);
    }
  }
  const ready = start();
  return {
    ready,
    diagnostic: () => valid() ? editor?.diagnostic?.() : undefined,
    requestLeave: () => ({ allowed: !busy && !editor?.dirty() && !editor?.pending() }),
    async confirmLeave() {
      if (busy || !valid() || editor?.pending()) return false;
      if (!editor?.dirty()) return true;
      busy = true;
      try {
        if (container.ownerDocument.defaultView.confirm('状态栏还有未保存的修改。确定后保存到当前世界并离开。'))
          return await editor.save();
        if (container.ownerDocument.defaultView.confirm('放弃这次修改并离开？取消可继续编辑。')) {
          editor.dispose();
          editor = null;
          return true;
        }
        return false;
      } finally {
        busy = false;
      }
    },
    dispose() {
      live = false;
      session++;
      editor?.dispose();
      editor = null;
      container.replaceChildren();
    }
  };
}
