import { decks, volumes } from './volumes.js';
import { chapterFields, awareness, beats, chances, blankChapter } from './chapters.js';
import {
  blankFolio,
  newPage,
  entryKey,
  validatePage,
  validEdit,
  currentChapter,
  pageDraft,
  proposal,
  applyDraft,
  unknown
} from './folio-state.js';
import { faceplate, faceplate2 } from './folio-art.js';

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const button = (cmd, label, extra = '') =>
  '<button type="button" data-do="' + cmd + '" ' + extra + '>' + esc(label) + '</button>';
const check = (id, t, v) =>
  '<label class="tick"><input type="checkbox" data-k="' + id + '" ' + (v ? 'checked' : '') + '>' + esc(t) + '</label>';
const input = (id, t, v, h = '') =>
  '<label>' +
  esc(t) +
  '<textarea rows="2" data-k="' +
  id +
  '" placeholder="' +
  esc(h) +
  '">' +
  esc(v) +
  '</textarea></label>';
const select = (id, t, v, pairs) =>
  '<label>' +
  esc(t) +
  '<select data-k="' +
  id +
  '">' +
  pairs
    .map((pair) => {
      const [key, label] = Array.isArray(pair) ? pair : [pair, pair];
      return '<option value="' + esc(key) + '" ' + (v === key ? 'selected' : '') + '>' + esc(label) + '</option>';
    })
    .join('') +
  '</select></label>';
const block = (t, h, open = false) =>
  '<details ' + (open ? 'open' : '') + '><summary>' + esc(t) + '</summary>' + h + '</details>';
const pair = (p, people) => [
  p.id,
  p.name + (people.some((x) => x.name === p.name && x !== p) ? ' · ' + p.id.slice(-4) : '') + (p.lead ? '　主控' : '')
];
const baseStyles = `
:host{display:block;line-height:1.65;font:16px/1.65 var(--tisya-global-font,serif);color:#f6efdc}
*{box-sizing:border-box;min-width:0;overflow-wrap:anywhere}
button,textarea,select{border:1px solid #809f9377;color:inherit;font:inherit;background:#051f1c;border-radius:7px;padding:8px;min-height:40px}
button{cursor:pointer}textarea,select{display:block;width:100%;margin:4px 0 10px;resize:vertical;line-height:1.5}
button:disabled{opacity:.46}button[data-main]{background:#f6d88e;color:#152924}
button[aria-pressed=true]{border-color:#ebcc83;color:#ffde97;background:#20453d}
input[type=checkbox]{accent-color:#ffd879;width:18px;height:18px;vertical-align:middle;margin:0 6px 0 0}
.tick{display:inline-flex;align-items:center;min-height:38px;margin-right:10px}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:9px 0}
.row>*{flex:1 1 auto}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,215px),1fr));gap:9px}
footer{position:sticky;bottom:0;background:#06221ef7;padding:5px 0;z-index:1}
strong,summary,h3{color:#efcf8c}h3{margin:14px 0 8px;font-weight:500}
summary{cursor:pointer;line-height:1.64;padding:11px 0}
details{border-top:1px solid #d3bc7144;padding:2px 0}
details details{border:1px solid #83987866;padding:0 10px;border-radius:8px;margin-bottom:9px}
p,small{display:block;color:#b0cbbd;font-size:14px;line-height:1.6;margin:6px 0}
section{border-left:2px solid #dec77d66;margin:14px 0;padding-left:12px}
.card{background:#102e28;padding:10px 12px;border-radius:8px;margin:10px 0}
pre{white-space:pre-wrap;font:14px/1.65 inherit;max-height:45vh;overflow:auto}
svg{display:block;width:100%;max-width:340px;margin:0 auto 8px}
.tabs button{flex-basis:44%;width:100%}
.covers{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.covers button{padding:5px;border:1px solid transparent;--ground:#051f1c;--paper:#e8eff3;color:#193565;background:var(--paper)}
.covers button+button{--paper:#f5eee1;color:#80342e}
.covers button[aria-pressed=false]{opacity:.7}
.covers svg{margin:0}.status{color:#ffdb8d}textarea::placeholder{color:#95aca0}
`;
export function createFolio(slot, { store, prepare, canSave, save, refresh, changed, dirty, busyNow = () => false }) {
  const root = slot.attachShadow({ mode: 'open' }),
    people = store.scope.people;
  let defaults = store.read('global', 'folio') || blankFolio(),
    profile = store.read('world', 'folio') || structuredClone(defaults);
  const cache = new Map(),
    baseline = new Map();
  let initial = JSON.stringify(profile),
    owner = (people.find((p) => p.focus && !p.lead) || people[0])?.id || '',
    target = '',
    i = 0;
  let request = null,
    choices = [],
    controller = null,
    disposed = false,
    note = '';
  const subject = () => people.find((p) => p.id === owner);
  const draft = () => {
    if (!cache.has(owner)) {
      const row = store.read('world', 'folio', owner) || { version: 1, entries: {} };
      cache.set(owner, row);
      baseline.set(owner, JSON.stringify(row));
    }
    return cache.get(owner);
  };
  function switchTo(index, reset = true) {
    i = index;
    request = null;
    choices = [];
    if (!owner) return;
    const keys = Object.keys(draft().entries).filter((k) => k.startsWith(i + ':'));
    if (reset) {
      const prior = keys.map((k) => draft().entries[k].target).find((id) => !id || people.some((p) => p.id === id));
      target =
        prior ??
        (i < 4 || i === 6
          ? (people.find((p) => p.lead && p.id !== owner) || people.find((p) => p.id !== owner))?.id || ''
          : '');
    }
  }
  const key = () => entryKey(i, target);
  const page = () => owner && draft().entries[key()];
  const mounted = () =>
    subject() && (subject().lead ? profile.lead : subject().focus && profile.focus) && profile.books.includes(i);
  const persist = () => {
    if (!page()) draft().entries[key()] = newPage(i, target);

    return page();
  };
  const pending = () => !!controller;
  const diff = () =>
    initial !== JSON.stringify(profile) || [...cache].some(([id, r]) => JSON.stringify(r) !== baseline.get(id));
  function entries() {
    const rows = [];
    if (initial !== JSON.stringify(profile)) rows.push(['folio', '', profile]);
    for (const [id, r] of cache) {
      if (JSON.stringify(r) === baseline.get(id)) continue;
      const p = people.find((x) => x.id === id);
      for (const [k, b] of Object.entries(r.entries)) {
        const d = decks[Number(k.split(':')[0])];
        if (!d || k !== entryKey(decks.indexOf(d), b.target) || !validatePage(d, b) || !validEdit(d, b))
          throw Error('FATE_FORMAT');
      }
      rows.push([
        'folio',
        id,
        {
          ...r,
          cast: Object.values(r.entries).some((b) => b.on && b.mode !== '内页'),
          isLead: p.lead,
          leadId: people.find((p) => p.lead)?.id || ''
        }
      ]);
    }
    return rows;
  }
  function renderChapters(b) {
    const ci = currentChapter(b);
    return (
      '<h3>另一条章节线</h3><p>章节按顺序推进。先添加所需章数，手填或点「总纲拟设定」。只在自动续填时，送出当前未完章核准的外显锚。碰面可反复，应验、走岔、错过会结章。机缘单独记录。</p>' +
      b.chapters
        .map((c, j) => {
          const field = (k) => 'c.' + j + '.' + k;
          return block(
            '第 ' + (j + 1) + ' 章　' + (c.fields[0] || '未题') + '　·　' + c.state + ' ／ ' + c.chance,
            (c.chance === '开启' && ['应验', '走岔', '错过'].includes(c.state)
              ? '<small>本章已结，机缘仍在开启。若需继续追踪，把本人进度改回碰面。</small>'
              : '') +
              '<div class="grid">' +
              chapterFields
                .map(([n, h], k) =>
                  k === 2
                    ? select(field(k), n, c.fields[k], awareness)
                    : k === 3 && unknown(c)
                      ? '<p>这一章未读。本人只能从当场认识这些人。</p>'
                      : input(field(k), n, c.fields[k], h)
                )
                .join('') +
              '</div>' +
              check('approve.' + j, '准许当章送出外显锚', c.approved) +
              '<div class="grid">' +
              select('beat.' + j, '本人进度', c.state, ['未至', ...beats]) +
              select('chance.' + j, '机缘', c.chance, ['未开', ...chances]) +
              '</div>' +
              c.log
                .map((e) => '<p>' + esc(e.label) + '　' + esc(e.quote) + '　' + esc(e.origin.refs.join('、')) + '</p>')
                .join('') +
              '<div class="row">' +
              button('up:' + j, '提前', !j ? 'disabled' : '') +
              button('down:' + j, '推后', j + 1 === b.chapters.length ? 'disabled' : '') +
              button('remove:' + j, '移除此章') +
              '</div>',
            ci === j
          );
        })
        .join('') +
      button('add', '＋ 添加一章')
    );
  }
  function editor(d, b) {
    if (!b)
      return (
        '<p>该篇尚未挂载。选择关联人后再挂，同一个人可以有多份独立记录。</p>' +
        button('attach', '挂载《' + d.title + '》', 'data-main')
      );
    const active = d.live.filter((n) => b.options[n - 1] && !b.locks[n - 1]).map((n) => d.fields[n - 1][0]);
    const c = b.chapters[currentChapter(b)];
    const projection = [
      b.mode === '内页' ? '只在本世界记录' : d.public,
      b.mode !== '内页' && b.approved && !subject().lead ? b.cue : '',
      b.mode === '续填' && c?.approved ? '当场可核　' + c.fields[10] : '',
      b.mode === '续填' && c?.approved
        ? '可记　当场进度、' + (['未开', '开启'].includes(c.chance) ? '机缘进度、' : '') + '人物凭据'
        : '',
      b.mode === '续填' && c && !c.approved ? '当前章未核准，暂停章节线' : '',
      b.mode === '续填' && active.length ? '可续填　' + active.join('、') : ''
    ]
      .filter(Boolean)
      .map(esc)
      .join('<br>');
    return (
      '<div class="row">' +
      check('on', '启用本篇', b.on) +
      check('hide', '旅程遮住', b.hide) +
      '</div>' +
      select('mode', '正文用途', b.mode, [
        ['内页', '只记内页'],
        ['参考', '正文参考'],
        ['续填', '自动续填']
      ]) +
      '<p>' +
      esc(d.first) +
      '</p>' +
      block(
        '来历设定　·　只有本人这份表',
        d.setup.map(([n, h], j) => input('setup.' + j, n, b.setup[j], h)).join(''),
        !b.setup.some(Boolean)
      ) +
      block(
        '剧情走向与画风',
        input('brief', '当前难题或本轮变化', b.brief, '眼前谁在等一个答案？') +
          input('style', '画风与称谓', b.style, '按本世界的规矩、语气和物件写。') +
          '<p>首拟只补空处，调控沿当前篇和已记见闻续拟。每次先看消息，发送一次使用一笔创世连接。可以全程手填。</p>' +
          '<div class="row">' +
          button('design', '总纲拟设定') +
          button('tune', '动态调控') +
          '</div>',
        true
      ) +
      '<div id="request"></div>' +
      block(
        '当下与选装　·　逐格调整',
        d.fields
          .map(
            ([n, h], j) =>
              '<section>' +
              check('options.' + j, n + (j >= d.fields.length - 2 ? ' · 选装' : ''), b.options[j]) +
              check('locks.' + j, '锁定', b.locks[j]) +
              '<small>' +
              (d.live.includes(j + 1) ? '可随正文续填' : '仅在本人页') +
              '　' +
              esc(b.evidence[j]?.refs?.join('、') || '') +
              '</small>' +
              input('values.' + j, '当前记录', b.values[j], h) +
              input('guide.' + j, '填写引导', b.guide[j], h) +
              '</section>'
          )
          .join('')
      ) +
      (subject().lead
        ? '<p>主控的下一步由玩家决定。</p>'
        : input('cue', '这次愿意让旁人看见什么', b.cue, '只写动作。可用 {{本人}}、{{对象}} 或 {{主控}}。') +
          check('approved', '核准这一步进入正文', b.approved)) +
      renderChapters(b) +
      '<div class="card"><strong>本篇送出范围</strong><p class="projection">' +
      (b.on ? projection : '停用中') +
      '</p></div>'
    );
  }
  function showPlan() {
    const area = root.querySelector('#request');
    if (!area) return;
    area.innerHTML = request
      ? '<section><strong>' +
        esc(request.plan?.target || '请检查创世连接') +
        '</strong><pre>' +
        esc(request.messages.map((m) => m.content).join('\n\n')) +
        '</pre>' +
        '<div class="row">' +
        button('send', '确认发送一次', request.plan?.ready && !pending() ? 'data-main' : 'disabled') +
        button('cancel', '取消') +
        '</div></section>'
      : choices.length
        ? '<section><strong>逐格采纳</strong>' +
          choices.map((x, j) => '<p>' + check('adopt.' + j, x.label, x.adopt) + esc(x.value) + '</p>').join('') +
          button('apply', '采纳勾选') +
          button('cancel', '丢弃') +
          '</section>'
        : '';
  }
  function render() {
    if (disposed) return;
    const d = decks[i],
      vol = d.volume;

    const b = page() || (owner && mounted() ? newPage(i, target) : null);
    root.innerHTML =
      '<style>' +
      baseStyles +
      '</style><div class="status" role="status">' +
      esc(note) +
      '</div>' +
      block(
        '通用方案　·　空表随世界',
        check('lead', '主控', profile.lead) +
          check('focus', '关注角色', profile.focus) +
          '<div class="grid">' +
          decks.map((d, j) => check('default.' + j, d.title, profile.books.includes(j))).join('') +
          '</div><p>只带空篇目。个人内容、关联人及发给模型的权限永远留在当前世界。逐人停用优先。</p><div class="row">' +
          button('common', '存为通用') +
          button('restore', '套用通用') +
          '</div>'
      ) +
      (owner
        ? select(
            'owner',
            '绑定人物',
            owner,
            people.map((p) => pair(p, people))
          ) +
          '<div class="covers">' +
          [faceplate(), faceplate2()]
            .map(
              (art, j) =>
                '<button data-do="vol:' +
                j +
                '" aria-label="' +
                volumes[j] +
                '" aria-pressed="' +
                (vol === j) +
                '">' +
                art +
                '</button>'
            )
            .join('') +
          '</div>' +
          '<div class="row tabs">' +
          decks
            .map((q, j) => (vol === q.volume ? button('choose:' + j, q.title, 'aria-pressed="' + (i === j) + '"') : ''))
            .join('') +
          '</div>' +
          select(
            'target',
            '关联对象　·　换人另存',
            target,
            [['', '仅本人'], ...people.filter((p) => p.id !== owner).map((p) => pair(p, people))].map(([k, t]) => [
              k,
              t + (draft().entries[entryKey(i, k)] ? '　✓' : '')
            ])
          ) +
          '<div class="card"><strong>' +
          esc(d.title) +
          '</strong>' +
          editor(d, b) +
          '</div>'
        : '<p>请先在当前世界建立可读的人物档案。</p>') +
      '<footer><div class="row">' +
      button('refresh', '重读') +
      button('save', '保存当前世界', 'data-main') +
      '</div><small role="status">' +
      esc(note) +
      '</small></footer>';
    showPlan();
  }
  function notify(t) {
    note = t;
    for (const el of root.querySelectorAll('[role=status]')) el.textContent = t;
  }
  function invalidate() {
    request = null;
    choices = [];
    showPlan();
  }
  function mutate(el) {
    const id = el.dataset.k;
    if (!id || disposed || busyNow() || pending()) return;
    const [k, j, n] = id.split('.'),
      v = el.type === 'checkbox' ? el.checked : el.value,
      b =
        page() ||
        (!['owner', 'target', 'lead', 'focus', 'default', 'adopt'].includes(k) && mounted() ? persist() : null);
    if (k === 'adopt') {
      choices[j].adopt = v;
      return;
    }
    invalidate();
    if (k === 'owner') {
      owner = v;
      switchTo(i);
    } else if (k === 'target') {
      target = v;
      switchTo(i, false);
    } else if (k === 'default') profile.books = v ? [...profile.books, +j] : profile.books.filter((x) => x !== +j);
    else if (k === 'lead' || k === 'focus') profile[k] = v;
    else if (b) {
      const c = b.chapters[j];
      if (k === 'c') {
        c.fields[n] = v;
        c.approved = false;
        if (+n === 2 && unknown(c)) c.fields[3] = '';
        const y = root.querySelector('[data-k="approve.' + j + '"]');
        if (y) y.checked = false;
      } else if (k === 'approve') c.approved = !!v && !!c.fields[10].trim();
      else if (k === 'beat') c.state = v;
      else if (k === 'chance') c.chance = v;
      else if (k === 'approved') b.approved = !!v && !!b.cue.trim();
      else if (j != null) {
        b[k][j] = v;
        if (k === 'values') delete b.evidence[j];
      } else b[k] = v;
      if (['setup', 'brief', 'style', 'cue', 'c', 'values'].includes(k)) {
        b.approved = false;
        const y = root.querySelector('[data-k="approved"]');
        if (y) y.checked = false;
      }
    }
    const redraw =
      el.tagName === 'SELECT' ||
      ['default', 'lead', 'focus', 'on', 'approved', 'approve', 'options', 'locks'].includes(k);
    if (k === 'owner' || k === 'target') render();
    else if (redraw) redrawKeep();
    else if (root.querySelector('.projection')) root.querySelector('.projection').textContent = '待核对，保存时刷新。';
    changed();
  }
  function redrawKeep() {
    const opened = [...root.querySelectorAll('details')].map((d) => d.open);
    render();
    root.querySelectorAll('details').forEach((d, i) => {
      if (opened[i] !== undefined) d.open = opened[i];
    });
  }
  root.addEventListener('input', (e) => {
    if (e.target.tagName === 'TEXTAREA') mutate(e.target);
  });
  root.addEventListener('change', (e) => {
    if (e.target.tagName !== 'TEXTAREA') mutate(e.target);
  });
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-do]');
    if (!btn || disposed || busyNow()) return;
    const [cmd, num] = btn.dataset.do.split(':'),
      j = Number(num),
      b = page() || (['design', 'tune', 'apply', 'add'].includes(cmd) && mounted() ? persist() : null),
      d = decks[i];
    if (pending() && cmd !== 'cancel') return;
    notify('');
    try {
      if (cmd === 'cancel') {
        controller?.abort();
        invalidate();
        return;
      }
      if (cmd === 'save' || cmd === 'common') {
        if (cmd === 'save' && b && !validEdit(d, b)) {
          notify('红笔只可从原句删一字，保留其他文字与标点。');
          return;
        }
        await save(cmd === 'common');
        return;
      }
      if (cmd === 'refresh') {
        if (!dirty() || slot.ownerDocument.defaultView.confirm('重读会替换状态栏各主题未保存的修改，继续吗？')) await refresh();
        return;
      }
      if (cmd === 'design' || cmd === 'tune') {
        canSave();
        const req = pageDraft(
          d,
          b,
          subject().name,
          people.find((x) => x.id === target)?.name || '',
          people.find((x) => x.lead)?.name || '',
          cmd
        );
        request = { ...req, plan: prepare?.(req.messages) };
        choices = [];
        showPlan();
        return;
      }
      if (cmd === 'send') {
        canSave();
        const q = request,
          ctrl = (controller = new AbortController());
        const assert = () => {
          if (disposed || request !== q || ctrl.signal.aborted) throw Error('FATE_STALE');
          canSave();
        };
        for (const el of root.querySelectorAll('input,select,textarea')) el.disabled = true;
        notify('正在等候本次拟稿…');
        showPlan();
        try {
          const raw = await q.plan.send(assert, ctrl.signal);
          assert();
          choices = proposal(raw, q.allowed, d);
          notify(choices.length ? '选好要保留的格子，再保存当前世界。' : '没有新内容。');
        } finally {
          controller = null;
          request = null;
          if (!disposed) {
            for (const el of root.querySelectorAll('input,select,textarea')) el.disabled = false;
            showPlan();
          }
        }
        return;
      }
      if (cmd === 'apply') {
        const list = choices.filter((x) => x.adopt);
        if (!list.length) return;
        draft().entries[key()] = applyDraft(b, list);
        invalidate();
      } else if (cmd === 'restore') profile = structuredClone(defaults);
      else if (cmd === 'attach') persist();
      else if (cmd === 'vol' || cmd === 'choose') {
        switchTo(cmd === 'vol' ? j * 4 : j);
        render();
        changed();
        return;
      } else if (cmd === 'add') b.chapters.push(blankChapter());
      else if (cmd === 'remove') {
        if (!slot.ownerDocument.defaultView.confirm('移除此章及其进度？保存当前世界后生效。')) return;
        b.chapters.splice(j, 1);
      } else if (cmd === 'up' || cmd === 'down') {
        const dest = j + (cmd === 'up' ? -1 : 1);
        [b.chapters[j], b.chapters[dest]] = [b.chapters[dest], b.chapters[j]];
      }
      invalidate();
      redrawKeep();
      changed();
      if (cmd === 'add')
        root.querySelectorAll('details')[root.querySelectorAll('details').length - 1]?.setAttribute('open', '');
    } catch {
      notify('操作未完成。请核对连接、输入和返回格式，原稿保留。');
    }
  });
  switchTo(0);
  return {
    dirty: diff,
    pending,
    entries,
    notify,
    showError: notify,
    redraw: redrawKeep,
    publicPlan: () => structuredClone(profile),
    globalSaved(p) {
      defaults = structuredClone(p);
      notify('通用空表已保存。');
    },
    checkpoint() {
      initial = JSON.stringify(profile);
      for (const [k, r] of cache) baseline.set(k, JSON.stringify(r));
    },
    dispose() {
      disposed = true;
      controller?.abort();
      root.replaceChildren();
    }
  };
}
