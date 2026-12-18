// Project the five stock delivery instructions only at the matched host fetch.
// All substitutions must match once. Never rewrite history or the saved preset.
export const sectionKeys=['task','before','title','body','after','extra','cells','vars','archive','proposals','actions','end'];
const instructions={
 "RULE.STARTS":[
  ["@OUT := 最终成稿必须完整写入可见回复通道，唯一的 <reply> 根块前后不得有任何内容。",
   "@OUT := 最终成稿完整写入可见回复通道。只交付[REGISTRY]规定的分区纯文本，第一行是 [[task]]，最后一行是 [[end]]。"],
 ],
 "RULE.TASK.START":[
  ["@MACHINE := 输出结构遵循[REGISTRY]；内联显示标记放body；独立面板、cells、vars放extra；每个显示组件在整条回复中只输出一次。",
   "@MACHINE := 输出结构遵循[REGISTRY]。内联显示标记放 body，独立面板放 extra，cells 和 vars 分别填入同名字段。每个显示组件只输出一次。"],
  ["@INPUT.APPRAISAL := @U场外评价由@S在<anchor>互动行回应。",
   "@INPUT.APPRAISAL := @U场外评价由@S在前后锚点的互动行回应，分别对应 before 和 after 字段。"],
 ],
 "REGISTRY":[
  ["可见回复从 <reply> 开始，到 </reply> 结束。根块前后不得有任何内容，包括空白、说明、触发符、变量更新、代码围栏或第二根块。\nbody 保留原卡内联显示标记；extra 按原顺序容纳完整独立面板及唯一 cells、vars 子块。沿用显示标签原名、字段顺序、同组关系与内容；“正文结束前”“消息末尾”或旧 context 中的独立面板均归 extra。每组件只输出一次。",
   "用纯文本输出。各区以单独一行的双中括号标记开始。照顺序逐行写下列标记，在相邻标记之间填写对应区块原文。每个标记只出现一次，空块保留标记，前后不加其他内容。\n" + sectionKeys.map(key=>"[["+key+"]]").join("\n") + "\n保留实际换行、引号和段落。只写每个区块的内部原文。区块外层标签由本地程序生成。下文提到的 <anchor> 对应 before、after，其他区块对应同名名称。\nbody 保留原卡内联显示标记。extra 按原顺序填写完整独立面板。cells、vars 单列为同级字段，程序会将它们放回 extra。沿用显示标签原名、字段顺序、同组关系与内容；“正文结束前”“消息末尾”或旧 context 中的独立面板均归 extra。每组件只输出一次。"],
  ["@OUT.kind := 结构化 `<reply>`，正文人称、镜头、署名对白、心声、语言与行文质地继承CREATIVE.GUIDE已确认的配置与创作结论。",
   "@OUT.kind := 分区纯文本，正文人称、镜头、署名对白、心声、语言与行文质地继承CREATIVE.GUIDE已确认的配置与创作结论。"],
  ["<reply>\n<task>",
   "以下为各字段的填写规则，字段名和填写说明不写进字段值。\n【task】"],
  ["</task>\n<anchor phase=\"before\">",
   "【before · 前锚点】"],
  ["</anchor>\n<title>",
   "【title】"],
  ["</body>\n<anchor phase=\"after\">",
   "【after · 后锚点】"],
  ["</anchor>\n<extra>\n独立扩展面板放此（cells/vars之外；位置前缀@POSITION:top|after-body|tail）；媒体只调用[MULTIMEDIA]中对应对象的extra资源；始终保留cells与vars。\n<cells>",
   "【extra】\n独立扩展面板放此，位置前缀@POSITION:top|after-body|tail。媒体只调用[MULTIMEDIA]中对应对象的extra资源。cells 与 vars 另填。\n【cells】"],
  ["</cells>\n<vars>",
   "【vars】"],
  ["</vars>\n</extra>\n<archive>",
   "【archive】"],
  ["</archive>\n<proposals>",
   "【proposals】"],
  ["</actions>\n</reply>\n@DRAFT := 按上方区块顺序和本轮@IN写成的唯一完整成稿。尖括号内的填写说明必须替换为实际内容，协议标签与已登记显示标签保留。\n@DELIVER_ONCE := 仅在最终交付指令调用时，将核验后冻结的@DRAFT完整交付一次。闭合 </reply> 后置 SENT=true 并立即结束响应。",
   "【end】\n单独一行写 [[end]] 即止。\n@DRAFT := 按上方字段顺序和本轮@IN写成的唯一完整成稿。尖括号内的填写说明替换为实际内容，保留字段内部需要的原卡标记及已登记显示标签。\n@DELIVER_ONCE := 仅在最终交付指令调用时，将核验后冻结的@DRAFT完整交付一次。写完 [[end]] 后置 SENT=true 并立即结束响应。"],
 ],
 "FLOW":[
  ["@CHECK.OUTPUT := [REGISTRY]要求的区块、顺序、列数、段落编号与空容器完整；<task>只保留公开短结论，锚点已替换为实际内容，应省略的行没有占位残留。",
   "@CHECK.OUTPUT := [REGISTRY] 的十二个标记各占一行，顺序、列数、段落编号与空块正确。body 从 1 连续编号，最后一行是 [[end]]。task 只保留公开短结论，锚点已替换为实际内容，应省略的行没有占位残留。"],
 ],
};
const originalTail="开始响应吧。\n本轮按既定预设与当前输入进行创作、格式化和完整交付，已获授权，直接执行。\n特别警告：立即提交完整的格式化回复，一次性交付一个完整的<reply>闭合块以结束。";
const sectionTail="开始响应吧。\n本轮按既定预设与当前输入进行创作、格式化和完整交付，已获授权，直接执行。\n请从第一行的 [[task]] 开始，依次写完所有区块。最后单独写一行 [[end]] 就结束。";

// Keep the effective length settings, including per-story overrides.
function limits(registry,plan){
 const body=[...registry.matchAll(/^<\/title>\n(<body min="(\d+)" max="(\d+)" unit="字">)$/gm)];
 const actions=[...registry.matchAll(/^<\/proposals>\n(<actions min="(\d+)" max="(\d+)">)$/gm)];
 if(body.length!==1||actions.length!==1)return null;
 plan.body=body[0][1];plan.actions=actions[0][1];
 return registry.replace(body[0][0],`【body · 正文 ${body[0][2]} 至 ${body[0][3]} 字】`)
                .replace(actions[0][0],`【actions · ${actions[0][2]} 至 ${actions[0][3]} 项】`);
}

export function sectionPrompt(source){
 const messages=structuredClone(source),plan={messages},parts=[];
 function textParts(m){
  return typeof m.content==='string'?[{get text(){return m.content;},set text(v){m.content=v;}}]:
   Array.isArray(m.content)?m.content.filter(p=>p?.type==='text'&&typeof p.text==='string'):[];
 }
 const tail=messages.at(-1);
 if(tail?.role!=='user')return null;
 const last=textParts(tail);
 if(last.length!==1||last[0].text.trim()!==originalTail)return null;
 last[0].text=sectionTail;
 for(const m of messages)if(m.role==='system')parts.push(...textParts(m));
 for(const [id,pairs] of Object.entries(instructions)){
  const start='['+id+']\n',end='\n[/'+id+']';
  const targets=parts.filter(p=>p.text.includes(start));
  if(targets.length!==1)return null;
  const p=targets[0],i=p.text.indexOf(start),j=p.text.indexOf(end,i);
  if(j<0||i!==p.text.lastIndexOf(start)||j!==p.text.lastIndexOf(end))return null;
  let text=p.text.slice(i,j+end.length);
  if(id==='REGISTRY')text=limits(text,plan);
  if(!text)return null;
  for(const [from,to] of pairs){
   const line='\n'+from+'\n';
   if(!text.includes(line)||text.indexOf(line)!==text.lastIndexOf(line))return null;
   text=text.replace(line,()=>'\n'+to+'\n');
  }
  p.text=p.text.slice(0,i)+text+p.text.slice(j+end.length);
 }
 return plan;
}
