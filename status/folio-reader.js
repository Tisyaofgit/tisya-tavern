import { heartScope, heartId, HEART_WORLD } from '../engine/heart-store.mjs';
import { volumes } from './volumes.js';
import { chapterFields } from './chapters.js';
import { blankFolio, currentChapter, folioPages } from './folio-state.js';
import {
  faceplate,
  faceplate2,
  seal,
  seal2,
  threshold,
  shadowLine,
  shore,
  openDoors,
  wheels,
  beats,
  trackSteps,
  lineIn,
  stairs,
  drama,
  twins,
  postage,
  paperFlight,
  slipBook,
  blockPress,
  proofHand,
  nib
} from './folio-art.js';
const txt = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const count = (i) => String(i + 1).padStart(2, '0');
const art = (name, shape, cl = '') =>
  '<button class="toy ' +
  cl +
  '" type="button" aria-label="' +
  name +
  '" data-toy aria-pressed="false">' +
  shape +
  '</button>';
const mark = (str) => '<h3>' + txt(str) + '</h3>';
const words = (s, cl = '') => (s ? '<p class="words ' + cl + '">' + txt(s) + '</p>' : '');
const field = (n, s) => (s ? '<section class="row">' + mark(n) + words(s) + '</section>' : '');
function compose({ b, d, i }) {
  const text = (n, cl) => (b.options[n] ? words(b.values[n], cl) : '');
  const row = (n) => (b.options[n] ? field(d.fields[n][0], b.values[n]) : '');
  const cut = (n) => (text(n) ? mark(d.fields[n][0]) + text(n) : '');
  const lead = (title, s) => '<div class="lead"><h2>' + title + '</h2>' + s + '</div>';
  if (i === 0)
    return (
      '<div class="hero threshold">' +
      lead(d.title, mark('今日') + text(5)) +
      art('推开那两扇门', threshold(), 't-door') +
      '</div>' +
      shadowLine() +
      '<section class="after">' +
      mark('前世 · 同一刻') +
      text(2) +
      text(3) +
      shore() +
      '</section>' +
      '<div class="prose">' +
      [0, 1, 4, 10, 11].map(row).join('') +
      '</div>' +
      '<div class="return">' +
      row(6) +
      (text(7) ? '<section class="epilogue">' + openDoors() + text(7) + '</section>' : '') +
      row(8) +
      row(9) +
      '</div>'
    );
  if (i === 1)
    return (
      '<div class="hero tape">' +
      lead('读档的是我<br>记得的是你', cut(0)) +
      art('倒转磁带', wheels(), 't-reel') +
      '</div>' +
      beats() +
      '<div class="recording"><section><div class="side"><i>A</i>' +
      mark('作废岁月') +
      '<small>上回</small></div>' +
      text(1) +
      row(4) +
      '</section>' +
      '<section><div class="side"><i>B</i>' +
      mark('这一次') +
      '<small>如今</small></div>' +
      text(2) +
      text(3) +
      '</section></div>' +
      (text(5) ? '<section class="coda">' + trackSteps() + cut(5) + '</section>' : '')
    );
  if (i === 2)
    return (
      '<div class="hero wire">' +
      lead(d.title, text(0)) +
      art('接起旧日的电话', lineIn(), 't-ring') +
      '</div>' +
      '<div class="room"><section class="speaker"><div class="age"><strong>Ⅰ</strong><small>那一头</small></div><div>' +
      text(1) +
      text(2, 'line') +
      '</div></section>' +
      '<section class="speaker older"><div class="age"><strong>Ⅱ</strong><small>这一头</small></div><div>' +
      text(3, 'line') +
      text(4) +
      '</div></section>' +
      row(6) +
      '<div class="busy">' +
      cut(5) +
      '</div></div>' +
      (text(7) ? '<div class="dash">' + stairs() + cut(7) + '</div>' : '')
    );
  if (i === 3)
    return (
      '<div class="hero theatre">' +
      lead(d.title, mark('那一天') + text(0)) +
      '</div>' +
      art('交换两边的灯光', drama(), 't-stage') +
      '<div class="prose acts"><section class="borrow">' +
      cut(1) +
      text(4, 'spoken') +
      '</section><section>' +
      cut(2) +
      '</section></div>' +
      art('交换两边的视线', twins(), 't-eye') +
      '<div class="hearing">' +
      cut(3) +
      row(5) +
      '</div>'
    );
  const head = (title, s, n, w) => '<div class="hero half">' + lead(title, s) + art(n, w) + '</div>';
  if (i === 4)
    return (
      head(d.title, cut(0), '盖上退回的邮戳', postage()) +
      '<div class="letter">' +
      row(1) +
      row(2) +
      row(3) +
      paperFlight() +
      row(4) +
      '</div><div class="mail">' +
      cut(5) +
      row(6) +
      '</div>'
    );
  if (i === 5)
    return (
      head(d.title, cut(1), '翻到书里那一页', slipBook()) +
      '<div class="margin">' +
      cut(0) +
      row(5) +
      '</div><div class="prose">' +
      row(2) +
      '<div class="pencil">' +
      cut(3) +
      '</div>' +
      row(4) +
      row(6) +
      '</div>'
    );
  if (i === 6)
    return (
      head('攻略目标<br>带着原著', cut(0), '按下自己的铅字', blockPress()) +
      '<div class="proof">' +
      proofHand() +
      cut(1) +
      '</div><div class="prose">' +
      row(2) +
      row(3) +
      row(4) +
      row(5) +
      '</div>'
    );
  return (
    head('旁白的<br>红笔', mark('删去一字'), '划去一字', nib()) +
    '<div class="correction">' +
    cut(0) +
    cut(1) +
    '</div><div class="prose">' +
    row(2) +
    row(3) +
    row(4) +
    row(5) +
    '</div>'
  );
}
function record({ b, d }) {
  const setup = d.setup.map(([n], j) => field(n, b.setup[j])).join('');
  const current = currentChapter(b);
  const chapters = b.chapters
    .map(
      (c, j) =>
        '<section class="chapter ' +
        (j === current ? 'current' : '') +
        '"><small>第 ' +
        count(j) +
        ' 章　' +
        txt(c.state) +
        ' · 机缘' +
        txt(c.chance) +
        '</small><h4>' +
        txt(c.fields[0] || '未题') +
        '</h4>' +
        [1, 2, 3, 4, 5, 6, 7, 8].map((k) => field(chapterFields[k][0], c.fields[k])).join('') +
        c.log
          .map(
            (r) =>
              '<blockquote>' +
              words(r.quote) +
              '<small>' +
              txt(r.label) +
              '　' +
              txt(r.origin.refs.join('、')) +
              '</small></blockquote>'
          )
          .join('') +
        field('改观', c.fields[9]) +
        field('外显锚', c.fields[10]) +
        '</section>'
    )
    .join('');
  return (
    (setup ? '<div class="prose back">' + mark('来历设定') + setup + '</div>' : '') +
    (chapters ? '<div class="prose">' + mark('另一条章节线') + chapters + '</div>' : '')
  );
}
export function mountFate(host, bundle, selection) {
  const table = bundle.state.tables[HEART_WORLD];
  if (!Object.values(table || {}).some((r) => r.values?.panel === 'folio')) return;
  const { key, people } = heartScope(bundle, selection);
  const read = (id = '') => table[heartId(key, 'folio', id)]?.values.payload;
  const books = people
    .map((p) => ({ p, pages: folioPages(p, read(p.id), read() || blankFolio(), people).sort((x, y) => x.i - y.i) }))
    .filter((x) => x.pages.length);
  if (!books.length) return;
  const root = host.attachShadow({ mode: 'open' }),
    doc = host.ownerDocument;
  root.innerHTML =
    '<link rel="stylesheet" href="' +
    new URL('./folio.css', import.meta.url).href +
    '"><div class="fate-shelf"><label>命途<select aria-label="选择人物">' +
    books
      .map(
        ({ p }, j) =>
          '<option value="' +
          j +
          '">' +
          txt(p.name) +
          (people.some((x) => x !== p && p.name === x.name) ? ' · ' + txt(p.id.slice(-4)) : '') +
          '</option>'
      )
      .join('') +
    '</select></label><div class="sleeves"></div></div>';
  const shelf = root.querySelector('.sleeves');
  const nav = (j, t, cls = '') => '<button type="button" data-page="' + j + '" ' + cls + '>' + t + '</button>';
  function draw(index) {
    shelf.replaceChildren();
    for (const [v, title] of volumes.entries()) {
      const pages = books[index].pages.filter((x) => x.d.volume === v);
      if (!pages.length) continue;
      const box = doc.createElement('div');
      box.dataset.vol = v;
      shelf.appendChild(box);
      let opened = -1,
        start = null;
      function turn(j, move = true) {
        const old = box.firstElementChild;
        box.className = 'icecase' + (j >= 0 ? ' reading' : '');
        const page = pages[j];
        if (!page)
          box.innerHTML = nav(0, v ? faceplate2() : faceplate(), 'class="iceCover" aria-label="翻开' + title + '"');
        else {
          const target = people.find((p) => p.id === page.b.target);
          const titleLine = target ? txt(books[index].p.name) + ' → ' + txt(target.name) : txt(books[index].p.name);
          box.innerHTML =
            '<article tabindex="-1" class="leaf ink' +
            page.i +
            '"><div class="rim"><nav>' +
            pages
              .map((x, k) =>
                nav(
                  k,
                  count(k),
                  'class="idx" aria-label="' + txt(x.d.title) + '" ' + (j === k ? 'aria-current="page"' : '')
                )
              )
              .join('') +
            '</nav>' +
            nav(-1, '合卷', 'class="tisya-pin-mark"') +
            '</div><div class="byline">' +
            titleLine +
            '</div><div class="inside" data-on="0">' +
            compose(page) +
            record(page) +
            '</div>' +
            '<div class="footline">' +
            nav(j - 1, j ? '上一篇' : '卷封') +
            nav(-1, v ? seal2() : seal(), 'class="tisya-pin-bottom" aria-label="合卷"') +
            nav(j + 1 < pages.length ? j + 1 : -1, j + 1 < pages.length ? '下一篇' : '合卷') +
            '</div></article>';
        }
        if (move) {
          if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' });
          box.firstElementChild.focus({ preventScroll: true });
          if (old && box.animate && !doc.defaultView.matchMedia('(prefers-reduced-motion:reduce)').matches) {
            old.classList.add('former');
            old.inert = true;
            box.appendChild(old);
            old
              .animate(
                [
                  { transform: 'perspective(900px) rotateY(0)' },
                  { transform: 'perspective(900px) rotateY(' + (j < opened ? 95 : -95) + 'deg)' }
                ],
                { duration: 440, easing: 'ease-in', transformOrigin: j < opened ? 'right' : 'left' }
              )
              .finished.then(
                () => old.remove(),
                () => old.remove()
              );
          }
        }
        opened = j;
      }
      box.onclick = (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.hasAttribute('data-toy')) {
          const node = btn.closest('.inside'),
            on = node.dataset.on === '0';
          node.dataset.on = on ? '1' : '0';
          node.querySelectorAll('[data-toy]').forEach((b) => b.setAttribute('aria-pressed', String(on)));
        } else if (btn.dataset.page) turn(+btn.dataset.page);
      };
      box.onpointerdown = (e) => {
        start = e.isPrimary ? [e.clientX, e.clientY] : null;
      };
      box.onpointercancel = () => {
        start = null;
      };
      box.onpointerup = (e) => {
        if (!start || opened < 0) return;
        const dx = e.clientX - start[0],
          dy = e.clientY - start[1];
        start = null;
        if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 1.5))
          turn(dx > 0 ? opened - 1 : opened + 1 < pages.length ? opened + 1 : -1);
      };
      turn(-1, false);
    }
  }
  root.querySelector('select').onchange = (e) => draw(+e.target.value);
  draw(0);
  return () => root.replaceChildren();
}
