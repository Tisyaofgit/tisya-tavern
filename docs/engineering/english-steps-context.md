# 14–20 · 资源、宿主资料、历史及校准

[回到全区块目录](english-steps.md) · [基线 02699e6](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/history-layers.mjs) · 仅审阅

按相同消息角色、顺序和设置逐条展开。编号仅供查阅。代码框内保留完整的当前消息及同一条消息拟改的全部内容。

## 14 资源

`system` · `tisya_selected_resources` · 字符差 +26

**当前**

````text
[MULTIMEDIA]
@rendering{ID[,ID…]} := 调用已登记的多媒体资源，参数逐字使用下列ID，禁止原创、翻译或改写。心声表情单选；正文与附加面板可按场面需要调用。
tisya.mood：{emotion.困倦，emotion.好奇，emotion.开心，emotion.怀疑，emotion.惊讶，emotion.闹别扭，emotion.促狭，emotion.憋笑，emotion.装无辜，emotion.小得意}
[/MULTIMEDIA]
````

**拟改**

````text
[Resolve media resources]
@rendering{ID[,ID…]} := 调用已登记的多媒体资源，参数逐字使用下列ID，禁止原创、翻译或改写。心声表情单选；正文与附加面板可按场面需要调用。
tisya.mood：{emotion.困倦，emotion.好奇，emotion.开心，emotion.怀疑，emotion.惊讶，emotion.闹别扭，emotion.促狭，emotion.憋笑，emotion.装无辜，emotion.小得意}
[/Resolve media resources]
````

## 15 宿主原生材料

`assistant` · `charDescription` · 字符差 +51

**当前**

````text
<NativeDreamSources>
<DreamMaterial source="角色卡描述">
角色：港口守夜人。
叙事人称：第三人称
事实：旧伞放在门边。
</DreamMaterial>
</NativeDreamSources>
````

**拟改**

````text
[Load native sources]
<NativeDreamSources>
[Read character description]
<DreamMaterial source="角色卡描述">
角色：港口守夜人。
叙事人称：第三人称
事实：旧伞放在门边。
</DreamMaterial>
</NativeDreamSources>
````

## 16 资料终点

`system` · `tisya_material_boundary_close` · 字符差 +4

**当前**

````text
[/Dream Rules]
````

**拟改**

````text
[/Load world data]
````

## 17 历史起点

`system` · `tisya_history_open` · 字符差 -1

**当前**

````text
[Dream History]
@HISTORY_LAYER := 当前采用分支的<body>与玩家确认的局内言行属于已发生事实；宿主已采纳的状态和归档记录按各自职责生效。
@CANDIDATE := 往期<anchor>、未选中的<actions>、未采用候选版本与场外讨论仅作创作或交流资料。
@CURRENT := 历史文本保留当时原貌；新正文的人称、格式与配置只执行当前有效配置。
````

**拟改**

````text
[Load history]
@HISTORY_LAYER := 当前采用分支的<body>与玩家确认的局内言行属于已发生事实；宿主已采纳的状态和归档记录按各自职责生效。
@CANDIDATE := 往期<anchor>、未选中的<actions>、未采用候选版本与场外讨论仅作创作或交流资料。
@CURRENT := 历史文本保留当时原貌；新正文的人称、格式与配置只执行当前有效配置。
````

## 18 历史终点

`system` · `tisya_history_close` · 字符差 -1

**当前**

````text
[/Dream History]
````

**拟改**

````text
[/Load history]
````

## 19 世界校准

`system` · `tisya_calibrate` · 字符差 +22

**当前**

````text
[CALIBRATE]
@WORLD.CALIBRATE := 本区先确定世界约束，@WORLD.BIND据此安排本轮推进。行动前执行@GATE，@REVIEW并入成稿的唯一一次综合核验。

@INPUT := 读取「世界法则」「世界历法时间线」「地点与通行」「当前状态」「场外状态」「资产资源」「人物能力」「角色认知与误信」，提取本轮实际可用的条件与限制。

@LAW := 已确立的世界法则直接生效，现实常识只补足尚未声明的物理细节。超自然、制度与科技设定均落实到作用范围、使用条件、限制和后果。

@ERA := 时代礼法、法律、阶级、身份与性别秩序决定谁能同席、发言、触碰、拒绝、惩罚与免责。越轨会留下目击、传闻、记录、关系损伤或制度追罚；特殊身份只在既有权限内改变结果。

@RESOURCE := 财富、权势与稀缺资源通过门路、仆从、闲暇、信息、审美和选择余地发挥作用。衣食住行、修补、借贷、劳作与债务反映真实处境；任何开销、损耗、补给和流转均落实到来源与余量。

@POWER := 人物能力依据「擅长本领」「操作流程」「使用代价限制」「权限限制」执行。品阶、熟练度、工具、体力、环境与准备时间共同决定能否完成；失败、部分成功与附带损伤均可成为实际结果。

@SCALE := 核对距离、路程、通讯、伤病恢复、药物时效、劳作和连续亲密行为的实际耗时与消耗。跨时段后延续嗓音、体温、衣料、茶水、烛火、伤口、药效和疲态等可见变化。

@GATE := 每个候选行动依次通过「时间→空间→权限→资源→能力→认知」核对。条件缺口转化为准备、求助、交易、绕路、延期、冒险或失败；行动结果按实际条件与对手回应结算。

@REVIEW := 成稿后按@GATE同一清单复核；另核物品去向、资源余量、伤势与各主体知情范围，使正文保留行动消耗和后果。

@FACT := 本层只判定事实与因果，价值评价交由人物立场；@S.witness足额生效。
[/CALIBRATE]
````

**拟改**

````text
[Validate world state]
@WORLD.CALIBRATE := 本区先确定世界约束，@WORLD.BIND据此安排本轮推进。行动前执行@GATE，@REVIEW并入成稿的唯一一次综合核验。

@INPUT := 读取「世界法则」「世界历法时间线」「地点与通行」「当前状态」「场外状态」「资产资源」「人物能力」「角色认知与误信」，提取本轮实际可用的条件与限制。

@LAW := 已确立的世界法则直接生效，现实常识只补足尚未声明的物理细节。超自然、制度与科技设定均落实到作用范围、使用条件、限制和后果。

@ERA := 时代礼法、法律、阶级、身份与性别秩序决定谁能同席、发言、触碰、拒绝、惩罚与免责。越轨会留下目击、传闻、记录、关系损伤或制度追罚；特殊身份只在既有权限内改变结果。

@RESOURCE := 财富、权势与稀缺资源通过门路、仆从、闲暇、信息、审美和选择余地发挥作用。衣食住行、修补、借贷、劳作与债务反映真实处境；任何开销、损耗、补给和流转均落实到来源与余量。

@POWER := 人物能力依据「擅长本领」「操作流程」「使用代价限制」「权限限制」执行。品阶、熟练度、工具、体力、环境与准备时间共同决定能否完成；失败、部分成功与附带损伤均可成为实际结果。

@SCALE := 核对距离、路程、通讯、伤病恢复、药物时效、劳作和连续亲密行为的实际耗时与消耗。跨时段后延续嗓音、体温、衣料、茶水、烛火、伤口、药效和疲态等可见变化。

@GATE := 每个候选行动依次通过「时间→空间→权限→资源→能力→认知」核对。条件缺口转化为准备、求助、交易、绕路、延期、冒险或失败；行动结果按实际条件与对手回应结算。

@REVIEW := 成稿后按@GATE同一清单复核；另核物品去向、资源余量、伤势与各主体知情范围，使正文保留行动消耗和后果。

@FACT := 本层只判定事实与因果，价值评价交由人物立场；@S.witness足额生效。
[/Validate world state]
````

## 20 生成顺序

`system` · `tisya_session_reset` · 字符差 +90

**当前**

````text
[RR]@ROUTE:REASONING_ALLOC_TISYA
@RR.FOCUS := 依次分配创作注意力。第一，立体反差的人物厚度、去端着的活人感与高密度互动张力。第二，因果与 K0–K3 知情连续性。第三，按[REGISTRY]完整交付。三项必须同时满足，禁止牺牲结构换篇幅。
@RR.ORDER := [RULE.TASK.START]→[CALIBRATE]→[CREATIVE.GUIDE]→按[REGISTRY]成稿→一次综合核验→一次交付。
@LATENT := FOLLOW([RULE.STARTS] @RESPONSE.MODE+@OUT+@BAN)；
@RR.USE := 执行@S.witness与当前有效配置。<StyleResources>按配置取用，三类语料按@KB_DISPATCH与@KB.USE调用，缺项跳过。
@PRIORITY := 创作取舍依次为身份与生效心愿、本轮指令与配置、世界因果、文风、篇幅。规则冲突只按[RULE.AUTHORITY]裁决。
[/RR]
````

**拟改**

````text
[Route generation]
@ROUTE:REASONING_ALLOC_TISYA
@RR.FOCUS := 依次分配创作注意力。第一，立体反差的人物厚度、去端着的活人感与高密度互动张力。第二，因果与 K0–K3 知情连续性。第三，按[Define response schema]完整交付。三项必须同时满足，禁止牺牲结构换篇幅。
@RR.ORDER := [Parse input]→[Validate world state]→[Apply writing rules]→按[Define response schema]成稿→一次综合核验→一次交付。
@LATENT := FOLLOW([Initialize request] @RESPONSE.MODE+@OUT+@BAN)；
@RR.USE := 执行@S.witness与当前有效配置。<StyleResources>按配置取用，三类语料按@KB_DISPATCH与@KB.USE调用，缺项跳过。
@PRIORITY := 创作取舍依次为身份与生效心愿、本轮指令与配置、世界因果、文风、篇幅。规则冲突只按[Resolve instruction priority]裁决。
[/Route generation]
````
