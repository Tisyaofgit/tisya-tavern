import { F, kits, extra } from './catalog.js';
import { I, corner, gleam, sprig } from './art.js';
import { themes, pages, defaults, enabled, layoutOf, checkLayout, archiveAxis } from './config.js';
export function createEditor(host, { store, theme, refresh, save, dirty, busyNow, changed }) {
  const document = host.attachShadow({ mode: 'open' }),
    gift = theme === 'gift';
  const style = host.ownerDocument.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./card.css', import.meta.url).href;
  document.innerHTML =
    '<div class="toolbar"></div><main id="app"></main><dialog id="dlg" aria-label="状态栏设置"></dialog><div id="notice" role="status" hidden></div>';
  document.prepend(style);
  const scrollTop = () => {
    const n = host.getRootNode().host?.closest('main');
    if (n) n.scrollTop = 0;
  };
  const $ = (s) => document.querySelector(s),
    H = (x) =>
      String(x ?? '').replace(/[<>&"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const btn = (a, v, t, cl = '', prop = '') =>
    '<button type="button" class="' + cl + '" data-a="' + a + '" data-v="' + H(v) + '" ' + prop + '>' + H(t) + '</button>';
  const sel = (id, xs, k, title = '') =>
    '<select id="' +
    id +
    '" aria-label="' +
    H(title || id) +
    '">' +
    xs.map(([v, n]) => '<option value="' + H(v) + '" ' + (v === k ? 'selected' : '') + '>' + H(n) + '</option>').join('') +
    '</select>';
  const labelOk = (s) => Array.from(s).length >= 2 && Array.from(s).length <= 4 && !/[\s｜|]/u.test(s);
  const how = {
    '+': '填 0–100 的整数。越高越强，拿不准就留空。',
    文: '写一句具体的话或一件事，分清亲历和猜测。',
    次: '填累计次数。同一件事只计一次，没记过就留空。',
    阶: '选已有事实能证明的阶段。没把握就留空。'
  };
  const field = (t, h) => '<label>' + H(t) + h + '</label>',
    S = { R: '关系', P: '自身', T: '三人', B: '内部', G: '对外' },
    types = { '+': '数值', 阶: '阶段', 次: '次数', 文: '文字' };
  const byId = (arr, id) => arr.find((d) => d.id === id),
    name = (id) => byId(db.people, id)?.name || '',
    fs = () => [...F, ...db.custom],
    get = (id) => byId(fs(), id),
    own = () => byId(db.people, owner),
    mine = () => db.list.filter((x) => x.o === owner),
    near = () => db.people.filter((x) => x.w === own().w);
  const db = { list: [], custom: [], people: store.scope.people, links17: {}, routes18: {} };
  const names = new Map();
  for (const p of db.people) names.set(p.name, (names.get(p.name) || 0) + 1);
  const optionName = (p) => (names.get(p.name) > 1 ? p.name + ' · ' + p.detail + ' · ' + p.id.slice(-4) : p.name);
  const direction = new Map();
  let owner = '',
    dest = '',
    other = '';
  const key = (id, o, d, c) => [id, o, d, c].join('.');
  function match(f) {
    let d = 'RTG'.includes(f.scope) ? dest : '',
      c = f.scope === 'T' ? other : '';
    return { id: key(f.id, owner, d, c), fid: f.id, o: owner, d, c };
  }
  const ok = (f) => !!f && themeOf(f) === theme;
  const allowed = (f) => ok(f) && (!'RTG'.includes(f.scope) || dest) && (f.scope != 'T' || other);
  const bound = (f) => byId(db.list, match(f).id);
  function hook(f) {
    if (!allowed(f) || bound(f)) return;
    db.list.push({
      ...match(f),
      value: '',
      why: '',
      hist: [],
      on: true,
      use: '内页',
      hide: false,
      alias: '',
      guide: '',
      lock: false
    });
  }
  function fix() {
    let a = near().filter((x) => x.id !== owner);
    if (!byId(a, dest)) dest = a[0]?.id || '';
    if (!byId(a, other) || other === dest) other = a.find((x) => x.id !== dest)?.id || '';
  }
  function toast(t) {
    let e = $('#notice');
    e.textContent = t;
    e.hidden = false;
    clearTimeout(toast.j);
    toast.j = setTimeout(() => (e.hidden = true), 2500);
  }
  function box(h, cl = '') {
    return '<section class="box ' + cl + '">' + h + '</section>';
  }
  const text = (v, t = 'p') => '<' + t + '>' + H(v) + '</' + t + '>',
    wrap = (s, c = 'row') => '<div class="' + c + '">' + s + '</div>';
  const exp = (name, s) => '<details><summary>' + H(name) + '</summary>' + s + '</details>';
  const display = (x) => x.alias || fieldLabel(get(x.fid)),
    guide = (x) => x.guide || get(x.fid).ask;
  const rel = (x) => name(x.o) + (x.d ? ' → ' + name(x.d) : '') + (x.c ? ' · 第三人 ' + name(x.c) : '');
  function validVal(f, s) {
    return (
      typeof s === 'string' &&
      (s === '' ||
        f.kind === '文' ||
        (f.kind === '阶'
          ? f.levels.includes(s)
          : /^(0|[1-9]\d*)$/.test(s) && Number.isSafeInteger(+s) && (f.kind === '次' || +s <= 100)))
    );
  }

  const allPages = gift ? pages.gift : ['感情', '心理', '生理', '事业', '私密', '流转'];
  let page = gift ? 'shelf' : '感情',
    adult = false,
    split = '全部',
    recent = {},
    queue = new Set();
  let options = [...pages[theme]],
    trail = [];
  const localFields = [
    ['family', '亲情', '感情', 'R+', '遇上最难堪的事，他还敢不敢像家人那样回到对方身边？'],
    ['only', '独占欲', '感情', 'R+', '哪怕相处的时间不变，他有多在意这份特别也给了别人？'],
    ['rival', '竞争欲', '感情', 'R+', '他有多想在对方最拿手的事上赢一次？'],
    ['ache', '想念', '感情', 'R+', '他有多少遇见大小事就想讲给对方听的冲动？'],
    ['worry', '焦虑', '心理', 'P+', '一点小小的变故，就能搅乱他多少安排？'],
    ['strain', '压力', '心理', 'P+', '连独处时都放不下的事，已经压得他有多紧？'],
    ['resolve', '意志', '心理', 'P+', '如果没人等着看结果，他还有几分力气坚持下去？'],
    ['mood', '心境', '心理', 'P文', '用一句话写清他眼下的心情和由头。'],
    ['raw', '心结', '心理', 'P文', '写一句他每次听见都要走神的话。'],
    ['pulse', '心率', '生理', 'P量', '有读数时填每分钟心跳次数，没量过就留空。', '次/分'],
    ['energy', '体力', '生理', 'P+', '照眼下的消耗，他还有多少余力？'],
    ['hunger', '饥饿感', '生理', 'P+', '此时有多饿，吃完上一顿后有过多少消耗？'],
    ['pain', '痛感', '生理', 'P+', '伤处此刻有多疼，已经妨碍了哪些动作？'],
    ['condition', '身体状态', '生理', 'P文', '记一处最影响眼下行动的身体状况。'],
    ['wear', '伤势', '生理', 'P文', '写受伤部位和眼下不方便做的动作。'],
    ['habit', '身体习惯', '生理', 'P文', '写一个本人没留神、旁人却能认出的习惯。'],
    ['renown', '声望', '事业', 'P+', '只报他的名字，能让多少同行愿意搭把手？'],
    ['progress', '完成度', '事业', 'P+', '手头这件事，按已交付的部分算办成了几成？'],
    ['project', '手头事务', '事业', 'P文', '手上哪件事今天就得有个交代？'],
    ['next', '下一步', '事业', 'P文', '下一件得由他亲自办的事是什么？'],
    ['desire', '性欲', '私密', 'P+', '眼下的欲望有多强？'],
    ['attract', '性吸引', '私密', 'R+', '对方靠近时，他身体上的渴望有多强？'],
    ['intimate', '亲密偏好', '私密', 'P文', '写一种他自己喜欢的亲密方式。'],
    ['fantasy', '私密幻想', '私密', 'P文', '用他自己的话记一闪而过的幻想。']
  ].map(([id, name, page, q, ask, unit]) => ({
    id: 'z17' + id,
    group: '自建',
    name,
    page,
    scope: q[0],
    kind: q[1] === '量' ? '次' : q[1],
    ask,
    unit: unit || '',
    levels: [],
    private: page === '私密'
  }));
  function attach(base) {
    for (let a of localFields) {
      const f = byId(base.custom, a.id);
      if (f) {
        if (a.name !== f.name || f.scope !== a.scope || f.kind !== a.kind) throw Error('重复的名称');
        Object.assign(f, a);
      } else base.custom.push({ ...a });
    }
    return base;
  }
  function section(f) {
    if (f.private || localFields.find((k) => k.id === f.id)?.private) return '私密';
    if (f.page === '黑化' && darkFieldIds.includes(f.id)) return '黑化';
    if (f.page && [...pages.heart, ...pages.gift, '私密'].includes(f.page) && f.page !== '流转') return f.page;
    const n = +f.id.slice(1);
    if (n >= 97 && n <= 104) return '前世';
    if (n >= 137 && n <= 144) return '攻略';
    if (n === 84) return '生理';
    if ((n >= 105 && n <= 112) || (n >= 89 && n <= 96) || [60, 61, 65, 66, 67, 68, 69, 70, 71, 72, 81, 86, 87, 88].includes(n))
      return '事业';
    if (
      n === 49 ||
      n === 50 ||
      n === 51 ||
      n === 55 ||
      n === 56 ||
      n === 73 ||
      n === 75 ||
      n === 76 ||
      n === 79 ||
      n === 80 ||
      [82, 83, 85].includes(n) ||
      (n >= 129 && n <= 136)
    )
      return '心理';
    return '感情';
  }
  const eligible = (p) => p?.adult === true;
  function safeFor(f, o = owner, d = dest, c = other) {
    return (
      section(f) !== '私密' ||
      (adult &&
        eligible(byId(db.people, o)) &&
        (!'RTG'.includes(f.scope) || eligible(byId(db.people, d))) &&
        (f.scope !== 'T' || eligible(byId(db.people, c))))
    );
  }
  const pg = (x) =>
    tri(x) ? '感情' : get(x.fid).deck || (section(get(x.fid)) === '私密' ? '私密' : x.loc || section(get(x.fid)));
  const seePage = (p) => ((gift && p === 'shelf') || options.includes(p)) && (p !== '私密' || (adult && eligible(own())));
  const allowedRow = (x) => seePage(pg(x)) && safeFor(current(x), x.o, x.d, x.c);
  const fieldPage = (f) => (f.id === 'f029' ? '三项' : f.unit ? '读数' : types[f.kind]);
  const fieldLabel = (f) => (f.id === 'f003' ? '爱情' : f.name);
  function rowValue(x) {
    return x.value + (current(x).unit && x.value ? ' ' + current(x).unit : '');
  }
  function selectedData() {
    let a = active().filter((x) => pg(x) === page && allowedRow(x));
    return a.filter((x) => split === '全部' || split === ('文阶'.includes(current(x).kind) ? '状态' : '数值'));
  }

  const rows18 = [
    [
      '感情',
      '旧情新账',
      [
        ['flinch', '情怯', 'R+', '对方越认真，他越想拿玩笑混过去吗？'],
        ['soft', '心软', 'R+', '刚想好要拒绝，见了面还能守住几分？按他让步的程度填。'],
        ['choose', '偏爱凭据', 'R文', '哪件事他肯多跑一趟，还叮嘱别人别提自己的名字？'],
        ['old', '旧日暗号', 'R文', '写两人曾经一听就懂的话。上次再说，谁接上了？'],
        ['future', '来日打算', 'R文', '挑一件半年后的安排，看看他有没有下意识多订一份。'],
        ['ex', '嘴硬原话', 'R文', '照录他最不愿承认在乎时，拿来搪塞的那一句。'],
        ['except', '破例对象', 'R文', '他曾为对方坏过哪条规矩，后来又拿什么理由挡了别人？'],
        ['break', '离心度', 'R+', '若从此各走各的，他有多少事情已经能独自安排？']
      ]
    ],
    [
      '心理',
      '心防',
      [
        ['wall', '戒备', 'R+', '他开始防着对方知道哪些事？藏得越严，戒备越重。'],
        ['uneasy', '不安', 'R+', '哪一种还没发生的结果，已经扰乱了他的打算？'],
        ['envy', '嫉妒', 'R+', '谁得到了他一直想要的东西？看他有多想让那人失去它。'],
        ['shame', '羞耻感', 'P+', '哪件事他最怕让人复述，已经为此避开了多少人？'],
        ['mask', '自欺', 'P+', '为了继续相信那个说法，他得有意忽略多少亲眼见过的事？'],
        ['tic', '露怯动作', 'P文', '写一件他以为掩饰得很好、熟人一看就懂的小动作。'],
        ['relief', '安慰方式', 'P文', '他难受时，旁人做什么最有用？举上次真有用的一回。'],
        ['voice', '心里原话', 'P文', '写一句他在心里反复排练，真正见了人却没说出口的话。']
      ]
    ],
    [
      '生理',
      '日常感受',
      [
        ['alert', '清醒度', 'P+', '眼前的声音和动作，他还能留意到多少？'],
        ['sleep', '困意', 'P+', '此刻给他一张椅子，他有多想就地睡过去？'],
        ['heat', '冷热感', 'P文', '写他哪里发热或发冷，有没有下意识拉开领口、往热源靠。'],
        ['breath', '呼吸', 'P文', '写换气的快慢和停顿，看看哪句话被迫拆成了两截。'],
        ['tone', '嗓音', 'P文', '照他平常的声音作比较，写出今天最明显的一处变化。'],
        ['hands', '手部状态', 'P文', '写手指此刻稳不稳，再写一个因此受影响的动作。'],
        ['bruise', '旧伤反应', 'P文', '哪处旧伤又有动静，他为此换了什么姿势？'],
        ['after', '体力恢复', 'P文', '写他歇了一阵后，终于能重新做好的一个动作。']
      ]
    ],
    [
      '事业',
      '进退得失',
      [
        ['power', '话语权', 'P+', '遇到意见相左时，他能让多少人真的改动计划？'],
        ['burn', '倦怠感', 'P+', '过去肯熬夜做好的部分，如今有多少想直接交给别人？'],
        ['value', '不可替代', 'P+', '若他立刻离开，手头有多少事无人接得住？'],
        ['master', '看家本领', 'P文', '别人总在哪一步卡住，他却知道该把力气用在哪里？'],
        ['offer', '待定邀约', 'P文', '写最近一份让他迟迟不肯答复的邀请，点明顾虑。'],
        ['risk', '失手代价', 'P文', '若这一回办砸，最先丢的是哪件东西，谁会跟着受累？'],
        ['favor', '人情往来', 'P文', '记一笔因公欠下的情，谁已经来讨过？'],
        ['goal', '隐秘野心', 'P文', '若出了风头也没人怪他，他最想坐到谁的位置？']
      ]
    ],
    [
      '私密',
      '欲念',
      [
        ['move', '主动意愿', 'P+', '此刻有多想主动发起亲近？按本人想法填写。'],
        ['reserve', '克制程度', 'P+', '他为维持平常的举止费了多少心力？'],
        ['tension', '性张力', 'R+', '靠近对方时，哪一刻他最难继续若无其事？'],
        ['intimacy', '亲近意愿', 'R+', '他想把两人的距离缩短到什么程度？只记他这一侧。'],
        ['words', '想听称呼', 'R文', '私下最想听对方怎样叫他？写原话。'],
        ['init', '邀约方式', 'R文', '他会如何向对方提出亲近的邀请？留在打算里。']
      ]
    ],
    [
      '私密',
      '反应',
      [
        ['tingle', '敏感度', 'P+', '与他平日相比，此刻对触碰有多敏感？'],
        ['warm', '体表反应', 'P文', '哪里先泛热、出汗或起了细小的鸡皮疙瘩？'],
        ['sound', '气息声线', 'P文', '写声线的变化，或他在哪个字前多换了一口气。'],
        ['stance', '姿态变化', 'P文', '什么姿势比刚才更舒服？记绷紧和放松的位置。'],
        ['sense', '触感残留', 'P文', '接触结束后，哪处皮肤还留着怎样的感觉？'],
        ['cover', '掩饰动作', 'P文', '他若不想被看出来，当下会用什么动作遮掩？']
      ]
    ],
    [
      '私密',
      '器官状态',
      [
        ['chest', '胸部', 'P文', '写胸部的起伏、胀感或受压时的感受，与平时比较。'],
        ['nip', '乳头', 'P文', '记乳头及乳晕当前的外观、触感与敏感程度。'],
        ['penis', '阴茎', 'P文', '记录松弛或勃起程度、局部感觉及刚才的变化。'],
        ['scrotum', '阴囊', 'P文', '记录松紧、温度及摩擦带来的舒适或不适。'],
        ['vulva', '外阴', 'P文', '记录外阴的色泽、肿胀感、湿润或敏感变化。'],
        ['clitoris', '阴蒂', 'P文', '记录局部敏感程度、触感变化与不适。'],
        ['vagina', '阴道', 'P文', '记录湿润度、肌肉松紧及本人能感到的变化。'],
        ['anus', '肛周', 'P文', '记录肛周紧绷或放松的程度，以及有无不适。'],
        ['extra', '特殊器官', 'P文', '按角色已有设定写部位、状态和当下感受。可以改成实际名称。']
      ]
    ],
    [
      '私密',
      '偏好',
      [
        ['rhythm', '节奏偏好', 'P文', '他喜欢怎样的节奏，什么变化会让他分心？'],
        ['zone', '敏感部位', 'P文', '记他本人提过的敏感位置和喜欢的触碰方式。'],
        ['boundary', '亲密边界', 'P文', '写他自己说过的界限，保留原话和适用情境。'],
        ['signal', '停下信号', 'R文', '两人约定过什么暂停信号？没有约定就留空。'],
        ['place', '环境偏好', 'P文', '光线、声音、距离，哪一点最影响他能否放松？']
      ]
    ],
    [
      '私密',
      '余韵',
      [
        ['linger', '余韵', 'P+', '接触结束以后，此刻还残留多少身体感受？'],
        ['need', '照料需要', 'P文', '写本人当下想要的照顾，或想独处多久。'],
        ['near', '依偎欲', 'R+', '结束以后，他还有多想靠在对方身边？'],
        ['cool', '恢复状态', 'P文', '有哪些感觉已经平复，哪一处还需要休息？'],
        ['tomorrow', '事后心思', 'R文', '他最在意明天见到对方时，两人会如何打招呼？']
      ]
    ]
  ];
  const bucket17 = { z17desire: '欲念', z17attract: '欲念', z17intimate: '偏好', z17fantasy: '欲念' };
  const expand18 = rows18.flatMap(([page, bucket, rows]) =>
    rows.map(([k, name, ty, ask]) => ({
      id: 'z18' + k,
      name,
      ask,
      bucket,
      page,
      kind: ty[1],
      scope: ty[0],
      levels: [],
      private: page === '私密',
      group: '自建'
    }))
  );
  localFields.push(...expand18);
  const privGroup = (f) => f.bucket || bucket17[f.id] || '自建';
  const partOf = (f) => section(f) === '私密' && privGroup(f) === '器官状态';
  const privNames = () => [
    ...new Set(
      getLibrary()
        .filter((f) => section(f) === '私密')
        .map(privGroup)
    )
  ];
  let priv = '欲念',
    filter18 = '';
  function privSheet() {
    if (!privNames().includes(priv)) priv = '欲念';
    const a = selectedData().filter((x) => privGroup(current(x)) === priv);
    const vis = a.filter(viewable);
    const tabs =
      '<div class="pills">' +
      privNames()
        .map((t) => btn('priv', t, t, priv === t ? 'on' : ''))
        .join('') +
      '</div>';
    if (lens === '藏起') return tabs + veil18();
    const part = priv === '器官状态';
    let body = vis.length
      ? chunk(
          'meters',
          vis.filter((x) => current(x).kind === '+'),
          4
        ) +
        chunk(
          'facts',
          vis.filter((x) => '阶次'.includes(current(x).kind)),
          2
        ) +
        chunk(
          'letters',
          vis.filter((x) => current(x).kind === '文'),
          3
        )
      : '<div class="no">' +
        I(part ? 'focus' : 'moon', 28) +
        text(a.length ? '这组字段已隐藏' : part ? '按人物选择部位' : '还没有挂载' + priv + '字段', 'h2') +
        text(
          a.length
            ? '请检查内页视角与单格遮挡。'
            : part
              ? '按实际设定勾选，可单独改名。只记身体状态，意愿另填。'
              : '勾选想看的字段，再逐项填写。',
          'small'
        ) +
        (a.length ? btn('lens', '', '切换视角', 'alt') : btn('library', '', part ? '选择部位' : '选择字段', 'alt')) +
        '</div>';
    return tabs + body;
  }
  const veil18 = () =>
    '<div class="no">' + I('closed', 28) + text('内页已藏起', 'h2') + btn('lens', '', '切换视角', 'alt') + '</div>';

  const recognition = [
    ['自认心意', '他给自己的这份感情起了什么名字？', '用他的口吻写一句，他为什么认定自己是这样想的。'],
    ['实际心意', '他的选择透露了怎样的感情？', '写一个没留心就做出来的动作，或他愿意为此付出的代价。看不清就留空。'],
    ['揣测对方', '他以为对方对自己是什么感情？', '写他抓住的一句原话或一个举动。即使他猜错了，也只记在他这里。']
  ];
  const tri = (x) => x?.fid === 'f029';
  const triData = (x) => x?.readings || recognition.map(() => ({ tag: '', why: '' }));

  function heartCard(x, inline = false) {
    if (!x || !x.on || !viewable(x) || !allowedRow(x)) return '';
    const a = triData(x);
    if (inline)
      return B(
        'edit',
        x.id,
        '对照认爱进度',
        '<span>认爱对照</span><b>' + a.map((e, i) => H(e.tag || '待定')).join(' · ') + '</b>' + I('right', 14),
        'compare'
      );
    return (
      '<section class="trio">' +
      B(
        'edit',
        x.id,
        '认爱进度 · 三项对读',
        '<span>' + I('heart', 16) + H(display(x)) + '</span><small>' + H(rel(x)) + I('right', 14) + '</small>',
        'tripTop'
      ) +
      '<div class="three">' +
      a
        .map((r, i) =>
          B(
            'tri',
            i,
            recognition[i][0],
            '<small>' + recognition[i][0] + '</small><b>' + H(r.tag || '待定') + '</b>',
            i === 1 ? 'middle' : ''
          )
        )
        .join('') +
      '</div></section>'
    );
  }
  function openHeart(x, focus = -1) {
    if (!x || !tri(x) || !viewable(x) || !allowedRow(x)) return;
    let rs = triData(x);
    const heads = [name(x.o) + '自认对' + name(x.d), name(x.o) + '实际对' + name(x.d), name(x.o) + '以为' + name(x.d) + '对自己'];
    let html = rs
      .map(
        (d, i) =>
          '<div class="heartEdit"><div class="apart">' +
          text(recognition[i][0], 'b') +
          text(heads[i], 'small') +
          '</div>' +
          oneLine('tg' + i, d.tag, ['例如　不甘心', '例如　余情未了', '例如　只剩歉意'][i]) +
          text(recognition[i][1], 'small') +
          memo('why' + i, d.why, recognition[i][2]) +
          '</div>'
      )
      .join('');
    html += exp(
      '自认到了哪一步',
      field('表态进度', sel('origin', [['', '未定'], ...current(x).levels.map((n) => [n, n])], x.value, '表态进度')) +
        (x.why ? text(x.why, 'small') : '') +
        text('这一步只记录本人承认到哪里。三格分开填写，可以彼此矛盾。', 'small')
    );
    html += '<div class="row">' + checkBox('fix', x.lock, '固定读数') + checkBox('hide', x.hide, '单独遮住') + '</div>';
    if (x.hist.length) {
      html += exp(
        '查看旧记录',
        x.hist
          .slice()
          .reverse()
          .map(
            (h) =>
              '<div class="eventBox">' +
              text(h.value || '未定') +
              text(h.why, 'small') +
              (h.readings || [])
                .map((e, i) => text(recognition[i][0] + '　' + (e.tag || '待定') + '　' + e.why, 'small'))
                .join('') +
              '</div>'
          )
          .join('') + btn('undoTri', x.id, '恢复上次填写', 'alt')
      );
    }
    pop(
      display(x),
      html,
      rel(x) + '　·　前两格写此人，末格写此人的猜想。',
      btn('remove', x.id, '卸下', 'danger') + primary('saveTri', x.id, '保存三项')
    );
    if (focus >= 0) $('#tg' + focus).focus();
  }
  function saveThree(x) {
    const r = recognition.map((_, i) => ({ tag: val('tg' + i), why: val('why' + i) }));
    const v = val('origin');
    if (!validVal(current(x), v)) return fail('请核对表态进度。');
    if (JSON.stringify(r) !== JSON.stringify(triData(x)) || v !== x.value) {
      x.hist.push({ value: x.value, why: x.why, readings: triData(x) });
      if (v !== x.value) x.why = '';
      x.value = v;
      x.readings = r;
    }
    x.hide = $('#hide').checked;
    x.lock = $('#fix').checked;
    done('三项已分开保存');
  }
  function backThree(x) {
    if (x.hist.length) {
      let h = x.hist.pop();
      x.value = h.value;
      x.why = h.why;
      x.readings = h.readings || undefined;
    }
    done('已恢复原来的判断');
  }
  const darkStory = [
    ['fact', '起因', '哪件事真发生了？写看得见、听得见的部分，别先替对方解释。'],
    ['wish', '坏念头', '最阴暗却让他觉得痛快的打算是什么？停在他心里。'],
    ['excuse', '自我开脱', '用他的口气写一句，怎样做才能让他觉得错在别人。'],
    ['act', '实际行动', '他究竟做了哪一步？没做就照实记。动过念头不算做过。'],
    ['brake', '收手契机', '哪件小事能让他犹豫？记清已经发生，还是他盼着会发生。'],
    ['pay', '事后代价', '这一步是谁付了代价？写一件已经改变的事。']
  ];
  const darkFieldIds = darkStory.map(([k]) => 'z18' + k);
  localFields.push(
    ...darkStory.map(([k, name, ask]) => ({
      id: 'z18' + k,
      name,
      ask,
      page: '黑化',
      kind: '文',
      scope: 'R',
      group: '自建',
      levels: [],
      private: false
    }))
  );
  const tracks = [
    ['怕被替代', ['f073', 'z18wall', 'z18uneasy', 'z18envy'], '从一句没说全的话起疑，越是护着自己，越怕那个位置空出来。'],
    ['为你好', ['f019', 'z18uneasy', 'z17only', 'f053'], '替人挡了一次麻烦。往后，连对方说不用也听不进去了。'],
    ['输不起', ['z17rival', 'z18envy', 'z18shame', 'f132'], '起先只想赢一次，后来只想看对方也输一次。'],
    ['旧账难平', ['f034', 'z18mask', 'f073', 'f053', 'f132'], '他得先相信对方有负于他，才好把今天这一笔也算成讨债。'],
    ['回头看', ['z18shame', 'f035', 'f133', 'f130'], '他开始肯听受伤的人怎么说了。要不要原谅，仍由那个人决定。']
  ];
  const darkIds = [
    ...new Set([...tracks.flatMap((a) => a[1]), 'f041', 'f042', 'f052', 'f054', 'f057', 'f058', 'f059', 'f131', 'f051', 'f005'])
  ];
  const dKey = () => owner + '.' + dest;
  const road = () => db.routes18?.[dKey()] || tracks[0][1];
  const dTitle = (id) => (id === 'f073' ? '怀疑' : fieldLabel(get(id)));
  const dName = () => tracks.find((t) => t[1].join() === road().join())?.[0] || '自定链条';
  const dVisible = () => lens !== '藏起';
  const dNum = () => ['全知', '只看数值'].includes(lens);
  const dText = () => ['全知', '只看心声'].includes(lens);
  let draft18 = [];
  function routeForm() {
    if (!dest) return target();
    draft18 = [...road()];
    pop(
      '黑化链条',
      '<div id="presets"></div><div id="order18"></div><div id="choices18"></div>',
      name(owner) + ' → ' + name(dest) + '　·　点下方项目添加，点箭头改顺序。每条链只管这组关系。',
      btn('close', '', '取消', 'alt') + primary('bindDark', '', '保存并补空格')
    );
    drawRoute();
  }
  function drawRoute() {
    const r = tracks.find((t) => t[1].join() === draft18.join());
    $('#presets').innerHTML =
      '<div class="choiceLine">' +
      tracks.map(([n], i) => btn('track', i, n, r?.[0] === n ? 'chosen' : '')).join('') +
      '</div>' +
      text(r?.[2] || '自定顺序。每项只出现一次。', 'small');
    $('#order18').innerHTML = draft18
      .map(
        (id, i) =>
          '<div class="manageRow"><span class="title">' +
          (i + 1) +
          '　' +
          H(dTitle(id)) +
          '　' +
          text(S[get(id).scope], 'small') +
          '</span>' +
          icon('dUp', i, '上移', 'up', 'flat') +
          icon('dDown', i, '下移', 'down', 'flat') +
          icon('dRemove', i, '移除', 'x', 'flat') +
          '</div>'
      )
      .join('');
    $('#choices18').innerHTML =
      '<div class="choiceLine">' +
      darkIds
        .filter((id) => !draft18.includes(id))
        .map((id) => btn('dAdd', id, '＋ ' + dTitle(id)))
        .join('') +
      '</div>' +
      text('沿用对应人物和关系的读数。换顺序不会删除旧值。新增项只挂空格。', 'small');
  }
  function setRoute(a, v) {
    let i = Number(v);
    if (a === 'track') draft18 = [...tracks[i][1]];
    if (a === 'dAdd' && !draft18.includes(v)) draft18.push(v);
    if (a === 'dRemove') draft18.splice(i, 1);
    if (a === 'dUp' && i > 0) draft18.splice(i - 1, 0, draft18.splice(i, 1)[0]);
    if (a === 'dDown' && i < draft18.length - 1) draft18.splice(i + 1, 0, draft18.splice(i, 1)[0]);
    drawRoute();
  }
  function keepRoute() {
    if (!draft18.length) return fail('至少留一个起点。');
    if (draft18.some((id) => !allowed(get(id)))) return fail('醋意等三人字段需要先选好第三人。');
    db.routes18 ??= {};
    db.routes18[dKey()] = draft18.slice();
    for (let id of [...draft18, ...darkFieldIds, 'f129', 'f049']) hook(get(id));
    done('已保存，已有读数原样保留');
  }
  function openNode(id) {
    let f = get(id);
    if (!allowed(f)) return target();
    if (!seePage(bound(f) ? pg(bound(f)) : section(f))) return modules();
    if (f.kind === '+' && lens === '只看心声') return askLens();
    if (!bound(f)) {
      hook(f);
      transient = bound(f);
    }
    let x = bound(f);
    if (!x.on || x.hide || !allowedRow(x)) return manage();
    editCell(x, true);
  }
  function shadowLine(id, i) {
    const f = get(id),
      x = bound(f),
      kind = f.kind;
    let title = x?.alias || dTitle(id),
      redacted = x && (!x.on || x.hide || !allowedRow(x));
    let v = x?.value || '',
      why = x?.why || '';
    if (redacted) {
      v = '';
      why = '';
    }
    let label = redacted ? '已遮住' : !allowed(f) ? '缺对象' : v || '待填';
    const tag = kind === '文' ? 'dNote' : 'dStep';
    if (kind === '文')
      return dText() ? B('dEdit', id, title, '<b>' + H(title) + '</b><span>' + H(label) + '</span>' + I('right', 14), tag) : '';
    if (kind === '阶')
      return dNum() ? B('dEdit', id, title, '<small>' + H(title) + '</small><strong>' + H(label) + '</strong>', tag) : '';
    let number = dNum() ? '<b>' + H(label) + '</b>' : '';
    let note = dText() && why && why !== '玩家自填' ? text(why, 'span') : '';
    if (dNum() && ['f129'].includes(id))
      return B('dEdit', id, title, '<small>' + H(title) + '</small><strong>' + H(label) + '</strong>', tag);
    if (!dNum() && id === 'f129') return '';
    let meter = dNum() && v ? '<i><u style="width:' + Number(v) + '%"></u></i>' : '';
    return B(
      'dEdit',
      id,
      title,
      '<span class="dotno">' +
        (i + 1) +
        '</span><span class="lineDetail"><span class="lineName">' +
        H(title) +
        (x?.c ? ' · ' + H(name(x.c)) : '') +
        meter +
        number +
        '</span>' +
        note +
        '</span>',
      'dLink'
    );
  }
  function darkness() {
    if (!dest) return '<div class="no">' + text('先选关系对象', 'h2') + btn('target', '', '选择对象', 'alt') + '</div>';
    if (!dVisible()) return veil18();
    let heart = bound(get('f029'));
    let start = shadowLine('z18fact');
    return (
      '<section class="dark"><div class="apart">' +
      B('route', '', '设置黑化链条', I('thorn', 20) + H(dName()) + I('down', 14), 'route') +
      text(name(owner) + ' → ' + name(dest), 'small') +
      '</div>' +
      (dNum() ? '<div class="dTop">' + shadowLine('f129') + shadowLine('f049') + '</div>' : '') +
      (dText() && heart ? heartCard(heart, true) : '') +
      start +
      '<div class="ladder">' +
      road().map(shadowLine).join('') +
      '</div>' +
      (dText()
        ? '<div class="fork">' + ['wish', 'excuse', 'act', 'brake', 'pay'].map((k) => shadowLine('z18' + k)).join('') + '</div>'
        : '') +
      '<small>黑化度和越线进度跟本人走。情绪高低不自动判定越线。</small></section>'
    );
  }

  let transient = null;
  let lens = '全知',
    fold = false,
    bookmark = {},
    popped = null,
    cat = '',
    filter = '',
    term = '',
    sent = null,
    opened = new Set(),
    snapshot = null;
  const $a = (s) => Array.from(document.querySelectorAll(s));
  const B = (a, v, label, body, c = '', attr = '') =>
    '<button type="button" title="' +
    H(label) +
    '" aria-label="' +
    H(label) +
    '" data-a="' +
    a +
    '" data-v="' +
    H(v) +
    '" class="' +
    c +
    '" ' +
    attr +
    '>' +
    body +
    '</button>';
  const icon = (a, v, t, i, c = 'disc') => B(a, v, t, I(i), c);
  function newid(k) {
    return k + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }
  const now = () => mine().filter((x) => (!x.d || x.d === dest) && (!x.c || other === x.c));
  const active = () => now().filter((x) => x.on);
  const groupKey = () => [owner, dest, other].join('.');
  const defaultPins = () =>
    active()
      .filter((x) => allowedRow(x) && get(x.fid).kind === '+')
      .slice(0, 2)
      .map((x) => x.id);
  function pins() {
    return (bookmark[groupKey()] || defaultPins()).filter((id) => active().some((x) => x.id === id)).slice(0, 2);
  }
  const party = () => db.people.filter(isOn);
  const current = (x) => x && get(x.fid);
  const viewable = (x) =>
    !x.hide && lens !== '藏起' && (lens === '全知' || (lens === '只看心声') === (current(x).kind === '文' || tri(x)));
  function toggleReveal(t) {
    lens = t;
    profile.lens = t;
    opened.clear();
    dismiss();
    render();
  }
  function choices(pool) {
    return pool.map((p) => [p.id, optionName(p)]);
  }
  function jump(o, d = '', c = '') {
    dismiss();
    direction.set(owner, [dest, other]);
    owner = o;
    if (!d && direction.has(o)) [d, c] = direction.get(o);
    dest = d || (own().lead ? store.scope.interaction : '');
    other = c;
    fix();
    page = recent[owner] || firstPage();
    split = '全部';
    activate();
    opened.clear();
    render();
    scrollTop();
  }
  function sceneImage(p) {
    return p.pic
      ? '<img class="userArt" alt="" src="' + H(p.pic) + '">'
      : '<div aria-hidden="true" class="night"><i></i><b></b><u>' + H(Array.from(p.name).slice(-1)[0]) + '</u></div>';
  }
  const imgTag = (p) => '<span class="thumb">' + sceneImage(p) + '</span>';
  const tonePal = { f003: 0, f009: 1, f034: 2, f041: 3, f018: 1, f066: 0 };
  const palette = [
    ['#f9da91', 'heart', '鎏金'],
    ['#86e6d8', 'ring', '松石'],
    ['#f09b92', 'thorn', '珊瑚'],
    ['#cab7fc', 'moon', '藤紫'],
    ['#a8cffa', 'star', '雾蓝'],
    ['#b9e1a7', 'feather', '青柠']
  ];
  const tone = (x) => palette[x.color ?? tonePal[x.fid] ?? (F.indexOf(current(x)) >= 0 ? F.indexOf(current(x)) % 6 : 1)];
  function delta(x) {
    let prev = x.hist.at(-1)?.value;
    if (!prev || !x.value || prev === x.value || !['+', '次'].includes(current(x).kind)) return '';
    let d = Number(x.value) - Number(prev);
    return '<em class="change">' + (d > 0 ? '+' : '') + d + '</em>';
  }
  const tag3 = (x) => (x.c ? '<small class="tag3"> · ' + H(name(x.c)) + '</small>' : '');
  function cell(x) {
    const f = current(x),
      [t, i] = tone(x),
      nm = H(display(x)),
      val = H(x.value || '待定'),
      v = !!x.value;
    const cap = (ic = i) => '<span class="cap">' + I(ic, 19) + '<span>' + nm + tag3(x) + '</span></span>';
    const valBar = '<span class="num' + (v ? '' : ' light') + '">' + delta(x) + val + '</span>';
    const opts = (label, body, cls) =>
      B('edit', x.id, display(x) + ' · ' + (x.value || '待定'), body, 'cell ' + cls, 'style="--tone:' + t + '"');
    if (f.kind === '+')
      return opts(
        nm,
        '<div class="apart">' +
          cap() +
          valBar +
          '</div><div class="track"><i style="width:' +
          Number(x.value) +
          '%">' +
          (v ? '<b></b>' : '') +
          '</i></div>',
        'metric'
      );
    if (f.kind === '文')
      return opts(
        nm,
        '<div class="apart">' +
          cap('feather') +
          I('right', 15) +
          '</div><span class="thought">' +
          (v ? val : '尚未填写') +
          '</span>' +
          sprig,
        'letter'
      );
    if (f.kind === '次')
      return opts(
        nm,
        cap('clock') + '<div class="counted">' + valBar + (v ? '<small>' + H(f.unit || '次') + '</small>' : '') + '</div>',
        'count'
      );
    let k = f.levels.indexOf(x.value);
    return opts(
      nm,
      '<div class="apart">' +
        cap('time') +
        '<span class="stepWord">' +
        val +
        '</span></div><div class="steps" aria-hidden="true">' +
        f.levels.map((_, j) => '<i class="' + (j <= k ? 'reached' : '') + (j === k ? ' here' : '') + '"></i>').join('') +
        '</div>',
      'stage'
    );
  }
  function chunk(c, arr, m) {
    if (!arr.length) return '';
    const see = opened.has(c);
    return (
      '<div class="group ' +
      c +
      '">' +
      arr
        .slice(0, see ? arr.length : m)
        .map(cell)
        .join('') +
      '</div>' +
      (arr.length > m ? btn('more', c, see ? '收起多余项' : '再看 ' + (arr.length - m) + ' 项', 'extra') : '')
    );
  }
  function sheet() {
    let a = selectedData(),
      v = a.filter(viewable),
      num = v.filter((x) => current(x).kind === '+'),
      w = v.filter((x) => current(x).kind === '文'),
      r = v.filter((x) => '次阶'.includes(current(x).kind) && !tri(x)),
      heart = v.find(tri);
    let hasHidden = a.some((x) => x.hide);
    if (!v.length) {
      let locked = lens === '藏起' && a.length,
        any = now().filter((x) => pg(x) === page && allowedRow(x)).length;
      return (
        '<div class="no">' +
        I(locked ? 'closed' : any ? 'moon' : 'star', 34) +
        text(locked ? '心事已藏起' : a.length ? '这个视角下暂无可见字段' : any ? '这一组已暂停' : '这里还没有挂载字段', 'h2') +
        text(
          locked
            ? '点开视角，随时可以再看。'
            : a.length
              ? '可以调整视角或到整理页查看遮挡设置。'
              : any
                ? '到整理页恢复想看的字段。'
                : own().type === '主控'
                  ? '主控的想法留给你亲自填。'
                  : '点「挂载字段」，给这个人物挑几项。',
          'small'
        ) +
        (locked
          ? btn('lens', '', '切换视角', 'alt')
          : btn(a.length || any ? 'manage' : 'library', '', a.length || any ? '整理字段' : '挑选字段', 'alt')) +
        '</div>'
      );
    }
    return (
      chunk('meters', num, 4) +
      (heart ? heartCard(heart) : '') +
      chunk('letters', w, 1) +
      chunk('facts', r, 3) +
      (hasHidden ? btn('manage', '', '有单独遮住的字段', 'extra') : '')
    );
  }
  function hero(p) {
    let label = p.detail || (p.type === '主控' ? '故事主控' : p.type);
    return (
      '<section class="hero">' +
      sceneImage(p) +
      '<div class="haze"></div><i class="twinkle"></i>' +
      corner +
      '<div class="who"><small class="era">' +
      I('star', 13) +
      H(p.w) +
      '</small>' +
      B('people', '', '切换人物', H(p.name) + I('down', 19), 'heroName' + (Array.from(p.name).length > 3 ? ' shrink' : '')) +
      '<div class="glint">' +
      gleam +
      '</div><p class="bio">' +
      H(label) +
      '</p></div>' +
      '<div class="target">' +
      B(
        'target',
        '',
        '选择关系对象和第三人',
        '<small>对</small><span>' + H(name(dest) || '选对象') + '</span>' + I('down', 14),
        'to'
      ) +
      (dest ? icon('swap', '', '反向查看', 'swap', 'swap') : '') +
      '</div>' +
      '<div class="navigate">' +
      icon('move', '-1', '上一个人物', 'left') +
      icon('move', '1', '下一个人物', 'right') +
      '</div></section>'
    );
  }
  function render() {
    refreshBar();
    if (!own() || !isOn(own())) {
      $('#app').className = '';
      $('#app').innerHTML = noRoster();
      return;
    }
    fix();
    let p = own(),
      q = lens === '藏起' ? 'closed' : 'eye';
    $('#app').className = fold ? 'mini' : '';
    const bars = navigation();
    if (fold) {
      let list = pins()
        .map((id) => byId(db.list, id))
        .filter((x) => allowedRow(x) && viewable(x));
      $('#app').innerHTML =
        '<div class="miniInner">' +
        B('people', '', '切换人物', imgTag(p) + '<b>' + H(p.name) + '</b>', 'compactName') +
        '<div class="pins">' +
        list
          .map((x) => B('edit', x.id, display(x), H(display(x)) + ' <b>' + H(rowValue(x) || '待定') + '</b>', 'pinItem'))
          .join('') +
        (!list.length ? text(lens === '藏起' ? '内页已藏起' : '暂无展示', 'small') : '') +
        '</div>' +
        icon('lens', '', '切换视角', q, 'flat') +
        icon('fold', '', '展开状态栏', 'down', 'flat') +
        '</div>';
      return;
    }
    $('#app').innerHTML =
      '<div class="shell"><header><h1><i class="crest"></i>' +
      themes[theme] +
      '</h1><i class="headLine"></i>' +
      B('lens', '', '切换视角', I(q, 18) + H(lens) + I('down', 13), 'eye') +
      icon('fold', '', '收起状态栏', 'up', 'flat') +
      '</header>' +
      '<div class="panel">' +
      hero(p) +
      '<section class="sheet">' +
      bars +
      (page === 'shelf'
        ? shelf()
        : page === '黑化'
          ? darkness()
          : page === '私密'
            ? '<div class="read">' + privSheet() + '</div>'
            : currentDeck()
              ? deckSheet(currentDeck())
              : page === '流转'
                ? flowView()
                : '<div class="read">' + sheet() + '</div>') +
      '<footer>' +
      (page === 'shelf'
        ? B('page', '自建', '自建设定', I('plus', 18) + '自建设定', 'add')
        : page === '黑化'
          ? B('route', '', '设置黑化链条', I('set', 18) + '调整链条', 'add')
          : currentDeck()
            ? B('special', '', '切换专页', I('stack', 19) + '全部设定', 'add')
            : page === '流转'
              ? B('roads', '', '情感流转', I('ring', 20) + '情感流转', 'add')
              : B('library', '', '挂载字段', I('plus', 20) + '挂载字段', 'add')) +
      (currentDeck() && !filledDeck(currentDeck())
        ? B('people', '', '选择人物', I('man', 18) + '人物', 'tidy')
        : B('manage', '', '整理字段', I('set', 18) + '整理', 'tidy')) +
      icon('options', '', '方案与显示', 'more', 'ops') +
      '</footer></section></div></div>';
  }
  const pop = (title, body, sub = '', tail = '') => {
    let z = $('#dlg');
    z.innerHTML =
      '<div class="capline"><h2>' +
      H(title) +
      '</h2>' +
      icon('close', '', '关闭', 'x', 'flat') +
      '</div><div id="scroll">' +
      (sub ? text(sub, 'p').replace('<p>', '<p class="sub">') : '') +
      body +
      '</div>' +
      (tail ? '<div class="act">' + tail + '</div>' : '');
    if (!z.open) z.showModal();
    $('#scroll').scrollTop = 0;
  };
  const dismiss = () => {
    if (transient) {
      db.list = db.list.filter((x) => x !== transient);
      transient = null;
    }
    if ($('#dlg').open) $('#dlg').close();
    $('#dlg').innerHTML = '';
    sent = null;
    snapshot = null;
  };
  const fail = (t) => {
    let a = $('#dlg .msg');
    if (!a) {
      a = host.ownerDocument.createElement('div');
      a.className = 'msg';
      a.setAttribute('role', 'alert');
      $('#dlg').appendChild(a);
    }
    a.textContent = t;
  };
  function done(s) {
    dismiss();
    render();
    if (s) toast(s);
  }
  const row = (a, v, t, detail = '', sym = 'star', on = false) =>
    B(
      a,
      v,
      t,
      I(sym, 20) + '<span>' + H(t) + (detail ? text(detail, 'small') : '') + '</span>' + I(on ? 'ok' : 'right', 17),
      'option' + (on ? ' chosen' : '')
    );
  const primary = (a, v, t) => btn(a, v, t, 'add');
  const oneLine = (k, v = '', def = '', prop = '') =>
    '<input id="' + k + '" value="' + H(v) + '" placeholder="' + H(def) + '" ' + prop + '>';
  const memo = (k, v = '', def = '') => '<textarea id="' + k + '" rows="3" placeholder="' + H(def) + '">' + H(v) + '</textarea>';
  const val = (k) => $('#' + k)?.value.trim() || '';
  const checkBox = (k, v, t) =>
    '<label class="tick"><input id="' + k + '" type="checkbox" ' + (v ? 'checked' : '') + '>' + H(t) + '</label>';
  function askLens() {
    pop(
      '内页视角',
      [
        ['全知', '数值、阶段、次数和心声', 'eye'],
        ['只看数值', '显示数值、阶段和次数', 'stack'],
        ['只看心声', '显示文字栏和认爱三项', 'feather'],
        ['藏起', '同时遮住收起栏的读数', 'closed']
      ]
        .map(([n, s, i]) => row('chooseLens', n, n, s, i, n === lens))
        .join(''),
      '视角对整张人物栏生效。单独遮住的格子需要在「整理」中打开。'
    );
  }
  function people() {
    let a = party();
    pop(
      '切换人物',
      [...new Set(a.map((p) => p.w))]
        .map(
          (w) =>
            text(w, 'h3') +
            a
              .filter((p) => p.w === w)
              .map((p) =>
                B(
                  'choose',
                  p.id,
                  p.name,
                  imgTag(p) +
                    '<span>' +
                    H(p.name) +
                    text(p.detail + (names.get(p.name) > 1 ? ' · ' + p.id.slice(-4) : ''), 'small') +
                    '</span>' +
                    I(owner === p.id ? 'ok' : 'right'),
                  'option' + (owner === p.id ? ' chosen' : '')
                )
              )
              .join('')
        )
        .join(''),
      '',
      primary('range', '', '选择启用人物')
    );
  }
  function target() {
    let ns = near().filter((p) => p.id !== owner);
    pop(
      '关系对象',
      field('对谁', sel('dest', choices(ns).length ? choices(ns) : [['', '暂无其他可见人物']], dest, '对谁')) +
        field('第三人', '<select id="third" aria-label="第三人"></select>') +
        text('换对象后，关系读数分别保留。自身字段跟随人物。更换第三人只影响三人字段。', 'small'),
      '当前人物　' + name(owner),
      btn('range', '', '启用范围', 'alt') + primary('applyTarget', '', '确定')
    );
    const sync = () => {
      let q = ns.filter((x) => x.id !== val('dest'));
      $('#third').innerHTML =
        q
          .map((x) => '<option value="' + x.id + '" ' + (x.id === other ? 'selected' : '') + '>' + H(optionName(x)) + '</option>')
          .join('') || '<option value="">暂无第三人</option>';
    };
    $('#dest').onchange = sync;
    sync();
  }

  let from = 'f003',
    to = 'z17only',
    way = '转化',
    qty = 12;
  const roads = [
    ['f003', 'z17only', '转化', '偏要例外', '他倒是分得清。你来，他高兴。你谁都请，他又不高兴了。'],
    ['f002', 'f003', '滋生', '越过友谊', '从前盼对方早点交到恋人。今天听说真有了，头一句竟是问，谁？'],
    ['f003', 'z17family', '滋生', '过成一家', '吵架归吵架，紧急联系人从头到尾没换过。'],
    ['z17family', 'z17only', '滋生', '旧位难让', '自己搬出去好几年了，回家看见常坐的椅子上坐着新人，还是愣了一下。'],
    ['z17only', 'z17rival', '转化', '偏要赢他', '与其再问一句我和他谁好，不如明天堂堂正正地赢一场。'],
    ['z17rival', 'f002', '转化', '旗鼓相当', '头回拿了第一，找了一圈，最想听的那声恭喜偏偏得从老对手嘴里来。'],
    ['f052', 'f129', '滋生', '破了规矩', '想留下他，和觉得扣下他的信也没什么，是两回事。哪一次，他连借口都懒得找了？'],
    ['f003', 'f034', '转化', '旧情生怨', '人早就不等了，迟到多少分钟倒还记得。'],
    ['f034', 'f002', '转化', '一笑泯恩', '还肯揭他的短。笑完才发现，已经好久没拿那件事刺过他了。'],
    ['f002', 'z17family', '滋生', '认作家人', '搬了三回家，备用钥匙总要多配一把给同一个人。'],
    ['z17only', 'f052', '滋生', '贪得更多', '开始只要一个独有的称呼，后来，连分别前剩下的十分钟都舍不得分给人。']
  ];
  const coreEmotion = ['f003', 'f002', 'z17family', 'z17only', 'f052', 'z17rival', 'f129', 'f034'];
  const pathName = (f) => fieldLabel(f) + (f.scope === 'P' ? ' · 自身' : '');
  const flowFields = () =>
    [...new Set([...coreEmotion, ...now().map((x) => x.fid)])]
      .map(get)
      .filter(
        (f) =>
          f &&
          f.kind === '+' &&
          'PR'.includes(f.scope) &&
          ['感情', '心理'].includes(bound(f) ? pg(bound(f)) : section(f)) &&
          safeFor(f)
      );
  const pathNow = () => roads.find((r) => r[0] === from && r[1] === to);
  const shownFlow = () => ['全知', '只看数值'].includes(lens);
  function resetPair() {
    let fs = flowFields()
      .map(pair)
      .filter((q) => !q.no && q.v > 0);
    const ids = fs.map((q) => q.f.id);
    from = 'f003';
    to = 'z17only';
    way = '转化';
    qty = 12;
    if (ids.includes(from) && ids.includes(to)) return;
    if (ids.length > 1) {
      from = ids[0];
      to = fs.find((q) => q.f.id !== from && q.v < 100)?.f.id || ids[1];
      way = '滋生';
    }
  }
  function pair(f) {
    const x = bound(f);
    const no = !allowed(f)
      ? '缺对象'
      : !seePage(x ? pg(x) : section(f))
        ? '板块关闭'
        : x?.hide
          ? '已遮住'
          : x && !x.on
            ? '已暂停'
            : x?.lock
              ? '已固定'
              : !x || !x.value
                ? '未填'
                : '';
    return { f, x, no, v: !no ? +x.value : null };
  }
  function calc() {
    let pool = flowFields();
    if (!pool.some((f) => f.id === from)) from = 'f003';
    if (!pool.some((f) => f.id === to) || to === from) to = from === 'f002' ? 'f003' : 'f002';
    let a = pair(get(from)),
      b = pair(get(to)),
      lim = a.no || b.no ? 0 : Math.max(0, Math.min(a.v, 100 - b.v));
    qty = Math.min(Math.max(1, qty), lim || 12);
    let left = lim ? a.v - (way === '转化' ? qty : 0) : a.v,
      right = lim ? b.v + qty : b.v;
    return { a, b, lim, left, right };
  }
  function readPair(q, num, ind) {
    const label = ind ? '去向' : '来源',
      v = q.v === null ? 0 : q.v;
    return (
      '<div class="orb ' +
      (ind ? 'sea' : 'sun') +
      '">' +
      '<div class="dial"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" pathLength="100"/><circle class="base" cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="' +
      v +
      ' 100"/><circle class="next" cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="' +
      (num || 0) +
      ' 100"/></svg><b>' +
      (q.no ? H(q.no) : v) +
      '</b><small>' +
      (q.no ? (q.f.scope === 'P' ? '自身' : '关系') : v === num ? '不变' : '→ ' + num) +
      '</small></div>' +
      '<div class="pickName">' +
      sel(
        ind ? 'pathTo' : 'pathFrom',
        flowFields().map((f) => [f.id, fieldLabel(f)]),
        q.f.id,
        label
      ) +
      I('down', 14) +
      '</div>' +
      '<small>' +
      H(q.f.scope === 'P' ? name(owner) + '自身' : '对' + (name(dest) || '谁')) +
      '</small></div>'
    );
  }
  function wheel() {
    const { a, b, lim, left, right } = calc();
    let no = a.no || b.no;
    return (
      '<div class="wheel">' +
      readPair(a, left, 0) +
      '<div class="bridge"><span>✧</span>' +
      icon('reverse', '', '调换方向', 'swap') +
      '<small>' +
      way +
      '</small></div>' +
      readPair(b, right, 1) +
      '</div>' +
      (no
        ? '<div class="hint">' +
          (no === '未填'
            ? btn('preFill', a.no ? from : to, '先填「' + fieldLabel(a.no ? a.f : b.f) + '」', 'alt')
            : text(no + '，请先调整对象或字段设置。', 'small')) +
          '</div>'
        : !lim
          ? text(!a.v ? '源值为零，暂时没有可流转的分量。' : '去向已满。可调换方向或另选一项。', 'small')
          : '<div class="slider"><span>分量</span><input id="qty" aria-label="流转分量" type="range" min="1" max="' +
            lim +
            '" value="' +
            qty +
            '"><b>' +
            qty +
            '</b></div>')
    );
  }
  function flowView() {
    if (!shownFlow())
      return '<div class="no">' + I('closed', 34) + text('已藏起数值', 'h2') + btn('lens', '', '切换视角', 'alt') + '</div>';
    const r = pathNow(),
      m = calc();
    return (
      '<div class="flows"><div class="apart flowTop">' +
      B('roads', '', '选择一种走向', H(r ? r[3] : '自由流转') + I('down', 14), 'prompt') +
      '<div class="buttons">' +
      ['转化', '滋生'].map((k) => btn('way', k, k, k === way ? 'chosen' : '')).join('') +
      '</div></div>' +
      '<div class="fable">' +
      H(r?.[4] || '这份感情从哪一刻起，有了另一种滋味？') +
      '</div>' +
      '<div id="dialArea">' +
      wheel() +
      '</div><div class="noteLine">' +
      (way === '转化' ? '从左边分出一部分，转到右边。' : '左边保留原值，右边生出新的分量。') +
      '</div>' +
      '<div class="row">' +
      btn('recent', '', '流转记录', 'alt') +
      B('applyFlow', '', '预览流转', I('star') + '预览流转', 'add', m.lim ? '' : 'disabled') +
      '</div></div>'
    );
  }
  function pickRoad(r) {
    [from, to, way] = r;
    qty = 12;
    done();
  }
  function paths() {
    pop(
      '情感流转',
      roads
        .map(([a, b, w, n, desc], i) =>
          row(
            'path',
            i,
            n + '　' + fieldLabel(get(a)) + ' → ' + fieldLabel(get(b)),
            desc,
            w === '转化' ? 'swap' : 'star',
            a === from && b === to
          )
        )
        .join(''),
      '也可直接点星盘下的名字自由配对。未填的情绪需要你先定初值。'
    );
  }
  const routeTitle = (a, b) => fieldLabel(a.f) + ' → ' + fieldLabel(b.f);
  function proposal() {
    const { a, b, lim, left, right } = calc();
    if (!lim || !shownFlow()) return;
    let diff = (t, n) => '<div class="option"><span>' + H(pathName(t.f)) + '</span><b>' + t.v + '　→　' + n + '</b></div>';
    pop(
      routeTitle(a, b),
      diff(a, left) +
        diff(b, right) +
        field('由头', memo('cause', '', to === 'f129' ? '哪件事让他开始认同从前看不起的手段？' : '哪件事让这份感情变了味？')) +
        text('流转只改上面两项。对方的心意、发生过的事和正文都不动。', 'small'),
      name(owner) + (dest ? ' → ' + name(dest) : '') + '　·　' + way,
      btn('close', '', '再想想', 'alt') + primary('commit', '', '记下变化')
    );
    snapshot = JSON.stringify([owner, dest, from, to, way, left, right, a.x, b.x]);
  }
  function commitPair() {
    const { a, b, lim, left, right } = calc(),
      why = val('cause');
    if (!shownFlow() || !lim || snapshot !== JSON.stringify([owner, dest, from, to, way, left, right, a.x, b.x]))
      return fail('相关字段已变化，请重新预览。');
    if (!why) return fail('先写一件让它发生变化的事。');
    let link = newid('j'),
      event = { o: owner, d: dest, key: link, way, why, rows: [] };
    for (const [q, v] of [
      [a, left],
      [b, right]
    ]) {
      let x = q.x,
        changed = +x.value !== v;
      event.rows.push({
        id: x.id,
        label: fieldLabel(q.f),
        pre: x.value,
        post: String(v),
        changed,
        at: x.hist.length,
        prev: x.why
      });
      if (changed) {
        x.hist.push({ value: x.value, why: x.why, link });
        delete x.liveAxis;
        x.value = String(v);
        x.why = why;
      }
    }
    trail.push(event);
    done('已记下，可在流转记录里撤回');
  }
  function linked(t) {
    return (
      t.o === owner &&
      t.d === dest &&
      t.rows.every((i) => {
        let x = byId(db.list, i.id);
        return x && x.on && allowedRow(x) && viewable(x);
      })
    );
  }
  function canBack(t) {
    return (
      linked(t) &&
      t.rows.every((i) => {
        let x = byId(db.list, i.id);
        return (
          !x.lock &&
          x.value === i.post &&
          x.hist.length === i.at + Number(i.changed) &&
          (!i.changed || x.hist.at(-1).link === t.key)
        );
      })
    );
  }
  function historyFlow() {
    let items = trail.filter(linked).reverse();
    pop(
      '流转记录',
      items
        .map(
          (e, i) =>
            '<div class="eventBox">' +
            text(e.way + '　' + e.rows.map((r) => r.label + ' ' + r.pre + '→' + r.post).join('　')) +
            (lens === '全知' ? text(e.why, 'small') : '') +
            (!i && canBack(e) ? btn('backFlow', e.key, '撤回这次流转', 'alt') : '') +
            '</div>'
        )
        .join('') || text('当前关系还没有可查看的流转。'),
      name(owner) + ' → ' + name(dest) + '　·　最近一次流转可撤回。修改或固定相关读数后暂停撤回。'
    );
  }
  function backFlow(key) {
    let t = trail.find((u) => u.key === key);
    if (!t || !canBack(t)) return fail('读数已改变，不能覆盖后来的填写。');
    for (let i of t.rows)
      if (i.changed) {
        let x = byId(db.list, i.id);
        x.hist.pop();
        x.value = i.pre;
        x.why = i.prev;
      }
    trail = trail.filter((e) => e !== t);
    done('已恢复原值');
  }

  const cards17 = Object.fromEntries(
    extra.map(([id, name, title, intro, ic, hue, ...rows]) => [id, { id, name, title, intro, ic, hue, rows }])
  );
  function specialFields(z) {
    return z.rows.map(([n, ask], i) => ({
      id: 'u17' + z.id + i,
      scope: 'P',
      kind: '文',
      name: n,
      ask,
      group: '自建',
      levels: [],
      deck: z.id
    }));
  }
  const familyOf = (z) => ['run', 'house', 'staff', 'boss'].includes(z.id);
  const cutTabs = (z) =>
    familyOf(z)
      ? '<div class="angles">' +
        [
          ['run', '玩家'],
          ['house', '副本'],
          ['staff', '员工'],
          ['boss', '守关者']
        ]
          .map(([k, t]) => btn('page', k, t, k === z.id ? 'is' : ''))
          .join('') +
        '</div>'
      : '';
  const cuts = { live: ['观众端', '主播端'], book: ['读到的', '改写后'], raid: ['任务端', '当地人'], away: ['故乡', '异乡'] };
  const sRows = (z) => specialFields(z).map((f) => byId(db.list, key(f.id, owner, '', '')));
  const filledDeck = (z) => sRows(z).some(Boolean);
  const currentDeck = () => (Object.hasOwn(cards17, page) ? cards17[page] : null);
  function addDeck(z) {
    let items = specialFields(z);
    if (
      items.some((f) => {
        let o = get(f.id);
        return o && (o.name !== f.name || o.kind !== '文' || o.scope !== 'P' || o.deck !== z.id);
      })
    )
      return fail('当前方案的编号冲突，请切换方案。');
    items.forEach((f, i) => {
      if (!get(f.id)) db.custom.push(f);
      if (!bound(f)) {
        hook(f);
      }
    });
    db.links17 ??= {};
    db.links17[owner + '_' + z.id] = {};
    done('已挂到' + name(owner) + '的专页');
  }
  function deckSheet(z) {
    const samples = !filledDeck(z),
      xs = sRows(z),
      stream = db.links17?.[owner + '_' + z.id] || {},
      pair = z.id === 'live',
      open = lens === '全知' || lens === '只看心声';
    const alt = cuts[z.id],
      angle = stream.host ? 1 : 0;
    let tools = alt
      ? '<div class="angles">' + alt.map((t, i) => btn('cam', i, t, angle === i ? 'is' : '')).join('') + '</div>'
      : cutTabs(z);
    let body = z.rows
      .map(([n, ask, ex], i) => {
        let x = xs[i];
        if (z.id === 'live' && ((!angle && i >= 3) || (angle && i === 2))) return '';
        if (z.id === 'book' && ((!angle && i > 2) || (angle && i === 1))) return '';
        if (z.id === 'raid' && ((!angle && i === 3) || (angle && (i === 1 || i === 4)))) return '';
        if (z.id === 'away' && ((!angle && (i === 2 || i === 3)) || (angle && (i === 0 || i === 4)))) return '';
        if (!samples && (!x || !x.on || !viewable(x))) return '';
        let a = samples ? n : display(x),
          v = samples ? ex : x.value || '待填';
        let html = '<b>' + H(a) + '</b><span>' + H(v) + '</span>';
        return samples ? '<div class="strip">' + html + '</div>' : B('edit', x.id, a, html, 'strip');
      })
      .join('');
    return (
      '<div class="thematic ' +
      z.id +
      '" style="--paper:' +
      z.hue +
      '"><div class="apart"><h2>' +
      I(z.ic, 21) +
      H(z.title) +
      '</h2>' +
      icon('special', '', '切换特殊栏', 'stack', 'flat') +
      '</div><small>' +
      H(samples ? '零点环线 · ' + z.name + '样例　未挂载' : name(owner) + ' · ' + z.name) +
      '</small>' +
      tools +
      (open && body ? body : '<div class="no">' + I('closed') + btn('lens', '', '确认内页视角', 'alt') + '</div>') +
      (samples
        ? '<div class="row">' + primary('takeDeck', 'blank', '给此人挂空表') + '</div>'
        : text('点击条目编辑，按「整理」查看全表。', 'small')) +
      '</div>'
    );
  }

  function getLibrary() {
    return fs().filter((f) => !f.deck && ok(f) && safeFor(f) && seePage(section(f)));
  }
  function library(reset = true) {
    if (reset) {
      term = '';
      filter = '';
      cat = page === '流转' ? '感情' : page;
      filter18 = page === '私密' ? priv : '';
      queue.clear();
    }
    const seen = [...new Set(getLibrary().map(section))];
    if (gift && !seen.includes('自建')) seen.push('自建');
    if (!seen.includes(cat) && cat !== '全部') cat = seen[0];
    pop(
      '挂载字段',
      '<div class="searchBox">' +
        oneLine('q', term, '搜索名称、旧名或写法', 'type="search"') +
        '<div class="row">' +
        sel(
          'category',
          ['全部', ...seen].map((n) => [n, n]),
          cat,
          '板块'
        ) +
        sel('fl', [['', '全部类型'], ...Object.entries(types)], filter, '字段类型') +
        btn('custom', '', '自建', 'alt') +
        '</div><div id="buckets"></div></div><div id="hits"></div>',
      name(owner) + (dest ? ' → ' + name(dest) : '') + (other ? '　·　第三人 ' + name(other) : ''),
      btn('kits', '', '选组合', 'alt') + primary('install', '', '挂载')
    );
    $('#q').oninput = () => {
      term = val('q');
      hits();
    };
    $('#category').onchange = () => {
      cat = val('category');
      term = '';
      filter18 = '';
      $('#q').value = '';
      hits();
    };
    $('#fl').onchange = () => {
      filter = val('fl');
      hits();
    };
    hits();
  }
  function hits() {
    $('#buckets').innerHTML =
      cat === '私密' && !term
        ? '<div class="pills">' +
          ['', ...privNames()].map((n) => btn('bucket', n, n || '全部', n === filter18 ? 'on' : '')).join('') +
          '</div>'
        : '';
    let list = getLibrary()
      .filter((f) => term || cat !== '私密' || !filter18 || privGroup(f) === filter18)
      .filter(
        (f) =>
          (term
            ? [fieldLabel(f), f.name, f.previous, f.ask, f.group].join(' ').toLowerCase().includes(term.toLowerCase())
            : cat === '全部' || cat === section(f)) &&
          (!filter || filter === f.kind)
      );
    $('#hits').innerHTML =
      text(list.length + ' 项' + (term ? ' · 跨页搜索' : '') + '　·　勾选后一起挂载', 'small') +
      list
        .map((f) => {
          let x = bound(f),
            lock = !!x || !allowed(f);
          return (
            '<label class="libraryRow"><input type="checkbox" data-pick="' +
            f.id +
            '" ' +
            (x || queue.has(f.id) ? 'checked ' : '') +
            (lock ? 'disabled' : '') +
            '><span>' +
            H(fieldLabel(f)) +
            '　<em>' +
            H((section(f) === '私密' ? privGroup(f) : section(f)) + ' · ' + S[f.scope] + ' · ' + fieldPage(f)) +
            '</em>' +
            text(f.ask, 'small') +
            '</span>' +
            text(x ? '已挂' : !allowed(f) ? '缺对象' : '', 'em') +
            '</label>'
          );
        })
        .join('');
    $('#scroll').scrollTop = 0;
    pickCount();
  }
  function pickCount() {
    let z = $('#dlg [data-a="install"]');
    z.disabled = queue.size === 0;
    z.textContent = '挂载所选 · ' + queue.size;
  }
  function kitSelect() {
    pop(
      '推荐组合',
      kits
        .map(([n, ids, s], i) => {
          let a = ids.map(get);
          if (a.some((f) => !ok(f) || !seePage(section(f)))) return '';
          return B(
            'kit',
            i,
            n,
            '<span>' +
              H(n) +
              text(a.map(fieldLabel).join(' · '), 'small') +
              text(s, 'small') +
              '</span>' +
              I(a.every(bound) ? 'ok' : 'plus'),
            'option',
            a.some((f) => !allowed(f)) || a.every(bound) ? 'disabled' : ''
          );
        })
        .join(''),
      '一键补齐尚未挂载的项目，按各自归属分到相应页面。已有值保留。',
      btn('libraryBack', '', '返回选格', 'alt')
    );
  }
  function selectNew(f) {
    page = section(f);
    if (page === '私密') priv = privGroup(f);
    recent[owner] = page;
    split = '全部';
    opened = new Set(['meters', 'facts', 'letters']);
  }
  function addChosen(ids) {
    let added = [];
    for (let id of ids) {
      let f = get(id);
      if (!f || bound(f) || !allowed(f) || !safeFor(f) || !ok(f) || f.deck) continue;
      hook(f);
      added.push(f);
    }
    if (!added.length) return fail('没有可以新增的字段。');
    selectNew(added[0]);
    queue.clear();
    done('已挂载 ' + added.length + ' 项 · ' + [...new Set(added.map(section))].join('、'));
    if (added.length === 1 && viewable(bound(added[0]))) editCell(bound(added[0]));
  }
  function customField() {
    let pages = allPages.filter((p) => seePage(p) && p !== '流转');
    pop(
      '自建字段',
      field('名称 · 2–4 字', oneLine('customName', '', '例如　归家欲')) +
        field('填写提示', memo('ask', '', '今天他有多想早点回家？')) +
        '<div class="row">' +
        field(
          '归属',
          sel(
            'scope',
            [
              ['P', '自身'],
              ['R', '关系'],
              ['T', '三人']
            ],
            'R',
            '归属'
          )
        ) +
        field(
          '板块',
          sel(
            'where',
            pages.map((n) => [n, n]),
            cat,
            '板块'
          )
        ) +
        '</div>' +
        field('类型', sel('kind', Object.entries(types), '+', '类型')) +
        '<div id="order" hidden>' +
        field('阶段顺序', oneLine('levels', '', '例如　未启程 / 途中 / 到家')) +
        '</div>',
      '',
      btn('libraryBack', '', '返回', 'alt') + primary('create', '', '创建并挂载')
    );
    $('#kind').onchange = () => ($('#order').hidden = val('kind') !== '阶');
  }
  function create() {
    let n = val('customName'),
      f = {
        id: newid('z'),
        group: '自建',
        name: n,
        ask: val('ask'),
        scope: val('scope'),
        page: val('where'),
        kind: val('kind'),
        private: val('where') === '私密',
        levels: []
      };
    if (!allPages.includes(f.page) || !labelOk(n) || !f.ask) return fail('请填 2–4 字的名称和填写提示。');
    if (fs().some((g) => !g.deck && (g.name === n || fieldLabel(g) === n))) return fail('已有同名字段。');
    if (!allowed(f) || !safeFor(f)) return fail('请先选好符合条件的对象。');
    if (f.kind === '阶') {
      f.levels = val('levels')
        .split(/[/／]/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (new Set(f.levels).size < 2 || new Set(f.levels).size !== f.levels.length)
        return fail('请填至少两个不同的阶段，以 / 隔开。');
    }
    db.custom.push(f);
    addChosen([f.id]);
  }
  function editCell(x, back = false) {
    let f = current(x);
    if (!x || !safeFor(f) || !viewable(x)) return fail('请先调整视角或遮挡。');
    if (tri(x)) return openHeart(x);
    const part = partOf(f);
    let v =
      f.kind === '阶'
        ? sel('inputValue', [['', '待定'], ...f.levels.map((n) => [n, n])], x.value, '阶段')
        : f.kind === '文'
          ? memo('inputValue', x.value, part ? '按实际情况写当前状态与感受' : '写一句话或一件事')
          : oneLine('inputValue', x.value, '未定', 'type="number" step="1" min="0"' + (f.kind === '+' ? ' max="100"' : ''));
    let clrs =
      '<div class="swatches">' +
      palette
        .map(
          ([c, ic, t], i) =>
            '<label title="' +
            t +
            '" style="--tone:' +
            c +
            '"><input type="radio" name="color" aria-label="' +
            t +
            '" value="' +
            i +
            '" ' +
            (tone(x)[0] === c ? 'checked' : '') +
            '></label>'
        )
        .join('') +
      '</div>';
    let attr =
      section(f) === '黑化'
        ? ''
        : exp(
            '显示名称与所在板块',
            field('显示名 · 2–4 字', oneLine('alias', x.alias, fieldLabel(f))) +
              field('填写提示', memo('guide', x.guide, f.ask)) +
              (section(f) === '私密' || f.deck
                ? ''
                : field(
                    '所在板块',
                    sel(
                      'localPage',
                      allPages.filter((p) => seePage(p) && !['私密', '流转'].includes(p)).map((v) => [v, v]),
                      pg(x),
                      '所在板块'
                    )
                  )) +
              (f.kind === '+' ? clrs : '')
          );
    let undo = x.hist.length
      ? exp(
          '曾经的读数',
          x.hist
            .slice()
            .reverse()
            .map((t) => text(t.value || '待定') + (lens === '全知' ? text(t.why, 'small') : ''))
            .join('') +
            (x.hist.at(-1).link ? text('成对变化可从本次流转记录一起撤回。', 'small') : btn('undo', x.id, '恢复上次填写', 'alt'))
        )
      : '';
    let seeWhy = lens === '全知';
    pop(
      display(x),
      text(guide(x)) +
        text(
          part ? '单独记录身体变化。亲近意愿在「欲念」页填写。' : f.unit ? '按实际读数填写，单位为' + f.unit + '。' : how[f.kind],
          'small'
        ) +
        field(part ? '状态描写' : '当前' + fieldPage(f), v) +
        field(
          part ? '变化缘由' : darkIds.includes(f.id) ? '缘由或心声' : '填写依据',
          memo(
            'because',
            seeWhy ? x.why : '',
            seeWhy ? (part ? '与上次相比，有什么改变？' : '写一件相关的事，或一句心里话。') : '原因已隐藏。改值时可另填。'
          )
        ) +
        '<div class="row">' +
        checkBox('fix', x.lock, '固定读数') +
        checkBox('hide', x.hide, '单独遮住') +
        '</div>' +
        attr +
        undo,
      rel(x),
      (f.deck ? '' : btn('remove', x.id, '卸下', 'danger')) + primary('saveCell', x.id, '保存')
    );
    popped = back;
  }
  function saveCell(x) {
    const f = current(x),
      v = val('inputValue'),
      why = val('because'),
      alias = val('alias');
    if (!validVal(f, v) || $('#inputValue').validity.badInput) return fail('请检查范围和格式。');
    if (alias && alias !== x.alias && !labelOk(alias)) return fail('显示名用 2–4 个字，留空可恢复。');
    let n = why || (x.value !== v && v ? '玩家自填' : x.value === v ? x.why : '');
    if (x.value !== v && v && why === x.why) n = '玩家自填';
    if (x.value !== v || n !== x.why) {
      x.hist.push({ value: x.value, why: x.why });
      delete x.liveAxis;
    }
    let prev = pg(x);
    x.value = v;
    x.why = n;
    x.hide = $('#hide').checked;
    x.lock = $('#fix').checked;
    if ($('#alias')) {
      x.alias = alias;
      x.guide = val('guide');
    }
    if ($('#localPage') && val('localPage')) x.loc = val('localPage');
    let color = $('input[name="color"]:checked');
    if (color) x.color = +color.value;
    if (transient === x) transient = null;
    if (!popped && !f.deck && pg(x) !== prev) {
      page = pg(x);
      split = '全部';
    }
    done('已记入草稿');
  }
  function managed() {
    return now().filter((x) => (currentDeck() ? current(x).deck === page : !current(x).deck && allowedRow(x)));
  }
  function manage(scrollTop = 0) {
    let list = managed(),
      ids = pins(),
      deck = currentDeck();
    let html = list
      .map((x, i) => {
        let f = current(x),
          clip = x.hide ? '已遮住' : x.on ? '' : '已暂停',
          pinned = ids.includes(x.id);
        let tools =
          B('veil', x.id, x.hide ? '取消遮挡' : '单独遮住', I(x.hide ? 'closed' : 'eye', 16), 'flat') +
          B('toggle', x.id, x.on ? '暂停' : '启用', I(x.on ? 'ok' : 'plus', 16), 'flat' + (x.on ? ' is' : ''));
        if (!deck)
          tools =
            icon('up', x.id, '移到上方', 'up', 'flat') +
            icon('down', x.id, '移到下方', 'down', 'flat') +
            (['+', '次'].includes(f.kind)
              ? icon('pin', x.id, pinned ? '取消钉住' : '钉到收起栏', 'pin', pinned ? 'flat is' : 'flat')
              : '') +
            tools;
        return (
          '<div class="manageRow">' +
          B(
            'inspect',
            x.id,
            display(x),
            H(display(x)) +
              text((deck ? deck.name : pg(x)) + ' · ' + (clip || fieldPage(f)) + (x.lock ? ' · 固定' : ''), 'small'),
            'title'
          ) +
          tools +
          '</div>'
        );
      })
      .join('');
    pop(
      '整理字段',
      html || text('这组还没有字段。'),
      deck
        ? '点击眼睛遮住一格，点对勾暂停。'
        : name(owner) + (dest ? ' → ' + name(dest) : '') + '　·　同类按顺序排。点图钉常显两项，点眼睛遮住，点对勾暂停。',
      deck ? btn('dropDeck', '', '卸下本表', 'danger') : btn('options', '', '板块设置', 'alt')
    );
    let act = $('#dlg .act');
    act.insertAdjacentHTML('beforeend', primary('finish', '', '完成'));
    $('#scroll').scrollTop = scrollTop;
  }
  function control(a, x) {
    let ids = pins();
    if (a === 'toggle') x.on = !x.on;
    if (a === 'veil') x.hide = !x.hide;
    if (a === 'pin') {
      if (!x.on || x.hide) return fail('请先启用并取消遮挡。');
      bookmark[groupKey()] = ids.includes(x.id) ? ids.filter((k) => k !== x.id) : [...ids.slice(-1), x.id];
    }
    if (['up', 'down'].includes(a)) {
      let s = managed(),
        i = s.indexOf(x);
      let y = s[i + (a === 'up' ? -1 : 1)];
      if (!y) return;
      let m = db.list.indexOf(x),
        n = db.list.indexOf(y);
      [db.list[m], db.list[n]] = [db.list[n], db.list[m]];
    }
    render();
    manage($('#scroll').scrollTop);
  }

  // The world has a single profile per theme and one sheet per actor. Reading
  // another profile or opening a relationship must never create persistent rows.
  const themeOf = (f) => (f.deck || ['前世', '攻略', '自建'].includes(section(f)) ? 'gift' : 'heart');
  const isOn = (p) => enabled(p, profile, except);
  const firstPage = () => (gift ? 'shelf' : options.find(seePage) || '感情');
  const barTabs = (ns) => ns.map((n) => btn('page', n, n === 'shelf' ? '设定册' : n, page === n ? 'is' : '')).join('');
  function navigation() {
    if (gift) {
      if (!currentDeck() && !seePage(page)) page = 'shelf';
      return '<nav>' + barTabs(['shelf', ...pages.gift]) + '</nav>';
    }
    if (!seePage(page)) page = firstPage();
    const ns = ['感情', '心理', '黑化', '生理', '事业', '流转', '私密'].filter(seePage);
    return (
      '<nav class="cols' +
      ns.length +
      '">' +
      barTabs(ns) +
      '</nav>' +
      (['生理', '心理'].includes(page)
        ? '<div class="subTabs">' +
          ['全部', '数值', '状态'].map((n) => btn('split', n, n, n === split ? 'is' : '')).join('') +
          '</div>'
        : '')
    );
  }
  function shelf() {
    const card = ([k, n, t, sub, ic, hue]) =>
      B(
        'page',
        k,
        n,
        I(ic, 21) +
          '<span><b>' +
          H(n) +
          '</b>' +
          text(t, 'small') +
          '</span>' +
          (filledDeck(cards17[k]) ? text('已挂', 'em') : I('right', 16)),
        'giftTile',
        'style="--paper:' + hue + '"'
      );
    return (
      '<div class="giftBook"><h2>随身奇遇</h2><div class="tileGrid">' +
      extra.slice(0, 2).concat(extra.slice(3, 5)).map(card).join('') +
      '</div><h2>无限流 · 同一关的四种身份</h2><div class="tileGrid">' +
      [extra[2], ...extra.slice(5)].map(card).join('') +
      '</div>' +
      text('先看独立样例，再给此人挂空表。前世、攻略与自建设定可逐项选装。', 'small') +
      '</div>'
    );
  }
  function noRoster() {
    const empty = !db.people.length;
    return (
      '<div class="no">' +
      I(gift ? 'star' : 'heart', 32) +
      text(empty ? '还没有可见的人物档案' : '给谁开启' + themes[theme] + '？', 'h2') +
      text(
        empty
          ? '在世界图鉴建立人物或绑定主控后，回来选择对象。'
          : gift
            ? '单独给角色挂一个秘密，或让关注名单里的角色共用一套设定。'
            : '可以自动跟随关注名单，也可以只选一两个人。',
        'small'
      ) +
      btn('range', '', empty ? '设置启用规则' : '选择人物', 'add') +
      '</div>'
    );
  }
  function refreshBar() {
    const count = party().length;
    $('.toolbar').innerHTML =
      btn('range', '', '启用范围 · ' + count, 'alt') +
      btn('schemes', '', usesLocal() ? '本局方案' : '通用方案', 'alt') +
      primary('saveWorld', '', dirty() ? '保存修改' : '保存本世界');
    changed();
  }
  function roster() {
    pop(
      '启用范围',
      checkBox('lead', profile.lead, '主控') +
        checkBox('focus', profile.focus, '跟随关注角色') +
        text('关注名单来自世界总览。勾选框显示最终开关，手动改过的人优先。停用会收起读数，重新启用即可找回。', 'small') +
        oneLine('searchRoster', '', '查找人物') +
        '<div id="peopleList"></div>',
      themes[theme] + ' · ' + store.scope.worldName,
      btn('defaults', '', '全部跟随范围', 'alt') + primary('applyRange', '', '应用范围')
    );
    const overrides = { ...except };
    const draw = () => {
      const q = val('searchRoster').toLowerCase(),
        choice = { lead: $('#lead').checked, focus: $('#focus').checked };
      $('#peopleList').innerHTML = db.people
        .filter((p) => p.name.toLowerCase().includes(q))
        .map((p) => {
          const ex = Object.hasOwn(overrides, p.id);
          return (
            '<div class="person">' +
            checkBox('who' + p.id, enabled(p, choice, overrides), optionName(p)) +
            text((p.lead ? '主控' : p.focus ? '关注' : '人物') + (ex ? ' · 单独' : ''), 'small') +
            (ex ? '<button class="flat" data-reset="' + p.id + '">跟随</button>' : '') +
            '</div>'
          );
        })
        .join('');
    };
    $('#lead').onchange = $('#focus').onchange = $('#searchRoster').oninput = draw;
    $('#peopleList').onchange = (e) => {
      const k = e.target.id.slice(3);
      if (!byId(db.people, k)) return;
      overrides[k] = e.target.checked;
      draw();
    };
    $('#peopleList').onclick = (e) => {
      const id = e.target.dataset.reset;
      if (id) {
        delete overrides[id];
        draw();
      }
    };
    $('#dlg [data-a="defaults"]').onclick = () => {
      for (const p of db.people) delete overrides[p.id];
      draw();
    };
    $('#dlg [data-a="applyRange"]').onclick = () => {
      profile.lead = $('#lead').checked;
      profile.focus = $('#focus').checked;
      except = overrides;
      if (!own() || !isOn(own())) selectFirst();
      done('已应用到当前草稿');
    };
    draw();
  }
  function selectFirst() {
    owner = party()[0]?.id || '';
    dest = '';
    other = '';
    if (!owner) return;
    dest = own().lead
      ? store.scope.interaction || db.people.find((p) => p.focus && !p.lead)?.id
      : db.people.find((p) => p.lead)?.id;
    fix();
    activate();
    page = firstPage();
    opened.clear();
    split = '全部';
  }
  function moreMenu() {
    pop(
      '状态栏设置',
      row('range', '', '启用范围', '主控、关注名单与单人例外', 'man') +
        row('schemes', '', '方案与模板', '通用、当前世界及自定义配方', 'stack') +
        (gift
          ? row('page', 'shelf', '设定册', '八种身份与视角', 'star')
          : row('modules', '', '板块与分级', adult ? '已开启 NSFW 选项' : '私密页关闭', 'stack')) +
        row('backup', '', '导入与导出', '只传字段配方，不含读数与历史', 'disk') +
        row('refresh', '', '重读存档', '重新读取人物、范围和关系数值。', 'load')
    );
  }
  function modules() {
    pop(
      '板块与分级',
      text('普通板块') +
        ['感情', '心理', '黑化', '生理', '事业'].map((n) => checkBox('mod' + n, options.includes(n), n)).join('') +
        text('关闭板块只隐藏显示。', 'small') +
        '<h3>私密页</h3>' +
        checkBox('ns', adult, '启用 NSFW 字段') +
        text(
          '仅当前世界有效，只显示档案年龄已满 18 岁的人物。关联字段还需对象年龄明确。关闭时从搜索、折叠栏和导出的配方中隐藏。',
          'small'
        ),
      '',
      primary('saveMods', '', '保存设置')
    );
  }
  function schemes() {
    const can = own() && isOn(own());
    const saved = profile.templates
      .map(({ label, layout }, i) =>
        !layout.items.some((item) => !safeFor(get(item.fid) || byId(layout.custom, item.fid)))
          ? '<div class="person">' +
            B('applyTemplate', i, label, H(label) + text('补齐 ' + layout.items.length + ' 项', 'small'), 'option') +
            icon('deleteTemplate', i, '移除模板', 'x', 'flat') +
            '</div>'
          : ''
      )
      .join('');
    pop(
      '方案与模板',
      row('range', '', '启用范围', '可单独给每人勾选。', 'man') +
        (can
          ? row('storeTemplate', '', '另存为模板', '保存这个方向的字段、别名、写法、视角及顺序。', 'plus') +
            row('uniform', '', '本世界统一套用', '按当前人物的版式补齐已启用的人，保留各自读数。', 'stack')
          : '') +
        row('setCommon', '', '存为通用', '新世界跟随这套范围、视角、字段和模板。', 'star') +
        (!usesLocal() ? row('freeze', '', '只存当前世界', '复制当前规则，之后不跟随通用方案的修改。', 'disk') : '') +
        row('inherit', '', '跟随通用', '恢复通用范围和模板，保留本世界单人例外与读数。', 'load') +
        (saved ? '<h3>我的模板</h3>' + saved : '') +
        row('backup', '', '导入与导出', '分享当前方向的空表配方。', 'disk') +
        row('refresh', '', '放弃草稿并重读', '恢复两套上次保存的内容。', 'load'),
      themes[theme] + ' · ' + (usesLocal() ? '当前世界自定' : '跟随通用') + '。展示用的实际心意与猜测只保存在本世界。'
    );
  }
  function actualLayout() {
    const rows = now().filter((x) => themeOf(current(x)) === theme && safeFor(current(x), x.o, x.d, x.c));
    const local = rows.map(current).filter((f) => f.group === '自建' && !f.deck && !localFields.some((b) => b.id === f.id));
    return layoutOf({ rows, custom: local, route: !gift ? db.routes18[dKey()] : undefined, pins: pins() });
  }
  function storeTemplate() {
    pop(
      '另存模板',
      field('模板名', oneLine('recipeName', '', '例如　宿敌重逢')) + text('带走字段与写法，保留每个人自己的读数。', 'small'),
      '',
      primary('keepTemplate', '', '保存到本世界草稿')
    );
  }
  function keepTemplate() {
    const label = val('recipeName');
    if (!label || profile.templates.some((t) => t.label === label)) return fail('请填写未使用过的模板名。');
    const layout = actualLayout();
    if (!layout.items.length) return fail('请先挂载字段。');
    profile.templates.push({ label, layout });
    done('已存入本世界草稿');
  }
  function backup() {
    pop(
      '分享字段配方',
      row('export', '', '导出当前配方', '包含自建字段、写法与链条顺序。请先检查自填文字。', 'disk') +
        field('导入配方', '<input id="load" type="file" accept="application/json,.json">') +
        '<div id="review"></div>',
      '只在当前人物和关系方向补空格。人物资料、实际读数及历史随本世界保存。'
    );
  }
  function exportRecipe() {
    if (!own()) return fail('请先启用人物。');
    const layout = actualLayout();
    if (!layout.items.length) return fail('还未挂载字段。');
    const a = host.ownerDocument.createElement('a'),
      file = { type: 'tisya.status-layout/1', theme, layout };
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    a.download = '缇斯亚_' + themes[theme] + '_配方.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    done('已导出配方');
  }
  const validate = (layout) => checkLayout(theme, layout, get, themeOf, darkIds);
  async function importRecipe(el) {
    const file = el.files[0];
    if (!file) return;
    sent = null;
    $('#review').innerHTML = '';
    try {
      const r = JSON.parse(await file.text());
      if (!el.isConnected || file !== el.files[0]) return;
      if (r.type !== 'tisya.status-layout/1' || r.theme !== theme || !own()) throw Error();
      const layout = validate(r.layout);
      const fields = layout.items.map((i) => get(i.fid) || byId(layout.custom, i.fid));
      if (fields.some((f) => !safeFor(f) || !allowed(f))) throw Error();
      sent = layout;
      $('#review').innerHTML = text(fields.map(fieldLabel).join(' · ')) + primary('accept', '', '确认补齐');
    } catch {
      if (el.isConnected && file === el.files[0]) $('#review').innerHTML = text('配方、人物、分级或主题不匹配，未更改。');
    }
  }
  function useTemplate(layout) {
    if (!own()) return fail('请先在启用范围中选择人物。');
    applyLayout(validate(layout), false);
    done('已给当前人物补齐可用字段');
  }
  function worldUniform(sync) {
    const layout = validate(actualLayout());
    if (!layout.items.length) return fail('请先挂载字段。');
    profile.layout = layout;
    const previous = [owner, dest, other];
    for (const p of party()) {
      owner = p.id;
      dest = owner === previous[0] ? previous[1] : p.lead ? store.scope.interaction : db.people.find((r) => r.lead)?.id;
      other = owner === previous[0] ? previous[2] : '';
      fix();
      activate();
      applyLayout(layout, false, sync);
      track();
    }
    [owner, dest, other] = previous;
    forceProfile = true;
    done('已给启用人物补齐字段。保存后生效。');
  }
  function publicPlan() {
    const layout = own() ? actualLayout() : profile.layout;
    const strip = (r) => {
      const items = r.items.filter((i) => {
        const f = get(i.fid) || byId(r.custom, i.fid);
        return f && section(f) !== '私密';
      });
      return {
        ...r,
        items,
        custom: r.custom.filter((f) => items.some((i) => i.fid === f.id)),
        pins: r.pins?.filter((id) => items.some((i) => i.fid === id))
      };
    };
    return JSON.parse(
      JSON.stringify({
        ...profile,
        layout: strip(layout),
        templates: profile.templates
          .map((t) => ({ label: t.label, layout: strip(t.layout) }))
          .filter((t) => t.layout.items.length)
      })
    );
  }
  function reviewCommon() {
    const p = publicPlan();
    pop(
      '存为通用',
      text('会更新其他世界跟随的版式与启用规则。私密项、单人开关、人物资料、读数和历史留在本世界。') +
        text('自建标签、填写提示和模板名会跨世界，请检查有没有专名。', 'small') +
        text('主控 ' + (p.lead ? '开启' : '关闭') + '　关注 ' + (p.focus ? '开启' : '关闭') + '　' + p.lens) +
        text(p.pages.join(' · '), 'small') +
        [p.layout, ...p.templates.map((t) => t.layout)]
          .map((layout, index) =>
            exp(
              index ? p.templates[index - 1].label : '默认字段 · ' + layout.items.length,
              layout.items
                .map((i) => {
                  const f = get(i.fid) || byId(layout.custom, i.fid);
                  return text(
                    (i.alias || f.name) + (i.guide ? ' · ' + i.guide : '') + (byId(layout.custom, f.id) ? ' · ' + f.ask : '')
                  );
                })
                .join('')
            )
          )
          .join(''),
      '当前主题 · ' + themes[theme],
      btn('close', '', '取消', 'alt') + primary('confirmGlobal', '', '保存通用')
    );
  }
  function applyLayout(layout, initial, sync = false) {
    const ordered = [];
    for (const f of layout.custom)
      if (!get(f.id))
        db.custom.push({
          id: f.id,
          group: '自建',
          name: f.name,
          ask: f.ask,
          scope: f.scope,
          page: f.page,
          kind: f.kind,
          levels: [...f.levels],
          private: f.private
        });
    for (const item of layout.items) {
      const f = get(item.fid);
      if (!f || !allowed(f) || !safeFor(f) || (!sync && bound(f))) continue;
      const key = f.scope === 'P' ? owner : f.scope === 'R' ? dKey() : groupKey();
      if (initial && visited.has(key)) continue;
      const previous = bound(f);
      hook(f);
      const x = bound(f);
      if (sync) ordered.push(x);
      const props = previous ? ['alias', 'guide', 'loc', 'color'] : ['alias', 'guide', 'hide', 'on', 'loc', 'color', 'lock'];
      for (const k of props) {
        if (item[k] != null) x[k] = item[k];
        else if (previous) delete x[k];
      }
    }
    if (sync) {
      const targets = new Set(ordered);
      let i = 0;
      db.list = db.list.map((row) => (targets.has(row) ? ordered[i++] : row));
    }
    if (layout.route && dest && (sync || !db.routes18[dKey()]) && (!initial || !visited.has(dKey())))
      db.routes18[dKey()] = layout.route.slice();
    if (layout.pins && (sync || !bookmark[groupKey()]))
      bookmark[groupKey()] = layout.pins.map((fid) => bound(get(fid))?.id).filter(Boolean);
  }

  function pageSet(n) {
    page = n;
    recent[owner] = n;
    split = '全部';
    opened.clear();
    done();
  }
  function act(a, v) {
    let x = byId(db.list, v),
      f = get(v),
      z = currentDeck();
    switch (a) {
      case 'range':
        return roster();
      case 'schemes':
        return schemes();
      case 'saveWorld':
        return save();
      case 'storeTemplate':
        return storeTemplate();
      case 'keepTemplate':
        return keepTemplate();
      case 'applyTemplate':
        return useTemplate(profile.templates[+v].layout);
      case 'deleteTemplate':
        profile.templates.splice(+v, 1);
        schemes();
        refreshBar();
        return;
      case 'setCommon':
        return reviewCommon();
      case 'uniform':
        return pop(
          '统一套用给 ' + party().length + ' 人',
          text('每人按各自的默认关系方向补齐字段。当前人物按眼前的方向。') +
            text(
              '勾选后，同名字段也会对齐别名、写法、配色、页签和顺序，沿用本套的图钉与黑化链条。原有读数、历史和单独遮住的格子会保留。',
              'small'
            ) +
            checkBox('syncStyle', true, '同时统一版式'),
          '同一主题下，新加入的人也会跟随这套字段。',
          btn('close', '', '取消', 'alt') + primary('confirmUniform', '', '应用到草稿')
        );
      case 'confirmUniform':
        return worldUniform($('#syncStyle').checked);
      case 'confirmGlobal':
        return save(theme);
      case 'freeze':
        forceProfile = true;
        return done('已独立为本世界草稿，保存后生效');
      case 'inherit': {
        profile = structuredClone(common);
        forceProfile = false;
        follow = true;
        applyProfile();
        if (!own() || !isOn(own())) selectFirst();
        else applyLayout(profile.layout, false);
        page = firstPage();
        return done('已跟随通用，保存到本世界后生效');
      }
      case 'backup':
        return backup();
      case 'export':
        return exportRecipe();
      case 'accept':
        if (sent) useTemplate(sent);
        return;
      case 'refresh':
        if (!dirty() || confirm('重读会丢弃两套未保存的草稿，继续吗？')) {
          dismiss();
          return refresh();
        }
        return;

      case 'page':
        return pageSet(v);
      case 'priv':
        priv = v;
        opened.clear();
        return render();
      case 'bucket':
        filter18 = v;
        return hits();
      case 'tri':
        return openHeart(bound(get('f029')), +v);
      case 'saveTri':
        return saveThree(x);
      case 'undoTri':
        return backThree(x);
      case 'route':
        return routeForm();
      case 'track':
      case 'dUp':
      case 'dDown':
      case 'dRemove':
      case 'dAdd':
        return setRoute(a, v);
      case 'bindDark':
        return keepRoute();
      case 'dEdit':
        return openNode(v);

      case 'special':
        return pageSet('shelf');
      case 'cam': {
        if (!db.links17 || typeof db.links17 !== 'object') db.links17 = {};
        db.links17[owner + '_' + page] = { host: !!+v };
        render();
        return;
      }
      case 'takeDeck':
        if (!filledDeck(z)) return addDeck(z);
        return;
      case 'dropDeck':
        if (confirm('卸下本人的整张专页和页内读数？')) {
          db.list = db.list.filter((i) => i.o !== owner || current(i).deck !== page);
          done('已卸下专页');
        }
        return;
      case 'split':
        split = v;
        opened.clear();
        return render();
      case 'lens':
        return askLens();
      case 'chooseLens':
        return toggleReveal(v);
      case 'fold':
        fold = !fold;
        return render();
      case 'people':
        return people();
      case 'choose':
        return jump(v);
      case 'move': {
        let ps = party(),
          ix = ps.findIndex((t) => t.id === owner);
        return jump(ps[(ix + ps.length + Number(v)) % ps.length].id);
      }
      case 'target':
        return target();
      case 'swap':
        if (!dest) return;
        if (!isOn(byId(db.people, dest)))
          return pop(
            '开启反向状态栏',
            text('还没给「' + name(dest) + '」启用这个主题。要为这个人单独开启，看看另一个方向吗？'),
            '各人的心意和猜测分开保存。',
            btn('close', '', '留在这里', 'alt') + primary('enableReverse', '', '开启并反看')
          );
        return jump(dest, owner, other);
      case 'enableReverse':
        except[dest] = true;
        return jump(dest, owner, other);
      case 'applyTarget':
        return jump(owner, val('dest'), val('third'));
      case 'more':
        opened.has(v) ? opened.delete(v) : opened.add(v);
        return render();
      case 'close':
      case 'finish':
        return done();
      case 'options':
        return moreMenu();
      case 'modules':
        return modules();
      case 'saveMods': {
        let p = ['感情', '心理', '黑化', '生理', '事业'].filter((k) => $('#mod' + k).checked);
        if (!p.some((k) => k !== '黑化')) return fail('请至少保留感情、心理、生理、事业中的一页。');
        adult = $('#ns').checked;
        options = [...p, '流转', ...(adult ? ['私密'] : [])];
        profile.pages = options.filter((p) => p !== '私密');
        return done();
      }
      case 'library':
        return library();
      case 'libraryBack':
        return library(false);
      case 'kits':
        return kitSelect();
      case 'kit':
        return addChosen(new Set([...queue, ...kits[+v][1]]));
      case 'install':
        return addChosen([...queue]);
      case 'custom':
        return customField();
      case 'create':
        return create();
      case 'edit':
        return editCell(x);
      case 'inspect':
        if (!viewable(x)) return fail('这一格已遮住，请先调整视角或点击眼睛。');
        return editCell(x);
      case 'saveCell':
        return saveCell(x);
      case 'remove':
        if (confirm('卸下「' + display(x) + '」和本格历史？')) {
          db.list = db.list.filter((item) => item !== x);
          done('已卸下');
        }
        return;
      case 'undo':
        if (x.hist.length && !x.hist.at(-1).link) {
          let h = x.hist.pop();
          x.value = h.value;
          x.why = h.why;
          done('已恢复');
        }
        return;
      case 'veil':
      case 'toggle':
      case 'pin':
      case 'up':
      case 'down':
        return control(a, x);
      case 'manage':
        if (currentDeck() && !filledDeck(currentDeck())) return pageSet('shelf');
        return manage();
      case 'roads':
        return paths();
      case 'path':
        return pickRoad(roads[+v]);
      case 'reverse':
        [from, to] = [to, from];
        return render();
      case 'way':
        way = v;
        return render();
      case 'applyFlow':
        return proposal();
      case 'commit':
        return commitPair();
      case 'recent':
        return historyFlow();
      case 'backFlow':
        return backFlow(v);
      case 'preFill': {
        if (!bound(f)) {
          hook(f);
          transient = bound(f);
        }
        return editCell(bound(f), true);
      }
    }
  }
  document.addEventListener('click', (e) => {
    if (e.target === $('#dlg')) {
      let b = e.target.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dismiss();
      return;
    }
    let el = e.target.closest('button[data-a]');
    if (el && !el.disabled && !busyNow()) act(el.dataset.a, el.dataset.v);
  });
  $('#dlg').addEventListener('cancel', (e) => {
    e.preventDefault();
    dismiss();
  });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'qty') return;
    qty = Number(e.target.value);
    const { a, b, left, right } = calc();
    $a('.dial').forEach((el, i) => {
      let x = i ? b : a,
        n = i ? right : left;
      el.querySelector('small').textContent = x.v === n ? '不变' : '→ ' + n;
      el.querySelector('.next').setAttribute('stroke-dasharray', n + ' 100');
    });
    $('.slider b').textContent = qty;
  });
  document.addEventListener('change', async (e) => {
    let el = e.target,
      k = el.id,
      v = el.value;
    if (el.dataset.pick) {
      let id = el.dataset.pick;
      el.checked ? queue.add(id) : queue.delete(id);
      pickCount();
      return;
    }
    if (k === 'pathFrom' || k === 'pathTo') {
      if (k === 'pathFrom') {
        if (v === to) to = from;
        from = v;
      } else {
        if (v === from) from = to;
        to = v;
      }
      qty = 12;
      render();
      return;
    }
    if (k === 'load') return importRecipe(el);
  });

  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const loaded = new Set(),
    visited = new Set(),
    baseline = new Map(),
    touched = new Set();
  const local = store.read('world', theme) || {};
  let common = store.read('global', theme) || defaults(theme);
  let profile = structuredClone(local.profile || common),
    except = local.except || {},
    follow = !local.profile,
    forceProfile = false;
  let baseConfig;
  adult = !gift && local.adult === true;
  const usesLocal = () => forceProfile || !follow || !eq(profile, common);
  const config = () => ({ version: 1, profile: usesLocal() ? profile : null, except, adult });
  const filterKeys = (obj, k) => Object.fromEntries(Object.entries(obj).filter(([key]) => key.startsWith(k)));
  function recordFor(o) {
    const items = db.list
      .filter((x) => x.o === o)
      .map((x) => {
        if (x.liveAxis == null) return x;
        const { liveAxis, ...saved } = x;
        if (!x.lock && liveAxis === x.value) {
          saved.why = '';
          saved.value = '';
        }
        return saved;
      });
    return {
      version: 1,
      items,
      custom: db.custom.filter((f) => !f.deck && !localFields.some((a) => a.id === f.id) && items.some((x) => x.fid === f.id)),
      visited: [...visited].filter((k) => k === o || k.startsWith(o + '.')),
      routes: filterKeys(db.routes18, o + '.'),
      pins: filterKeys(bookmark, o + '.'),
      views: filterKeys(db.links17, o + '_'),
      history: trail.filter((t) => t.o === o)
    };
  }
  function track() {
    if (!owner || !loaded.has(owner) || transient) return;
    const current = JSON.stringify(recordFor(owner));
    if (baseline.get(owner) !== current) touched.add(owner);
    else touched.delete(owner);
  }
  function loadPerson(o) {
    if (loaded.has(o)) return;
    const s = store.read('world', theme, o);
    if (s) {
      for (const f of s.custom) if (!get(f.id)) db.custom.push(f);
      for (const x of s.items) {
        const f = get(x.fid);
        if (
          !f ||
          !ok(f) ||
          x.o !== o ||
          x.id !== key(x.fid, o, x.d, x.c) ||
          !validVal(f, x.value) ||
          !Array.isArray(x.hist) ||
          (x.color != null && !palette[x.color]) ||
          (x.readings && (!tri(x) || !Array.isArray(x.readings) || x.readings.length !== 3))
        )
          throw Error('人物记录与主题不匹配。');
        db.list.push(x);
      }
      for (const [k, chain] of Object.entries(s.routes)) {
        if (!k.startsWith(o + '.') || !chain.length || !chain.every((id) => darkIds.includes(id))) throw Error('链条不匹配。');
        db.routes18[k] = chain;
      }
      Object.assign(bookmark, s.pins);
      Object.assign(db.links17, s.views);
      trail.push(...s.history);
      for (const key of s.visited) visited.add(key);
    }
    loaded.add(o);
  }
  function activate() {
    if (!owner) return;
    loadPerson(owner);
    const fresh = !baseline.has(owner),
      wasDirty = touched.has(owner);
    applyLayout(profile.layout, true);
    visited.add(owner);
    if (dest) visited.add(dKey());
    if (other) visited.add(groupKey());
    for (const x of now()) {
      const f = current(x);
      if (x.value !== '' || x.lock || x.hist.length || !x.on || x.hide) continue;
      const n = archiveAxis(store.scope.axes, x, f);
      if (n != null) {
        x.value = n;
        x.liveAxis = n;
        x.why = '来自本世界同方向的关系记录。手动修改后使用本栏读数。';
      }
    }
    if (fresh || !wasDirty) baseline.set(owner, JSON.stringify(recordFor(owner)));
    if (!gift) resetPair();
  }
  function applyProfile() {
    lens = profile.lens;
    options = profile.pages.filter((k) => pages[theme].includes(k));
    if (adult) options.push('私密');
    if (!options.length) throw Error('请检查板块选择。');
  }
  function entries() {
    track();
    const data = [];
    if (baseConfig !== JSON.stringify(config())) data.push([theme, '', config()]);
    for (const o of touched) data.push([theme, o, recordFor(o)]);
    return data;
  }
  function checkpoint() {
    baseConfig = JSON.stringify(config());
    for (const o of touched) baseline.set(o, JSON.stringify(recordFor(o)));
    touched.clear();
  }
  function globalSaved(p) {
    const inherited = !usesLocal();
    common = structuredClone(p);
    if (inherited) {
      profile = structuredClone(p);
      applyProfile();
    }
    done('已更新通用方案。人物开关与内容请另存当前世界。');
  }
  attach(db);
  if (gift) for (const z of Object.values(cards17)) db.custom.push(...specialFields(z));
  for (const p of [profile, common]) {
    validate(p.layout);
    for (const t of p.templates) validate(t.layout);
  }
  applyProfile();
  selectFirst();
  checkpoint();
  render();
  $('#dlg').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') e.stopPropagation();
  });
  return {
    entries,
    checkpoint,
    globalSaved,
    publicPlan,
    showError: (t) => ($('#dlg').open ? fail(t) : toast(t)),
    notify: toast,
    dirty() {
      track();
      return touched.size > 0 || baseConfig !== JSON.stringify(config());
    },
    dispose() {
      dismiss();
      clearTimeout(toast.j);
      host.remove();
    },
    render,
    redraw: refreshBar
  };
}
