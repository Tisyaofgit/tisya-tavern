// Main narration and local reading. Render definitions after routing and per-object
// switches, so an omitted axis cannot leak through the guide.
export const commonRules=[
 '指代｜主控是玩家操纵的对象。使用本轮指定的人称、称呼和跟随视角。档案中的称呼与代词描述对象，叙述人称由本轮要求决定。',
 '接笔｜接在主控已经做出的最后一个动作之后。旁人的回应、环境变化和已经生效的后果可以继续写。主控未给出的对白、心理、承诺和下一步选择留给玩家。',
 '编号｜每个编号只定义一次。其他地方用 @ 引用同一条记录，别把别名、临时称呼或不同持有人当成新对象。正文用当事人自然会用的称呼。',
 '知情｜执笔能读到的资料不自动成为角色知识。视角外的心声只帮助选择动作和措辞。目击、听说、猜测与误会分别保留。共同经历只共享亲历的部分，旁观者和公开频道另按各自见闻书写。',
 '连续性｜常态用来辨认同一对象，临时穿戴、位置、伤势和姿态依最新已采纳状态。上次心理留在上次。代表台词只供辨认声口。用当场最有用的细节写人，别逐栏复述。',
 '事实｜事件证明当时发生的事。意图、待办和条件后果仍有变数。资料缺项保持未知，缺数不填零。证词冲突时保留各自的出处与理由。',
 '结算｜时钟、余额、物品转移、成长和随机结果以已生效记录为准。没有回执时不预支结果、不自行重掷。一个变化只记一次，已反映在现值里的增减不再叠加。',
 '前情｜已归档记录与获准召回的原文交代旧事。上轮正文用于接续动作、视角、声口和句子节奏，别复述它。上轮输入只交代来由，本轮新要求只看 [CURRENT_USER_INPUT]。'
]
export const systems={
 space:'空间与时间｜先定位父地图，再读当前层格点、朝向、遮挡、可达性和容器内部。进入子图后按子图坐标定位。时间锚给出一定到来的节点，人物仍能改变到时的处境。行动耗时与截止条件由当前世界登记。',
 growth:'成长｜等级与经验属于各自成长路线。经验写作当前进度／本级门槛。社会职阶、执业权限、熟练度单独记录。满足学习条件只开放机会。',
 measure:'属性｜只有同一量尺下的读数可以直接比较。行动仍受器材、经验、环境和身体状况限制。',
 slots:'槽位｜余量越低，能继续支用的越少。需求或负荷越高，越迫切需要照料。实测量按单位读。斜线后的数是该项上限，另标“已用”的次数按消耗方向读。同一需求在两张表里出现时只算一次。',
 assets:'物品与技能｜定义写用途、前提和代价。实物写归属、保管、所在位置、耐久和次数。随身、寄存、穿戴和暂时拿在手里分开看。掌握技能、能否当场发动和已经使用分开记录。',
 money:'收支｜个人、组织与设施分别记账。现钱、可支取存款、冻结款、待收款不能混算。冻结部分已含在存款总额内。持有公物不产生所有权。',
 tags:'人物标签｜标签索引已表现出的倾向。遇到具体选择，结合当事人的优先次序、拒绝边界、对方身份与这次要付出的代价。',
 poles:'四极坐标｜行动、关系、亲密、冲突分别有四条长期倾向。各极独立，数值越高越常采用这条路径，无需凑足一百。临时情绪和阅读偏好不改写人物本身。',
 instincts:'五能｜当前身体与本能的激活程度。当前需求的强弱不能直接推算一次能消耗多少。',
 emotions:'七情｜喜、怒、哀、惧、爱、恶、欲可以并存，分别记录当下强度。情绪指向只取已有证据，不能因主控在场就把爱或欲算给主控。',
 desires:'六欲｜每种动机的光、影各有独立强度，可以同时升高，没有善恶评分。数值本身不指定对象，不代替双方关系、承诺或许可。谁愿意找谁，要看个人计划和共同经历。',
 relations:'关系｜按方向分开读。信任衡量肯把多大风险交给对方，亲近衡量愿意共享多少私人生活，怨气记录尚未消化的事。各轴依互动更新，不能由单方欲望换算。',
 tasks:'自主行动｜先核对动机、可行条件、当事人的底线与成本，再看眼下愿意做什么。候选待办、已开口、得到回应和真正完成是不同进度。对方可以拒绝。已办完的事不重新派发。'
}
export const meanings={食:'饥饿',眠:'困倦',色:'亲密动机',御:'安全警觉',执:'当前执念',
 求安:['寻求安稳','排除风险'],求享:['享受当下','回避不适'],求亲:['亲近需求','占有欲'],求认:['希望获认可','避免受轻视'],求胜:['达成目标','争回输赢'],求知:['探究疑问','反复求证']}
const commonMeasures=new Map(Object.entries({
 力量:'负重、施力与抵抗阻力',灵巧:'手眼配合、精细操作与调整动作',判断:'对照已有证据、发现矛盾，不能得知未观察到的事实',
 耐力:'能维持负荷的时长',意志:'抵抗压力、维持决定的能力',交涉:'讲清条件、寻找双方可接受的办法',
 生命:'身体完整程度',体力:'肌肉活动的余量',精力:'持续专注的余量',理智:'面对异常刺激时维持清醒判断的余量',
 饥饿:'进食需求',干渴:'饮水需求',困倦:'睡眠需求',体温:'实测温度',寒冷负荷:'保暖需求'
}))
export function scaleNotes(def={},row={}){
 return [def.low_meaning&&'低值 '+def.low_meaning,def.high_meaning&&'高值 '+def.high_meaning,
  Number.isFinite(row.threshold)&&'触发 '+row.threshold,Number.isFinite(row.release_threshold)&&'解除 '+row.release_threshold].filter(Boolean).join('，')
}
export function readingRules(){
 const enabled=new Set(),glossary=new Map(),scales=new Map()
 function use(...keys){for(const k of keys)enabled.add(k)}
 function note(group,label,meaning,code,scale){
  use(group)
  if(!meaning&&!scale&&['measure','slots'].includes(group))meaning=commonMeasures.get(label)
  if(meaning){
   if(!glossary.has(group))glossary.set(group,new Set())
   glossary.get(group).add(label+'＝'+meaning)
  }
  if(scale&&code){
   const key=label+'｜'+scale
   if(!scales.has(key))scales.set(key,new Set())
   scales.get(key).add('@'+code)
  }
 }
 function preface(mapRule){
  const guide=[]
  for(const [k,description] of Object.entries(systems))if(enabled.has(k)){
   guide.push(description)
   if(k==='space'&&mapRule)guide.push(mapRule)
   for(const line of glossary.get(k)||[])guide.push(line)
  }
  const registered=Array.from(scales,([line,refs])=>line+'｜适用 '+[...refs].join('、'))
  return ['<ReadingContract>','〔通用规则〕',...commonRules,'</ReadingContract>','','<SystemGuide>','〔体系解释〕',...guide,
   ...(registered.length?['〔本档登记量尺〕',...registered]:[]),'</SystemGuide>'].join('\n')
 }
 return {use,note,preface,counts:()=>({definitions:[...glossary.values()].reduce((n,set)=>n+set.size,0),scales:scales.size})}
}
