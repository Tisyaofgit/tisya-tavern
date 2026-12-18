// Shared by normal turns, initialization and historical intake. These rules
// guide semantic extraction; they are not a claim of automatic fact checking.
export const narrativeFormContract = `事件记经过；实时状态只填结束时仍成立的新状态。行为锚点只记可复用特征并关联来源事件，单次表现不升格为习惯。
事件梗概作一行索引；完整经过补关键过程，结果、影响、余波各填独立后果。事件实际落定才将生命周期填为“已结束”，换场景不提前结束。认知与误信关联来源事件，只写本人当前信念；后续修正新增本人认知并关联“修正的认知”，不以客观真相覆盖旧误信或跨人物建立修正链。确信阶段、结算来源与认知编号由统一服务结算。当前地点与事件地点各保留其时点；同一简表块只有一个明确场景时可写“同场景地点”，离场或异地写实际地点。
同字段叙事修订填“合并后的完整当前值”，保留旧值中仍有效的细节、身份条件和限制；正文明确否定、替换、移除或时效结束才删除，无法确认则保留。数值、稳定引用、枚举和精确规则不随润色改写；前后值、事务和时间锚由程序另存，当前字段不拼历史版本。
关键原话逐句写“说话人→听话人：「原句」〔P段号〕”，多句以“；”分隔。每句独立标段号，不合并不同说话人；听话人无依据则省略，说话人未明则标注。引号内逐字保留，不补原文没有的台词。`;

export const dialogueFieldHint='只摘正文，段号从P1起。逐句：说话人→听话人：「原句」〔P1〕；归属不明标“说话人未明”';

export function unattributedDialogue(value){
 if(typeof value!=='string'||!value.trim()||['?','∅','~','无','不适用','\"\"'].includes(value.trim()))return false;
 const segments=[];let start=0,endQuote=null;
 const quotes={'「':'」','“':'”','"':'"'};
 for(let i=0;i<value.length;i++){const c=value[i];if(endQuote){if(c===endQuote)endQuote=null;}else if(quotes[c])endQuote=quotes[c];else if(/[；;\n]/.test(c)){segments.push(value.slice(start,i));start=i+1;}}
 segments.push(value.slice(start));
 return segments.filter(s=>s.trim()).some(s=>!/^\s*[^：「」“”\n]{1,100}[：:]\s*\S/.test(s));
}

// Only ordinary turns have a numbered body. Import and creation retain the
// original instructions for source text that may have no such addresses.
export const turnNarrativeContract=narrativeFormContract.slice(0,narrativeFormContract.lastIndexOf('\n')+1)+'关键台词和当前心声只填本轮<body>段号，原文由程序按来源读取。对白与心声分开，署名须与人物一致。';
export const turnDialogueHint='仅填含关键对白的段号，如P6、P11、P18';
export const turnThoughtHint='仅填本人本轮最后一段署名心声的段号，如P14，无则省略';
