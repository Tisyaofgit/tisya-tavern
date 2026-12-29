import {COMMON_UNITS} from './common-units.js';

const dimensionLabels={
 time:'时间与年龄单位',length:'长度单位',mass:'质量单位',area:'面积单位',volume:'体积单位',
 count:'计数单位',ratio:'比例单位',score:'积分单位',temperature:'温度单位',currency:'货币单位',display:'显示尺寸单位',custom:'自定义单位'
};
const builtins=Object.fromEntries([...new Set(COMMON_UNITS.map(unit=>unit.dimension))].map(dimension=>[dimension,COMMON_UNITS.filter(unit=>unit.dimension===dimension).map(unit=>unit.label)]));

export function formVocabulary(){return {choices:new Map(),units:new Map(Object.entries(builtins).map(([dimension,units])=>[dimension,[...units]])),registeredUnitGroups:new Map()};}

export function enumReference(vocabulary,label,options){
 const key=JSON.stringify([...new Set(options)].sort());
 if(!vocabulary.choices.has(key)){
  let name=label,number=2;
  const names=new Set([...vocabulary.choices.values()].map(entry=>entry.name));
  while(names.has(name))name=label+'〔'+number+++'〕';
  vocabulary.choices.set(key,{name,options});
 }
 return vocabulary.choices.get(key).name;
}

export function addRegisteredUnits(vocabulary,references,state,scope){
 const worlds=Object.keys(state.tables.T_STATIC_WORLDS??{});
 const active=scope.world_ref??(worlds.length===1?worlds[0]:'GLOBAL');
 for(const reference of references){
  if(reference.tableId!=='M_UNITS')continue;
  const unit=state.tables.M_UNITS[reference.recordId]?.values;
  if(!unit?.label||unit.scope_world_id&&!['GLOBAL',active].includes(unit.scope_world_id))continue;
  const dimension=unit.dimension==='custom'&&unit.custom_dimension?'量纲 '+unit.custom_dimension:unit.dimension||'custom';
  const group=vocabulary.registeredUnitGroups.get(dimension)??new Map();
  group.set(reference.recordId,reference);
  vocabulary.registeredUnitGroups.set(dimension,group);
 }
}

export function unitReference(vocabulary,dimension){
 const label=dimensionLabels[dimension]??'单位表';
 if(dimension&&Object.hasOwn(builtins,dimension))vocabulary.units.set(dimension,builtins[dimension]);
 return label;
}

export function formVocabularyParts(vocabulary){
 const entry=(name,options)=>name+'：'+options.join('，');
 const allDimensions=new Set([...vocabulary.units.keys(),...vocabulary.registeredUnitGroups.keys()]);
 const names=new Map();
 for(const refs of vocabulary.registeredUnitGroups.values())for(const r of refs.values())names.set(r.name,(names.get(r.name)??0)+1);
 const units=[...allDimensions].map(dimension=>{
  const refs=[...(vocabulary.registeredUnitGroups.get(dimension)?.values()??[])];
  const labels=refs.map(r=>names.get(r.name)>1?r.display:r.name);
  const options=[...labels,...(vocabulary.units.get(dimension)??[]).filter(name=>!names.has(name))];
  return options.length?entry(dimensionLabels[dimension]??dimension,options):'';
 }).filter(Boolean);
 const enums=[...vocabulary.choices.values()].map(({name,options})=>entry(name,options));
 return {enums:enums.length?['枚举表',...enums].join('\n'):'',units:units.length?['单位表',...units].join('\n'):''};
}
export function formVocabularyText(vocabulary){const parts=formVocabularyParts(vocabulary);return [parts.enums,parts.units].filter(Boolean).join('\n\n');}

export const formWriteSyntax='每行写“序号：值”；冒号后只写实际值，不写字段名，也不照抄填写说明。';
export const MAIN_ENUM_REVIEW='提交前逐项回查 cells、archive、proposals 中的 @ENUM 字段。用括号内的名称定位 [FORM.ENUMS] 的同名行，核对所填值与其中一个完整选项逐字相同。同义词、简称、解释和多个选项的组合均无效。若不相同，只能从该行重选有证据的一项。找不到对应行或没有合适选项，按 @MISSING 和 @REQUIRED 处理。不要输出核对过程。';
export const FORM_FORMAT_CONTRACT=`公共@格式（仅用于阅读模板；实际回答不输出@、字段名或机读键）：
@LIST：列表；多项以“；”分隔。
@REF(表名)：只写该表已登记名称或同批名称。
@ENUM(枚举名)：在 [FORM.ENUMS] 找到同名枚举，按本轮证据选一项，逐字填写。禁止自拟、改写或拼接选项。无法确定时按 @MISSING 处理。
@NUM／@INT：只写数值／整数；未知填?，已知零写0。
@BOOL：只写“是”或“否”。
@JSON：只写符合字段结构的JSON对象或数组。
@REQUIRED：必填；新记录缺少可靠值时不要创建。
@EFFECT／@RULE：分别写“描述：效果原文”／“描述：规则原文”。
@OBS：写“是”或“否”，段号选填，如“是，P3”“否，P3..P5”或“是，P3、P7”；不抄原文，无法确认填?。
@QTY：有可靠数值写“数值：<数值>；单位：<可用单位表中的单位>”，只有原文描述写“描述：<原文>”；不得默认、猜测或编造单位。
@AGE：可靠年龄写数值与时间单位，模糊年龄或时期写“描述：<原文>”；不得默认单位或推算精确生日。
@UNIT：只写当前可用单位表中的名称；缺失时先在置顶【un】登记。
@TIME：只写时间原文或已有时间名称，不使用现实设备时间补故事时刻。
@SPAN：写“起始轮次：n；结束轮次：n”或“描述：原文”。
@PROPOSAL_OP：只写“新增”“修订”或“停用”。
@PROPOSAL_TARGET：新增留空；修订或停用只写已有资源ID或唯一名称。
@NATIVE_REF：只写对应原生变量路径。
@PROMPT_SLOT：只写资源进入的既有提示词槽。`;
