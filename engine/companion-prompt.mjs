// Text reviewed against the active Tisya skeleton. Inputs are inert data.
import {phoneMessages} from './phone-prompt.mjs';

const data=value=>JSON.stringify(value).replace(/[<>&{}\u2028\u2029]/g,c=>c==='{'||c==='}'?c:'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const packet='只处理清单内实际触发的项目。每项只用该项公开依据，不把私聊当成公开消息。仅为待回的本人写一句或几行短信，保持人物声口，不代演主控。手机纪要只记本次交流、约定、待办，区分说法与事实，不补全含糊的时间。联络空项只摘录发信人在这条短信里明确说出的原文。不得扣款、移动人物、替人赴约或推进时间。';
const format='只交一个 handset。无待回时省略 sms 和 memo。有待回时 sms 非空，memo 按【手机纪要／1】的 1 交流、2 约定、3 待办和【手机联络档案／1】的可填空项逐行写“编号 字段名：值”，无资料省略。item 按清单编号写，未触发省略。只写纯文本，保留字符按 XML 转义。';
const skeleton='<handset><sms>角色消息</sms><memo>【手机纪要／1】\n1 交流：本轮要点</memo><item n="清单编号">本项内容</item></handset>';
export function companionDirection(input){
 return ['[手机随正文]',packet,format,'只把下列结构追加到本轮唯一的 extra 内，保持正文、表单、选择和原有交付顺序。',skeleton,'[本轮资料] '+data(input),'[/手机随正文]'].join('\n');
}
export function companionMessages(persona,input){
 return phoneMessages(persona,{
  本轮任务:'合并更新本轮待回短信、手机应用与所选扩展。',交付对象与发言身份:'缇斯亚执笔，收件人按自己的身份回信。','本轮授权、禁区与停点':packet,
  可写范围与采纳条件:'只交手机与扩展副本。纪要和联络资料先预览，不写正文或正史。',本轮专用资料与工具回执:'[本轮资料] '+data(input),
  交付用途:'手机与扩展合批。','本轮区块、字段、数量、空值与引用规则':format,有序输出骨架:skeleton,本轮输入:'按本轮清单交付，未触发任何项目就交 <reply><handset/></reply>。'
 });
}
export function arcDirection(hook){
 return '[场外规划 · 本拍引导]\n'+data(hook)+'\n这只是未发生的机会。只在当前局势与人物知情允许时，用可观察的变化递给主控。主控可拒绝或改道，不泄露底稿，不预支结果。\n[/场外规划]';
}
export function arcMessages(persona,input,design=false){
 const spec={
  本轮任务:'为本世界滚动规划主线与场外局势。',交付对象与发言身份:'缇斯亚为创作者整理私有规划。',
  '本轮授权、禁区与停点':'以已采纳片段为依据，区分现状、推测与将来。接续原计划，按人物知情、资源与时间推演。让有自身目的的人物作有代价的选择，留下成长、高光和与主控相遇的机会。为伏笔安排回收条件。节奏有松有紧，从铺垫走向转折和高潮。玩家改道时改写未来，保留合理后果，不替主控决定。',
  可写范围与采纳条件:'只改未来规划，不能写入正史、修改人物资产或推进时间。引导只写下一拍对主控可见的机会，不含幕后答案。',
  本轮专用资料与工具回执:'[规划资料] '+data(input),交付用途:'场外规划草案。',
  '本轮区块、字段、数量、空值与引用规则':'plan 内只交一份 JSON 对象。主线、局势、引导为文字。章节按先后写章名、目标、分拍、高潮、转向。伏笔写埋设、回收。人物写姓名、现状、行动、成长、高光、交集。分拍为文字数组。无依据留空，不输出推理过程。',
  有序输出骨架:'<plan>{"主线":"","章节":[{"章名":"","目标":"","分拍":[""],"高潮":"","转向":""}],"伏笔":[{"埋设":"","回收":""}],"人物":[{"姓名":"","现状":"","行动":"","成长":"","高光":"","交集":""}],"局势":"","引导":""}</plan>',
  本轮输入:'交付修订后的完整规划。未发生的安排保持可变。'
 };
 if(design){
  spec.本轮任务='同一次交付场外创作设计、未来规划及可供执笔的世界纲要。';
  spec['本轮授权、禁区与停点']=authorCopy;
  spec.交付用途='场外创作底稿。只有 outline 可作为正文参考资料。';
  spec['本轮区块、字段、数量、空值与引用规则']+=' 一个 reply 依次交 design、plan、outline，各含一个严格 JSON 对象。保留骨架所有字段和类型，文字内不用尖括号。至少一项时间锚、一个非空章节和一项纲要条目。编号为字母、汉字、数字或短横线，不重复。可见节点只引用时间锚，条目只引用可见节点。已落实为文字数组。不得在 outline 写入未公开的私稿与反馈。';
  spec.有序输出骨架=[designFormat,spec.有序输出骨架,outlineFormat].map(s=>s.replace('>{','>\n{').replace('}</','}\n</')).join('\n');
  spec.本轮输入='按本支实据先设计，再规划，最后压成一页世界纲要。三部分均交全稿。长篇默认至少四章、三处伏笔，短篇和明确指定的数量依本轮要求。每个标签独占一行。写完一个 JSON 的右花括号，下一行立即写对应结束标签，不加评语或衔接词。';
 }
 return phoneMessages(persona,spec);
}

import {authorCopy,writerCopy} from './arc-writing.mjs';
const designFormat='<design>{"复盘":"","时间主线锚":[{"编号":"时一","来源":"设定出处或拟议","期限":"时段","必然":"最小事实","先兆":"","可变":"选择","消息":"","余波":""}],"整卷":"远景","本段":"题眼、构思与规划落点","照应":""}</design>';
const outlineFormat='<outline>{"当前":"时地与事实","相关节点":[{"编号":"时一","期限":"时段","机会":"机会与过期影响"}],"长线":"变化","本段":"趣味","条目":[{"编号":"甲一","节点":["时一"],"方向":"目的与得失","条件":"成立时机","收手":"停止条件"}],"笔意":"","已落实":[]}</outline>';
export function designDirection(outline,latest){
 return ['[世界纲要 · 仅供参考]',data(outline),latest?'[前轮实际进度] '+data(latest):'',
  writerCopy,'本轮在唯一的 extra 内另交一个 <arcprogress> 数组，示例结构如下。沿用纲要条目和其节点，段号只取本轮正文整数序号，同项合记。无变化交 <arcprogress/>。JSON 字符串内不用尖括号。不要将表写入正文或归档。',
  '<arcprogress>[{"条目":"甲一","状态":"推进","变化":"成稿事实","段号":[1],"未决":"","关联节点":["时一"]}]</arcprogress>','[/世界纲要]'].filter(Boolean).join('\n');
}
