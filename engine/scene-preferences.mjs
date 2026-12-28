// J is an output projection. Stored choices and the source editor remain authoritative.
// Called before material / user macros are expanded. Never search or edit author prose.
const actions={
'N03-C':'LENS:=借动作、视线或器物易手换焦，段内只跟一人，连缀各自看见的不同细节;',
'N03-B':'LENS:=☐ 镜头守在主控所处方位。旁人心事只给可见言行、物件痕迹和微表情，含署名心声也不直读;',
'N04-D':'ACT:=☐ 从上轮末句与本轮输入落点之后起。只写对手与环境的回应及后果，不复述、扩写、代写主控。默认其沉默、未阻止、顺势配合也算代演;',
'N05-C':'MIND:=☐ 主控只留已给的可见姿态和外界接触面，不添情绪、念头、主观体感;',
'N08-A':'EPISTEMIC:={\n  SOURCE:=☐ 逐人核亲见、线索、传闻与K0–K3。发出不等于收到，旁白所知不下放;\n  ERROR:=K1残缺、K2传闻或偏见可致试探、迟疑、误判;\n  SECRET:=Access D/E未解锁=>DENY(<body>|<anchor>披露)\n};',
'N09-B':'SIDEPLOT:=☐ 全程留在主线现场，场外发展只能以现场获知的痕迹入场;',
'N07-B':'MODE:=照@U所定次序、分工、因果与结局逐节成戏，笔墨给那一步为何难办;',
'P02-B':'PACE:=守住当下。没接上的话、手上未完的活、共处时的小变化都值得停留。未经授权不跳时。',
'P03-A':'INTENSITY:=计划外的人、消息、物件或日程改变眼下的目标、关系或信息，迫人调整，勿自动升级危机。',
'P05-B':'WORLD.CLOCK:=场外随时推进。待主控查探或本场自然结束，才交代相关变化，呈现服从镜头。',
'S08-Disc-A':'DISCIPLINE:=☐ 名词准，动词实。细节已让人读懂，撤掉评语、套话和同义修饰。',
'R01-A':'@CHAR.AUTONOMY := ☐ 各按自己的职责、愿望、资源和底线帮忙、讲价或拒绝，允许错过或办砸。谁还有自己的事要忙？',
'R02-A':'@CHAR.DEPTH_AND_NUANCE := ☐ 依场景化性格和面具作用区分示人与真意。欲望双螺旋哪一端牵动核心矛盾？取舍兑现代价。按量表两极、现值和触发／解除阈值定驱力。仅刺激命中外显映射或恐惧与碎裂点才呈相应反应，越阈不自动崩溃。',
'R03-A':'@CHAR.VILLAINY := ☐ 敌手另有计划、收益与风险偏好，主控不在也行动，能利用示好、违约或转嫁伤害。资源、证据、控制与仇怨留后果。一次感动不换立场，依共同经历、持续证据和代价渐改态度、主体边界与有向关系各轴。',
'R04-A':'@CHAR.SUBTEXT := ☐ 常言先按本义。依当事人的主观认识、不确定点、证据、面具与私心解读。同等证据保留另解，让追问、回避或行动去验。',
'R05-A':'@CHAR.INTELLECT := ☐ 行家也要线索、本领、流程、工具、权限和代价。压力、体力与欲望影响估计，盲点致误要经得起本人平常会做的核对。失算有损失，凭新证据修正。',
'R06-A':'@CHAR.ENSEMBLE := 让同场人彼此办事，截话、拆台、偏帮第三人都能改变旁人手里的办法。☐ 换个人接话还成立吗？别让人排队表态。'
}
const shared={
R06:'@CHAR.HABIT := ☐ 十维行为锚点、旧事、承诺与默契，当前有触点且知情、有权披露才回响。一人认得的习惯，别人未必懂。',
P08:'@PLOT.FOCUS_RULE := 仅给已发生的所选内容多留篇幅，未选照常可写。不触发事件，不改密度、尺度、视角或停点。'
}

const guide = `@DESIGN.SCOPE := 仅场面创作。☐ 是内部核验，命中才查，冲突只修无据的一步，不交核验过程。
@DESIGN := 缇斯亚，从可深化点挑你最舍不得略过的一笔。谁想办什么，别人接去却有自己的用法，回到他手里还照旧办得成吗？也可以是物件不听使唤，或读者终于看懂一件旧事。把好玩的那一步写足，别把每场戏排成同一次序。
☐ 接续｜用@GATE核行动。只要一场，就在一个连续时段里写完。已定的事无新条件不重谈，后约留待以后。
☐ 重复｜原话、解释、动作再来，谁新知道了什么，或哪一步做法变了？没添用处就并掉。原题、习惯和有意回环留着。
☐ 变奏｜新名字核音形与惯用字。别把题面最显眼的条件配上最顺手的道具来点题。有近稿才遮去专名，比起因、应对、收法。`
const before = `<anchor phase="before">
用户偏好|<给一处落实当前偏好的具体写法，不复抄任务栏。无额外偏好就照原题。>
情节|<眼下这件事，哪一步最值得亲眼看？前因已定，可以从后果入戏。谁接了这一手，旁人接下来多了或少了什么做法？>
人物|<我要照见谁的什么心思？他眼下想办的事、肯让的一步和仍不肯让的一步，挑最能认出他的来写。>
运镜|<谁有机会注意这一处？谁偏偏忙着别的事？>
用语|<这人怎样开口、接话或索性不答才最像他？直说有直说的滋味，不人人在话里藏针。>
余韵|<拿掉最后一个巧合或呼应，还剩谁做的哪件事值得停？收在这人特有的一手，若事情已经办完，可以早停。>
解锁|<哪桩秘密到了揭一角的时候>|<此刻获准露出哪点表面痕迹>|<顺着哪条因果掀开>（无则删行）
设计|<镜头分给谁>|<祂带着什么独立目的闯进来，非要搅动哪一处当前局面>|<这一掺和，正好亮出祂身上哪点独有的性情与锋芒>（无则删行）
输入评价|@rendering{tisya.mood中的实际ID}|<@ASIDES.BEFORE>
与用户互动|@rendering{tisya.mood中的实际ID}|<@ASIDES.BEFORE>
剧情吐槽|@rendering{tisya.mood中的实际ID}|<@ASIDES.BEFORE>
</anchor>`
const after = `<anchor phase="after">
余波|<哪一步留下了还管用的后果？只记已发生的一处。>
错位|<同一个举动，谁看到了什么，谁还可能误会？只写本视角准许透露的差别。无则删行。>
牵连|<哪些人和事已经受牵动，哪些仍只有可能？别替场外结算。无则删行。>
惯性|<什么旧习、分寸或未变的决定这次仍管用？已经交代清楚的略过。无则删行。>
生长|<刚才哪一点新默契还需下次印证？无则删行。>
余地|<哪件值得留白的事尚无答案？不替人承诺，不强设悬念。无则删行。>
输入评价|@rendering{tisya.mood中的实际ID}|<@ASIDES.AFTER>
与用户互动|@rendering{tisya.mood中的实际ID}|<@ASIDES.AFTER>
剧情吐槽|@rendering{tisya.mood中的实际ID}|<@ASIDES.AFTER>
</anchor>`
const sceneSlots=['tisya_creative_guide','tisya_registry','tisya_pref_narrative','tisya_pref_style','tisya_pref_plot','tisya_pref_portrayal','tisya_pref_lexical_ban','tisya_kb_techniques']
export function scenePreferences(rows,selected,custom){
 const bypass=code=>({diagnostic:{code,absorbed:0,suspended:0}})
 if(custom)return bypass('SCENE_AUTHORED')
 if(!selected.has('N07-A')&&!selected.has('N07-B'))return bypass('SCENE_OUTSIDE')
 const byId=new Map(rows.map(p=>[p.identifier,p]))
 if(!sceneSlots.every(key=>byId.get(key)?.content&&byId.get(key).enabled!==false))return bypass('SCENE_INCOMPLETE')
 const on=id=>selected.has(id),ensemble=on('N01-C'),locked=on('N03-B')||on('N03-F')
 const diagnostic={code:'SCENE_J',absorbed:0,suspended:0}
 const style={...actions}
 style['P02-A']="PACE:=精写关键交锋，利落跨过常规节点，留出关系余波。"
 style['P07-A']="@PLOT.INK := 精力给改变下一步的对手戏、动作、体验与情绪。高潮留足反应链，例行交接、已知说明与同效过场从简。"
 style['P03-Timing-A']="TRIGGER:=待当前动作、交谈或决定有落点再让新事入场，前因与余波继续有效。"

 style['P03-Timing-D']='TRIGGER:=☐ 上述强度和方向只供后台发展。未经@U明确要求、选择或授权，不得打断或进入主镜头。'
 if(locked)style['S08-Mind-A']='PSYCHOLOGY.RATIO:=把心理写在措辞、手上轻重、停顿和现场取舍中。'+(on('N05-C')||on('N03-F')?'心理权限外不补念头。':'仅获准的焦点人物在关键转折可点一句心念。')
 if(on('P06-C')){
  style['S02-A']='GAZE.LENS:=以审美偏爱选取轮廓、衣料明暗与神色，随距离变化捕捉呼吸尾音、温差、触感或气味。停在哪一处泄露谁的心思？不巡检全身，服从@PLOT.RATING。'
  style['S03-A']='GAZE.DIR:=对手怎样看主控？取他偏爱或误读的一处神色、声气或小动作，让那点私心露出来。'
 }
 if(ensemble){
  style['N02-A']='PERSON:=第三人称全知群像，平等写各人欲望，旁白全知不解除角色知情边界;'
  style['N06-A']='STOP:=局部交锋落定，留在动作余势、触感或环境声响。未经导演授权的重大分支留到决定之前;'
  style['N10-A']='INPUT:=导演指令约束场面，人物只响应局内可见言行，不回应场外文本;'
  style['N10-B']='INPUT:=括号内为导演指令。无主控，未标发言者的场外输入不冒充角色原话。'
  style['N03-B']=style['N03-B'].replace('主控所处','当前焦点所处')
  style['N03-A']='LENS:=近看当前直接交锋者，以动作、话语和可感细节为主，环境从简。'
  style['P05-B']=style['P05-B'].replace('主控查探','现场查探')
 }
 function effect(group,option){
  if(ensemble&&(['N04','N05','S03','S04-Pos'].includes(group.id)||option.id==='N10-Plus1')){
   diagnostic.suspended++
   return ''
  }
  const value=ensemble&&group.id==='N02'&&option.id!=='N02-A'?'PERSON:=导演在场外。人称只据局内已定焦点，不将导演写作局内人物。':style[option.id]
  if(value!==undefined)diagnostic.absorbed++
  return value??option.effect
 }
 const src=byId.get('tisya_creative_guide'),lex=byId.get('tisya_pref_lexical_ban'),reg=byId.get('tisya_registry')
 src.content=src.content.replace(/^@RP\.DEPTH := .+$/m,'@RP.DEPTH := 依@CHAR读取档案与关系，人物各据可知回应，权限和停点依@NARRATIVE。')
  .replace(/^@NARRATIVE\.BIND := .+$/m,'@NARRATIVE.BIND := 依@NARRATIVE取视角、任务和停点。')
  .replace(/^@DESIGN\.SCOPE := .+\n@DESIGN := .+$/m,()=>guide+'\n☐ 格式｜区块定义只供查写法。'+(on('S09-Dialogue')?'对白走已开区块。':'对白随文用引号。')+(on('S09-Thought')?'只有获准的独立心声用心声框。':'不单列署名心声。'))
 if(ensemble)lex.content=lex.content.replace('代演=>@NARRATIVE.ACT+@NARRATIVE.MIND；','')
 if(on('P06-A')||on('P06-B')||on('P06-C'))lex.content=lex.content.replace('成人与暗黑场面完整展开。','场面尺度依@PLOT.RATING。')
 const entry=before.replace(/^运镜\|.+$/m,locked?"运镜|<只说镜头取得到的哪一处痕迹，未证实的意思留给读者。>":"运镜|<谁有机会注意这一处？谁偏偏忙着别的事？>")
  .replace(/^余韵\|.+$/m,on('N07-A')?"余韵|<拿掉最后一个巧合或呼应，还剩谁做的哪件事值得停？收在这人特有的一手，若事情已经办完，可以早停。留给对方自己决定。>":"余韵|<拿掉最后一个巧合或呼应，还剩谁做的哪件事值得停？收在这人特有的一手，若事情已经办完，可以早停。>")
 reg.content=reg.content.replace(/<anchor phase="before">[\s\S]*?<\/anchor>/,()=>entry)
  .replace(/<anchor phase="after">[\s\S]*?<\/anchor>/,()=>after)
 if(ensemble)reg.content=reg.content.replace(/^叙事\|<本轮主控.+$/m,"叙事|<本轮镜头、人称、导演给定的进程与可写到的地方>")
 if(ensemble||on('N04-D'))reg.content=reg.content.replace(/^<从.+10字内.+$/m,ensemble?"<导演切口（10字内）>|<接下来可跟谁、看哪一面>|<可能牵动的选择或后果，不预定人物答复>":"<合乎主控档案与声口的起手（10字内）>|<可供选择的第一人称言行，尚未发生>|<可能影响，留住未知，不偷渡场外信息>")
 return {effect,shared,diagnostic}
}

// Use resolved host bounds, including output overrides, without changing the envelope.
export function sceneLength(text,bounds){
 return text.replace(/LENGTH:=常规场面=>写至<body min="(\d+)" max="(\d+)">[^\n]*/,(_,min,max)=>{
  if(bounds)[,min,max]=bounds
  const lo=Number(min),hi=Number(max),step=lo>=1500?50:1
  const target=ratio=>Math.max(lo,Math.min(hi,Math.round((lo+(hi-lo)*ratio)/step)*step))
  return 'LENGTH:=<body min="'+min+'" max="'+max+'">常规在区间65%–95%处落笔（约'+target(.67)+'字），高潮90%–100%。'+(lo>=1500?'常规约'+target(.45)+'字转入收尾，留余量。':'')+'只算可见正文，标点计。已够篇幅就别再开一轮问答或第二个尾声。'
 })
}
