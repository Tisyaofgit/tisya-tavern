# 按需区块 · 世界书、身份、扩展和原文

[回到全区块目录](english-steps.md) · [基线 02699e6](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/history-layers.mjs) · 仅审阅

这些分支按各自设置独立生成。每组使用同一份合成输入逐字对照，不把它们当作同一轮全部开启。论坛和弹幕共用一份证据，保留同一份 JSON。世界线中未启用的功能不补发。

## 绑定故事主角

`engine/config.mjs`

**当前**

````text
[USER.IDENTITY]
故事主角：阿青
守夜人，熟悉港口。
[/USER.IDENTITY]
````

**拟改**

````text
[Load player identity]
故事主角：阿青
守夜人，熟悉港口。
[/Load player identity]
````

## 契约者心愿

`engine/config.mjs`

**当前**

````text
[CONTRACTOR.WISH]
@U 为屏幕外的契约者与读者。
@WISH.GOAL := @WISH.ACTIVE非空 => 本轮最高情感代偿目标; APPLY(世界因果+场面调度+对手戏张力)
今晚去看渡口。
[/CONTRACTOR.WISH]
````

**拟改**

````text
[Read user wishes]
@U 为屏幕外的契约者与读者。
@WISH.GOAL := @WISH.ACTIVE非空 => 本轮最高情感代偿目标; APPLY(世界因果+场面调度+对手戏张力)
今晚去看渡口。
[/Read user wishes]
````

## 选用的用户偏好

`engine/preferences.mjs`

**当前**

````text
[USER.PREFERENCES]
用户偏好：港口
留意潮声。
[/USER.PREFERENCES]
````

**拟改**

````text
[Load user preferences]
用户偏好：港口
留意潮声。
[/Load user preferences]
````

## 世界线

`engine/worldline-config.mjs`

**当前**

````text
[WORLDLINE.CONFIG]
世界线：尚未确认
角色是否存在由世界配置决定；状态栏由程序按世界方案渲染，不在正文复抄字段。
[/WORLDLINE.CONFIG]
````

**拟改**

````text
[Load worldline configuration]
世界线：尚未确认
角色是否存在由世界配置决定；状态栏由程序按世界方案渲染，不在正文复抄字段。
[/Load worldline configuration]
````

## 原生显示组件

`engine/display-format.mjs`

**当前**

````text
[NATIVE.DISPLAY.FORMATS]
当前允许的显示正则可明确识别以下标签组。仅在本轮角色卡、世界书或用户要求该组件时输出，内容和字段顺序沿用对应格式定义；独立面板完整同组放在 extra，正文内联组件保留在 body。未定义的内容不从正则猜补。
组1：<note> </note>
[/NATIVE.DISPLAY.FORMATS]
````

**拟改**

````text
[Load display formats]
当前允许的显示正则可明确识别以下标签组。仅在本轮角色卡、世界书或用户要求该组件时输出，内容和字段顺序沿用对应格式定义；独立面板完整同组放在 extra，正文内联组件保留在 body。未定义的内容不从正则猜补。
组1：<note> </note>
[/Load display formats]
````

## 论坛与弹幕

`engine/extension-generation.mjs`

**当前**

````text
[EXTENSION.CONFIG]
{"evidence":{"E1":{"kind":"scene","text":"渡口刚刚宣布开市。","scope":"public"}},"views":[{"view":"forum","kinds":["forum"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"sources":[{"source":"F1","name":"路人广场","identity":"路过的观众","style":"闲聊盖楼","voice":"口语，爱追问","focus":"反常小事和现场反应","access":{"mode":"public","channels":"公开场景、已发公告"},"evidence":["E1"],"posts":3,"replies":{"mode":"per_post","count":6},"postChars":[60,160],"replyChars":[5,60]},{"source":"F2","name":"匿名业内组","identity":"匿名同行","style":"举证纠错","voice":"先讲具体操作，再争判断","focus":"设备与收音","access":{"mode":"public","channels":"公开场景、已发布回放"},"evidence":["E1"],"posts":3,"replies":{"mode":"total","count":6},"postChars":[90,240],"replyChars":[10,100]}]},{"view":"danmaku","kinds":["danmaku"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"sources":[{"source":"D1","name":"直播间","identity":"直播观众","style":"短句接梗","voice":"脱口而出","focus":"镜头边缘","access":{"mode":"public","channels":"公开场景"},"evidence":["E1"],"count":12,"chars":[2,18]},{"source":"D2","name":"舞台考据组","identity":"追演出的老观众","style":"逐帧考据","voice":"对照旧场次再判断","focus":"走位和声部变化","access":{"mode":"public","channels":"公开场景、已发布回放"},"evidence":["E1"],"count":4,"chars":[6,28]}]}],"rules":["逐组按 source 和 evidence 编号取材。public 只看本组获准的公开渠道。levels 另可用本组明确列出的秘密级别，各级互不包含。all 仅限用户单独授权的本组，可知当前分支截至发言时已发生的秘密、角色心声、私信与幕后记录。权限不明不使用。","身份、口吻、关注点和高维称谓不授予权限。禁止引用未到时点的内容、其他来源独有材料或未列入本组 evidence 的叙事信息。各组发言不转授其他来源或局内角色知情。","按各组画风写不同人，允许误会、纠正、追问和跑题。传闻标明出处，猜测保留疑问。","每帖一个论坛区块，标题与主帖分填 title、text，回帖逐条关联本帖。per_post 为每帖回帖数，total 为本组本轮回帖总数。弹幕按组建区块，逐条对应已播时点或公开段落。","区块的 source_key 填本组 source。各组独立计数，字数区间只计单条可见正文。获准依据不足时少发或省略。","观众模板不是已存在的角色或真实在线人数。","内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。","多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。"]}
[/EXTENSION.CONFIG]
````

**拟改**

````text
[Load extension configuration]
{"evidence":{"E1":{"kind":"scene","text":"渡口刚刚宣布开市。","scope":"public"}},"views":[{"view":"forum","kinds":["forum"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"sources":[{"source":"F1","name":"路人广场","identity":"路过的观众","style":"闲聊盖楼","voice":"口语，爱追问","focus":"反常小事和现场反应","access":{"mode":"public","channels":"公开场景、已发公告"},"evidence":["E1"],"posts":3,"replies":{"mode":"per_post","count":6},"postChars":[60,160],"replyChars":[5,60]},{"source":"F2","name":"匿名业内组","identity":"匿名同行","style":"举证纠错","voice":"先讲具体操作，再争判断","focus":"设备与收音","access":{"mode":"public","channels":"公开场景、已发布回放"},"evidence":["E1"],"posts":3,"replies":{"mode":"total","count":6},"postChars":[90,240],"replyChars":[10,100]}]},{"view":"danmaku","kinds":["danmaku"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"sources":[{"source":"D1","name":"直播间","identity":"直播观众","style":"短句接梗","voice":"脱口而出","focus":"镜头边缘","access":{"mode":"public","channels":"公开场景"},"evidence":["E1"],"count":12,"chars":[2,18]},{"source":"D2","name":"舞台考据组","identity":"追演出的老观众","style":"逐帧考据","voice":"对照旧场次再判断","focus":"走位和声部变化","access":{"mode":"public","channels":"公开场景、已发布回放"},"evidence":["E1"],"count":4,"chars":[6,28]}]}],"rules":["逐组按 source 和 evidence 编号取材。public 只看本组获准的公开渠道。levels 另可用本组明确列出的秘密级别，各级互不包含。all 仅限用户单独授权的本组，可知当前分支截至发言时已发生的秘密、角色心声、私信与幕后记录。权限不明不使用。","身份、口吻、关注点和高维称谓不授予权限。禁止引用未到时点的内容、其他来源独有材料或未列入本组 evidence 的叙事信息。各组发言不转授其他来源或局内角色知情。","按各组画风写不同人，允许误会、纠正、追问和跑题。传闻标明出处，猜测保留疑问。","每帖一个论坛区块，标题与主帖分填 title、text，回帖逐条关联本帖。per_post 为每帖回帖数，total 为本组本轮回帖总数。弹幕按组建区块，逐条对应已播时点或公开段落。","区块的 source_key 填本组 source。各组独立计数，字数区间只计单条可见正文。获准依据不足时少发或省略。","观众模板不是已存在的角色或真实在线人数。","内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。","多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。"]}
[/Load extension configuration]
````

## 已确认记录与时间轴原文

`engine/history-layers.mjs 和 engine/narrative-recall.mjs`

**当前**

````text
<history_record>
约定在渡口见面。

统一时间轴召回
e07〈渡口主线〉[雪夜] 第 2 层 P1
青鹭三叩是暗号。
</history_record>
````

**拟改**

````text
<history_record>
[Read confirmed records]
约定在渡口见面。

[Recall timeline passages]
e07〈渡口主线〉[雪夜] 第 2 层 P1
青鹭三叩是暗号。
</history_record>
````

## 有数据才出现的表单分段

这些只比较程序生成的标题。记录编号、字段、审核指令、关系目标和证据逐字保留，空段整段省略。

| 当前程序标题 | 拟用步序标记 | 保留条件 |
| --- | --- | --- |
| 可修订或引用的已有记录 | `[Load existing record references]` | 只列可修订或引用的记录 |
| 近期回复中的关联名称 | `[Load recent reference names]` | 仅供关联，事实依据仍须见原文 |
| 明细随所属记录填写 | `[Load child record fields]` | 明细随所属记录填写 |
| 待打回重绘提案 | `[Read pending proposal revisions]` | 沿用已有提案分组，只按用户指令修正，不得直接生效 |

下方 26 个资料槽逐项列出完整分段。场景、人物、主角、位置和在场状态来自合成记录，其余使用同一条合成文本调用 narrativeSection 核实区块外壳。这里只比较分段，不代表所有资料都允许在同一轮出站。

## tisya_material_rule_material

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<RuleMaterial>
港口记录。
</RuleMaterial>
````

**拟改**

````text
[Read world rules]
<RuleMaterial>
港口记录。
</RuleMaterial>
````


## tisya_material_world_context

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<WorldContext>
港口记录。
</WorldContext>
````

**拟改**

````text
[Load world context]
<WorldContext>
港口记录。
</WorldContext>
````


## tisya_material_faction_context

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<FactionContext>
港口记录。
</FactionContext>
````

**拟改**

````text
[Load factions]
<FactionContext>
港口记录。
</FactionContext>
````


## tisya_material_asset_context

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<AssetContext>
港口记录。
</AssetContext>
````

**拟改**

````text
[Load assets]
<AssetContext>
港口记录。
</AssetContext>
````


## tisya_material_location_context

来源为 `engine/narrative-material.mjs`。合成场景的实际投影如下。

**当前**

````text
<SceneAndSpace>
【Sc01】当前场景在候船棚。
天气天象：薄雾
</SceneAndSpace>
````

**拟改**

````text
[Load scene and location]
<SceneAndSpace>
【Sc01】当前场景在候船棚。
天气天象：薄雾
</SceneAndSpace>
````


## tisya_material_current_state

来源为 `engine/narrative-material.mjs`。合成场景的实际投影如下。

**当前**

````text
<CurrentState>
【Sp02】陆弥，木案旁。

【St01】离场人。
</CurrentState>
````

**拟改**

````text
[Read current state]
<CurrentState>
【Sp02】陆弥，木案旁。

【St01】离场人。
</CurrentState>
````


## tisya_material_offstage_state

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<OffstageState>
港口记录。
</OffstageState>
````

**拟改**

````text
[Read offstage state]
<OffstageState>
港口记录。
</OffstageState>
````


## tisya_material_pending_tasks

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<PendingTasks>
港口记录。
</PendingTasks>
````

**拟改**

````text
[Read pending tasks]
<PendingTasks>
港口记录。
</PendingTasks>
````


## tisya_material_player_archive

来源为 `engine/narrative-material.mjs`。合成场景的实际投影如下。

**当前**

````text
<PlayerArchive>
沈川

【Ch01】短期个人计划：主控详档
</PlayerArchive>
````

**拟改**

````text
[Load player record]
<PlayerArchive>
沈川

【Ch01】短期个人计划：主控详档
</PlayerArchive>
````


## tisya_material_persona_extensions

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<HoldingsAndInventory>
港口记录。
</HoldingsAndInventory>
````

**拟改**

````text
[Load inventory]
<HoldingsAndInventory>
港口记录。
</HoldingsAndInventory>
````


## tisya_material_card_extensions

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<CardExtensions>
港口记录。
</CardExtensions>
````

**拟改**

````text
[Load card extensions]
<CardExtensions>
港口记录。
</CardExtensions>
````


## tisya_material_cardflow

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<Cardflow>
港口记录。
</Cardflow>
````

**拟改**

````text
[Read card state]
<Cardflow>
港口记录。
</Cardflow>
````


## tisya_material_display_material

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<OutputMarkupProtocol>
港口记录。
</OutputMarkupProtocol>
````

**拟改**

````text
[Read display protocol]
<OutputMarkupProtocol>
港口记录。
</OutputMarkupProtocol>
````


## tisya_material_cast_registry

来源为 `engine/narrative-material.mjs`。合成场景的实际投影如下。

**当前**

````text
<CastRegistry>
离场索引：【Ch04】离场人
</CastRegistry>
````

**拟改**

````text
[Load cast registry]
<CastRegistry>
离场索引：【Ch04】离场人
</CastRegistry>
````


## tisya_material_focus_entities

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<FocusCast>
港口记录。
</FocusCast>
````

**拟改**

````text
[Select focus characters]
<FocusCast>
港口记录。
</FocusCast>
````


## tisya_material_present_entities

来源为 `engine/narrative-material.mjs`。合成场景的实际投影如下。

**当前**

````text
<PresentCast>
候船人

【Ch03】公开身份：暂避风的旅人
</PresentCast>
````

**拟改**

````text
[Load present characters]
<PresentCast>
候船人

【Ch03】公开身份：暂避风的旅人
</PresentCast>
````


## tisya_material_character_archives

来源为 `engine/narrative-material.mjs`。合成场景的实际投影如下。

**当前**

````text
<CharacterDossier>
陆弥

【Ch02】短期个人计划：因果详档

【Anc01】记忆锚点：敲木案
外显动作：焦点锚点证据
</CharacterDossier>
````

**拟改**

````text
[Load character records]
<CharacterDossier>
陆弥

【Ch02】短期个人计划：因果详档

【Anc01】记忆锚点：敲木案
外显动作：焦点锚点证据
</CharacterDossier>
````


## tisya_material_habit_anchors

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<HabitAnchors>
港口记录。
</HabitAnchors>
````

**拟改**

````text
[Read behavior cues]
<HabitAnchors>
港口记录。
</HabitAnchors>
````


## tisya_material_knowledge_material

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<KnowledgeLedger>
港口记录。
</KnowledgeLedger>
````

**拟改**

````text
[Read character knowledge]
<KnowledgeLedger>
港口记录。
</KnowledgeLedger>
````


## tisya_material_secret_material

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<DisclosedMaterial>
港口记录。
</DisclosedMaterial>
````

**拟改**

````text
[Read disclosed facts]
<DisclosedMaterial>
港口记录。
</DisclosedMaterial>
````


## tisya_material_memory_archive

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<TimelineSpine>
港口记录。
</TimelineSpine>
````

**拟改**

````text
[Read archived timeline]
<TimelineSpine>
港口记录。
</TimelineSpine>
````


## tisya_material_memory_summary

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<StageSummary>
港口记录。
</StageSummary>
````

**拟改**

````text
[Read stage summary]
<StageSummary>
港口记录。
</StageSummary>
````


## tisya_material_memory_excerpt

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<RecalledOriginal>
港口记录。
</RecalledOriginal>
````

**拟改**

````text
[Read recalled passages]
<RecalledOriginal>
港口记录。
</RecalledOriginal>
````


## tisya_material_event_context

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<EventContext>
港口记录。
</EventContext>
````

**拟改**

````text
[Load event context]
<EventContext>
港口记录。
</EventContext>
````


## tisya_material_calculation_result

来源为 `engine/narrative-material.mjs`。以“港口记录。”核对外壳。

**当前**

````text
<CalculationResult>
港口记录。
</CalculationResult>
````

**拟改**

````text
[Read calculation results]
<CalculationResult>
港口记录。
</CalculationResult>
````


## tisya_material_task_material

来源为 `engine/narrative-material.mjs`。精简宿主样本单独生成此项。

**当前**

````text
<TaskMaterial>
【Act01】ACTOR：阿青
</TaskMaterial>
````

**拟改**

````text
[Read task data]
<TaskMaterial>
【Act01】ACTOR：阿青
</TaskMaterial>
````
