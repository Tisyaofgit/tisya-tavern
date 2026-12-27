export function weave(template, dict) {
  let empty = false;
  const line = template.replace(/{{([^{}]+)}}/g, (_, k) => {
    const v = Object.hasOwn(dict, k) && dict[k] != null ? String(dict[k]).trim() : '';
    if (!v) empty = true;
    return v;
  });
  return empty ? '' : line.trim();
}
const act = '有些事，搁昨天连问都不用问。今天轮到他开口、让步、托人办事，哪一步还顺手，哪一步忽然费劲了？挑合他性子的一处落笔。也容他照旧，别为填表安排波折。';
const scores = '数值写事后读数，0–100 整数。0 无，25 初现，50 与 100 见各格，75 已明显左右取舍。可取中间值。空白是未知，初次有实据就能定数。已有旧值，拿本人先前的做法跟眼下比。分寸变了，交出相称的新数，别只写评语。先分清眼下的痛和长久的情分。事情真改了他往后的打算，数值也该跟得上。';
const weigh = '看清是谁付了代价，又是谁改了主意。有前因也有反应，段号引到本人做选择的地方。疑心看还有哪件事要查，戒备看他从此防了哪一手，信任看他还敢托付什么。仍肯护着一个人，也可能再不肯把事交给他。一句赌气的话和他最后肯付的代价若拧着，分别落在有根据的格里。别从一种情绪推满一排。反证已到跟前，别把一闪而过的念头记作定局。';
const chapter = '先认组头下那一件事，再挑能作证的原句。引文里要留住认得出这件事的字眼。问话摘原问，交接看谁把什么给了谁，去向看要去哪儿，办成没有看答复或结果。只对得上人名、只写神色、只说了半句话，省去。两组都用得上同一句，就照实同引，别给每组硬凑一句。';
const evidenceHints = [
 '1 当场进度　只填「碰面／原文」「应验／原文」「走岔／原文」「错过／原文」。人、物、问话、时地、意向出现，只算碰面。线索写明了要等的结果，且确已办成、走向别处或再也赶不上，才结章。',
 '2 机缘进度　只填「开启／原文」「取得／原文」「旁落／原文」「关闭／原文」。原句里须看得出机会确实来了、落到谁手里或已来不及。线索没提什么可争取，或人还在打听、预备、等信，省去这行。',
 '3 人物凭据　只摘本人亲见亲闻、足以让他重新认识对方的一句话或一个动作。无关的景物、他人的心声、单纯重复进度的句子，省去。'
];

const scored = (x) => x.f.kind === '+' && !x.f.unit;

// Keep the full field hint in the group's digest. Only the outbound copy
// shares the repeated units and writing instructions across rows.
function compact(x) {
  const suffix = scale(x.f);
  if (!x.hint.endsWith(suffix)) return x.hint;
  const question = x.hint.slice(0, -suffix.length).trimEnd();
  if (x.f.kind === '文') return question;
  return scored(x) ? question + ' ' + scale(x.f, true) : x.hint;
}

export function narration(groups, tag = 'cells') {
  const facts = [], write = [];
  const hearts = groups.filter((g) => g.kind === 'heart').flatMap((g) => g.fill);
  const ties = hearts.some((x) => scored(x) && x.f.scope !== 'P');
  const chapters = groups.filter((g) => g.kind === 'chapter' && g.fill.length);
  const header = [fill.replace('<cells>', '<' + tag + '>')];
  if (hearts.length) {
    header.push('各怀心事　只记第一人。若列出第三人，辨清他在意谁跟谁的事。文字写一件具体事或一句原话，分清本人所见、听说和认定。');
    if (hearts.some(scored)) header.push(scores);
    if (ties) header.push(weigh);
  }
  for (const g of groups) {
    if (g.kind === 'chapter') continue;
    if (g.lines.length) facts.push([g.name, ...g.lines].join('\n'));
    if (!g.fill.length) continue;
    const heart = g.kind === 'heart';
    write.push([
      g.name + '　' + (heart ? '各怀心事' : '本篇续记'),
      '【奇' + g.code + '】',
      ...g.fill.map((x) => x.n + ' ' + x.name + '　' + (heart ? compact(x) : x.hint))
    ].join('\n'));
  }
  if (chapters.length) {
    const used = new Set(chapters.flatMap((g) => g.fill.map((x) => x.n)));
    write.push([
      chapter, '只摘正文同一段连续原文，不改一字。留足能看懂这件事的上下文。',
      ...evidenceHints.filter((_, i) => used.has(i + 1))
    ].join('\n'));
    for (const g of chapters) {
      const rows = g.fill.map(({ n, name }) => {
        let note = '此事让他对谁改了看法？';
        if (n === 1) note = g.lines[0];
        if (n === 2) note = g.opened ? '只看这件事，已开启，不再填开启' : '只看这件事有无确切得失';
        return n + ' ' + name + '　' + note;
      });
      write.push([g.name, '【奇' + g.code + '】', ...rows].join('\n'));
    }
  }
  return [
    facts.length || ties ? [scene, ...(ties ? [act] : []), ...facts].join('\n\n') : '',
    write.length ? [header.join('\n'), ...write].join('\n\n') : ''
  ].filter(Boolean).map((content) => ({ role: 'system', content }));
}

const marks = {
  好感度: '愿多留片刻/有代价也想再见',
  友情: '先报喜/有难也敢相托',
  爱慕: '想试着相恋/为共同生活改计划',
  亲密度: '省下客套/狼狈时也不必遮掩',
  信任度: '托付小事/敢把退路交出去',
  敬意: '愿听意见/意见相左仍敬重',
  安心感: '稍能松弛/遇险也睡得稳',
  被爱感: '偶尔确信/分开也信自己被爱',
  恃宠度: '试着讨一点/认定闯祸也有人接',
  被需要感: '觉得能帮忙/认定对方少不了自己',
  可替代感: '担心失位/认定随时会被替掉',
  讨好欲: '投其所好/委屈自己换认可',
  偏心度: '同等条件先选对方/甘愿自己吃亏',
  纵容度: '放宽一次/屡次改规矩',
  护短程度: '替人分辩/明知理亏也先护',
  依赖度: '碰事先问/自己能做也想靠他',
  心动值: '一瞬分神/难以维持平常',
  告白勇气: '试探口风/能承受拒绝仍想明说',
  公开意愿: '愿让熟人知道/能承受公开代价',
  长远打算: '下次也算上对方/重大去留一起筹划',
  余情: '触景又想起/决定仍绕着旧人',
  怨意: '常想起不平/好意也往旧账上算',
  愧疚感: '想弥补/肯承担实在损失',
  复合意愿: '设想重来/愿意解决旧日死结',
  释怀度: '能谈旧事/旧事已不左右选择',
  醋意: '介意此刻的亲近/想立刻打断',
  失宠危机: '担心被冷落/认定快要失位',
  争胜欲: '想在第三人前占先/宁付代价也要胜出',
  成全意愿: '肯退一步/甘愿放手并帮一把',
  失控风险: '需刻意克制/濒临失守',
  占有欲: '想占更多时间/想把对方留在身边',
  控制欲: '想干预决定/想接管他人的选择',
  执念: '常常绕回一件事/失去其他也放不下',
  敌意: '主动提防/当成头号敌手',
  畏惧: '心有顾忌/恐惧支配取舍',
  杀意: '动过杀念/迫切想取其性命',
  惜才: '想留住本事/愿冒险保全此人',
  忠诚度: '有利时愿追随/逆境也愿担责',
  默契度: '少几句解释/无需商量便能补位',
  胜负心: '计较这局输赢/输赢压过原先目标',
  临阵托付: '肯交侧翼/败局也敢交后背',
  偏爱门徒: '多教一步/破例传授绝学',
  怀疑度: '已有疑点/确信有隐情仍未必知真相',
  坦白意愿: '愿透露边角/肯冒代价交代全貌',
  野心: '惦记更高位置/肯重排人生',
  自由度: '小事自己拿主意/去留都由自己决定',
  归属感: '愿意回来/把集体存亡当自己的事',
  疲惫度: '需要歇息/难以维持当前行动',
  从容度: '尚有余地/变故中稳得住',
  正统地位: '有人承认/关键群体一致承认',
  反叛意愿: '私下不服/愿公开决裂',
  制衡能力: '能挡一次/足以持续牵制',
  利用价值: '能派一次用场/当前谋划缺他难成',
  前世记忆: '能复述关键片段/获准时段大体完整',
  心魔: '触景受扰/反复支配判断',
  人性留存: '还会为人动摇/困境仍肯顾惜旁人',
  异化程度: '局部改变/原有生活难以维持',
  观众缘: '部分人愿追/不同圈层持续拥护',
  翻车风险: '已有隐患/公开失手在即',
  镜头意识: '偶尔顾着镜头/时刻考虑呈现',
  营业意愿: '肯配合安排/主动维持形象',
  黑化度: '开始为越界找理由/反复主动越界且视为当然',
  改过意愿: '想停手/愿长期承担补救',
  信念动摇: '开始怀疑/原信念已站不住',
  报复心: '惦记讨回来/报复压过自身得失',
  同理心: '看出他人难处/利害冲突仍能设身处地',
  觉醒度: '察觉角色受限/能辨明并抵抗既定安排',
  攻略疑心: '注意到反常巧合/高度怀疑自己被攻略',
  反攻略欲: '想试探/想夺回主动权',
  结局不安: '隐隐担心/反复预想坏结局',
  亲情: '愿当家人照应/落魄时也当归处',
  独占欲: '介意特例给了旁人/不能容忍特例共享',
  竞争欲: '想和对方较量/愿长期投入去超越',
  想念: '遇事想说给对方听/日常处处牵挂',
  焦虑: '变故打乱安排/担忧妨碍日常',
  压力: '闲下来仍惦记/几乎无力再承担',
  意志: '勉强坚持/无人知道也愿继续',
  体力: '能维持日常/可以应付重活',
  饥饿感: '需要进食/饥饿妨碍行动',
  痛感: '动作明显受限/难以继续',
  声望: '熟人愿帮忙/同行闻名愿相助',
  完成度: '工作交付一半/全部交付且验收',
  性欲: '欲望明确/欲望强烈',
  性吸引: '能察觉吸引/持续而强烈',
  情怯: '用玩笑遮掩/越认真越想躲开',
  心软: '愿意让步/难以坚持拒绝',
  离心度: '开始各自打算/能独自安排日子',
  戒备: '有所保留/每一步都留后手',
  不安: '坐立不定/无法安心做别的事',
  嫉妒: '眼热别人拥有的/难以容忍他人拥有',
  羞耻感: '想遮掩/难以面对当事人',
  自欺: '挑着证据相信/反证当前仍拒绝承认',
  清醒度: '能辨清眼前事/判断敏锐连贯',
  困意: '频频走神/几乎睡着',
  话语权: '有人听取/主导决断',
  倦怠感: '逐渐失去热情/一想到就想退出',
  不可替代: '接手困难/无人能接',
  主动意愿: '愿意发起/迫切希望靠近',
  克制程度: '有意收敛/用尽全力维持平常',
  性张力: '相处有所牵动/难掩吸引',
  亲近意愿: '希望靠近/强烈想缩短距离',
  敏感度: '感觉明显/轻微刺激也感受强烈',
  余韵: '尚未平复/体验仍然鲜明',
  依偎欲: '想待在身边/很想获得拥抱'
};
export function scale(f, short = false) {
  if (f.unit) return '只收实测的非负整数，单位' + f.unit + '，未测留空。';
  if (f.kind === '次') return '累计非负整数。同一件事只计一次，每次有新事实加一。';
  if (f.kind === '阶') return '仅选事实达到的一项，按顺序为「' + f.levels.join('、') + '」。';
  if (f.kind === '文') return '写一件具体事实或一句原话，分清本人判断与旁人的说法。';
  const [mid, high] = (Object.hasOwn(marks, f.name) ? marks[f.name] : '明确表现/持续而强烈').split('/');
  if (short) return '50 ' + mid + (f.name === '完成度' ? '，75 已交四分之三' : '') + '，100 ' + high + '。';
  return (
    '0–100 整数。0 无，25 初现，50 ' +
    mid +
    '，75 ' +
    (f.name === '完成度' ? '已交四分之三' : '影响明显') +
    '，100 ' +
    high +
    '。未明留空。'
  );
}
export const outline =
  '[FATE.DESIGN]\n这张表追着人物的一桩难事走。找出眼下谁最想办成什么，偏又舍不得丢下什么。把最有把握的旧办法放到这一次试试。留一件能由本人去做的小事，让旁人照各自的见闻接招。不要替主控选择、表态或承认感情。';
export const adjust =
  '[FATE.TUNE]\n从最近一次确实发生的变化往下接。只改被它碰到的格子。旧事、原书和当下分开记，未读、未闻和猜错的容许一直空着。把这世界里人物会用的称呼和物件带进来。能用动作看出的地方，留给读者自己看。';
export const privateFormat =
  '只交一个 JSON 对象。键只用所列编号，值为单行文字，没把握的键省略。S 为来历设定，可拟写缺处。V 为有据的当下记录。A 为下一步可见的动作提议，抹去私因与预知，别写成已经发生。';
export const scene =
  '[FATE]\n只供各条所写的本人落笔。用一个合乎当下的选择表现，不报分、不念表。旁人只接亲见亲闻，别替主控安排行动或心意。';
export const fill =
  '[FATE.CELLS]\n随本轮唯一的 <cells> 续填。只交有正文依据的变化，照抄组头，每行写「行号：新值 | P段号」，多段逐个列成 P2、P3。每格一次，没变省去。';
export function formatRow(f, guide) {
  return (guide || f.ask) + ' ' + scale(f);
}
export function draftMessages({
  deck: d,
  owner,
  target,
  lead,
  setup,
  values,
  options,
  brief,
  style,
  stage,
  guide = {},
  locks = [],
  rows = d.fields
}) {
  const compile = (s) =>
    s
      .split(/(?<=[。！？])/u)
      .map((line) => weave(line, { 本人: owner, 对象: target, 主控: lead }))
      .join('');
  const newDraft = stage === 'design';
  const parts = [newDraft ? outline : adjust, compile(d.rule), compile(newDraft ? d.first : d.later), privateFormat];
  const lines = ['本人　' + owner, '关联　' + target, '主控　' + lead, '剧情走向　' + brief, '画风　' + style];
  for (const [i, [n, h]] of d.setup.entries())
    if (setup[i] || newDraft) lines.push((setup[i] ? '已定' : 'S' + (i + 1)) + ' ' + n + '　' + (setup[i] || h));
  for (const [i, [n, h]] of rows.entries()) {
    if (options[i] === false) continue;
    if (values[i]) lines.push('上次 ' + n + '　' + values[i]);
    if (!locks[i] && (!newDraft || !values[i])) {
      const hint = compile(guide[i] || h);
      if (hint) lines.push('V' + (i + 1) + ' ' + n + '　' + hint);
    }
  }
  lines.push('A　只拟本人下一步，留出对方的反应。');
  return [
    { role: 'system', content: parts.join('\n') },
    { role: 'user', content: lines.filter((t) => !t.endsWith('　')).join('\n') }
  ];
}
