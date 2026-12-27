export const chapterFields = [
  ['章名', '认得出这一章的短名。'],
  ['原线', '照原来的因果，写谁求什么，谁做了哪件事，最后谁得了好处。'],
  ['知情', '只填亲历、读过、听说、误记、跳过、未知之一。'],
  ['所知', '本人事先知道的片段及来源。跳过、未知留空。'],
  ['人物', '这章最值得重新认识的人是谁？'],
  ['旧印象', '本人过去怎么叫这个人，凭什么认定他会那样做？别借作者全知。'],
  ['机缘', '谁本来能碰上什么好事，先要付出什么？'],
  ['开窗', '哪件事发生才算赶上，谁还有机会？'],
  ['关窗', '到哪一步就迟了，先机若被拿走，还剩哪条路？'],
  ['改观', '比照此刻亲见，当初哪句评价站不住了，哪一点他仍不肯信？'],
  ['外显锚', '只提眼下已经出现、可以核对的事物与动作，去掉来历、预言和结论。']
];
export const awareness = ['亲历', '读过', '听说', '误记', '跳过', '未知'];
export const beats = ['碰面', '应验', '走岔', '错过'];
export const chances = ['开启', '取得', '旁落', '关闭'];
export const chapterRule =
  '[FATE.CHAPTERS]\n原线照旧，另走一条本人眼里的进度。按指定章数分章。前人的选择要能成为后人的麻烦。机缘有时限、有代价，也能落到旁人手里。原书写一个人做了什么，读者给他定了性，亲身遇见才有机会改口。未见的章节只归底稿。新见闻可以推翻旧印象，不能补出漏读的情节。已定原线不可重写。';
export const witness = [
  [
    '当场进度',
    '只填「碰面／原文」或「应验／原文」「走岔／原文」「错过／原文」。斜线后逐字摘本段。一事未了用碰面，已有结果才结章，不据关键词猜。'
  ],
  [
    '机缘进度',
    '只填「开启／原文」「取得／原文」「旁落／原文」「关闭／原文」之一。只据已发生的得失，斜线后逐字摘本段。'
  ],
  ['人物凭据', '只摘本人在场能看见或听清的一句连续原文，留待本人改判。不写他人的心声。']
];
export const blankChapter = () => ({
  fields: chapterFields.map((_, i) => (i === 2 ? '未知' : '')),
  state: '未至',
  chance: '未开',
  approved: false,
  log: []
});
export function chapterLines(chapters, design) {
  const rows = [];
  for (const [j, c] of chapters.entries()) {
    rows.push('第' + (j + 1) + '章　' + c.state + '　机缘' + c.chance);
    for (const [k, [name, hint]] of chapterFields.entries()) {
      const v = c.fields[k];
      if (v) rows.push('已定 ' + name + '　' + v);
      if ((design && (!v || (k === 2 && v === '未知'))) || (!design && k === 9 && c.log.length))
        rows.push((design ? 'S' : 'V') + (100 + j * chapterFields.length + k) + ' ' + name + '　' + hint);
    }
    for (const e of c.log) rows.push('当场 ' + e.label + '　' + e.quote);
  }
  return rows;
}
