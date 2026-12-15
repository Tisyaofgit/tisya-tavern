# 全请求英文步序 · 扩大对照稿

2026-12-15 · PERF-09 · [先行版 02699e6](https://github.com/Tisyaofgit/tisya-tavern/commit/02699e63f61061a47cd4edf8dbb6ee89b112ba03) · **仅供审阅，未接入**

主稿覆盖从请求初始化到最后交付的整条主回复。使用方括号和英文动词短语，涉及原话的三段保留输入、输出名称。步骤不写死数字，因为空槽会跳过，五个配置会合并。下方的序号用于定位。

本稿已收窄，仅采用[记忆注入分隔标记](memory-injection-markers.md)。其余命名保留现状。

## 先看发送顺序

同一份 Matrix 预设、同一份设置、同一组合成输入，固定宿主运行到 payloadReady 后读取最终 messages。启用 69 个预设位置，本例实际形成 28 条消息。原生消息的角色、位置、权限与当前一致。

| 顺序 | 用途 | 现行首标或入口 | 拟用步序 |
| --- | --- | --- | --- |
| 01 | 初始化请求 | `[RULE.STARTS]` | `[Initialize request]` |
| 02 | 裁定指令优先级 | `[RULE.AUTHORITY]` | `[Resolve instruction priority]` |
| 03 | 身份 | `[RULE.IDENTITY]` | `[Bind identities]` |
| 04 | 见证规则 | `[RULE.WITNESS]` | `[Apply witness rules]` |
| 05 | 回应者认领 | `[RULE.ATTEST]` | `[Verify speaker identity]` |
| 06 | 契约关系 | `[RULE.REL]` | `[Bind user role]` |
| 07 | 心愿与标签 | `[RULE.WISH]` | `[Resolve active wishes]` |
| 08 | 场景 | `[RULE.SCENE]` | `[Initialize scene]` |
| 09 | 输入与路由 | `[RULE.TASK.START]` | `[Parse input]` |
| 10 | 文风卡 | `<StyleResources>` | `[Load style resources]` |
| 11 | 技法与语料 | `@KB_DISPATCH` | `[Load writing examples]` |
| 12 | 资料起点 | `[Dream Rules]` | `[Load world data]` |
| 13 | 表单及全部简表 | `[CELL_PROMPTS]` | `[Load form schema]` |
| 14 | 资源 | `[MULTIMEDIA]` | `[Resolve media resources]` |
| 15 | 宿主原生材料 | `<NativeDreamSources>` | `[Load native sources]` |
| 16 | 资料终点 | `[/Dream Rules]` | `[/Load world data]` |
| 17 | 历史起点 | `[Dream History]` | `[Load history]` |
| 18 | 历史终点 | `[/Dream History]` | `[/Load history]` |
| 19 | 世界校准 | `[CALIBRATE]` | `[Validate world state]` |
| 20 | 生成顺序 | `[RR]` | `[Route generation]` |
| 21 | 创作与生效配置 | `[CREATIVE.GUIDE]` | `[Apply writing rules]` |
| 22 | 回复格式及字段 | `[REGISTRY]` | `[Define response schema]` |
| 23 | 上轮与本轮接续 | `上轮用户、上轮正文、本轮用户` | `[Previous round of input] 等三项` |
| 24 | 表单归属检查 | `表单归属核对` | `[Check form ownership]` |
| 25 | 交付核验 | `[FLOW]` | `[Validate response]` |
| 26 | 认领成稿 | `[COMMIT.READY]` | `[Commit draft]` |
| 27 | 准备交付 | `[PREPARE_STEP]` | `[Prepare delivery]` |
| 28 | 用户结束指令 | `开始响应吧。` | `[Deliver response]` |

## 逐条全文

每份对照都包含实际内容与完整拟稿。样例中的角色、世界和输入均为测试数据，不含用户交来的私人回复。

- [01–09 · 初始化、权重与输入](english-steps-rules.md)
- [10–12 · 文风、语料和资料边界](english-steps-resources.md)
- [13 · 表单、枚举和字段字典](english-steps-forms.md)
- [14–20 · 资源、宿主资料、历史及校准](english-steps-context.md)
- [21–22 · 创作配置和完整输出契约](english-steps-writing.md)
- [23–28 · 接续、核验、提交和末条](english-steps-delivery.md)
- [按需区块 · 33 组对照，含世界线、原文召回、论坛、弹幕和显示格式](english-steps-optional.md)
- [69 个预设位置、起止标记与回包格式的单独对照](english-steps-slots.md)

## 接续预览


````text
<recent_situation>
[Previous round of input]
推开门。

[Previous round of output]
门开了。

风停了。

雨落下。

[This round of input]
继续。
</recent_situation>
````

## 需要分开看待的三处

- **执行边界**　已有方括号标题和配对结束行一起改名，句中交叉引用同步更新。XML 资料外壳继续负责内容归属。程序在已知来源的位置标记资料，禁止对玩家输入、世界书正文、原文引用和历史消息做全局替换。像正文里提到 `<body>` 的例子，仍按所属区块读取。
- **最后一条**　主稿在“开始响应吧。”之前加 `[Deliver response]` 一行。原来的中文结束指令原样保留，末尾无新增文字。若末条保持整条原样，跳过第 28 项即可。
- **回包本身**　主稿保留 `<reply>`、`<body>`、`<archive>` 等现行标签。回包改成方括号的命名另放在[回包对照末表](english-steps-slots.md)，便于单独判断播放器、表单和历史读取的影响。

## 权限、内容与成本

| 核查点 | 拟稿效果 |
| --- | --- |
| 归属与权限 | 各条消息仍由原来的系统、助手或用户角色发送。权限优先级、任务资料来源、主控边界、秘密分级与采纳条件均不增删 |
| 写作指引 | 保留原有中文写作规则、口吻、人物、词汇限制、剧情与段落要求。仅标题、同名引用和公共字段语法的标题排版调整 |
| 触发 | 已启用且确有内容的区块才发。隐藏与停用项不新增标题。程序中的 @ 变量、DONE/REQUIRE、工具调用、表号、P 号、原生变量与 JSON 字段不重命名 |
| 用户存档 | 无需改写角色卡、世界书、历史消息、归档或手动文本。用户自改预设不得用整段覆盖的方式更新 |
| 成本 | 样例的 28 条 content 合计从 50,640 增至 51,693 个 Unicode 字符，增加 1,053 个，约 2.08%。不增加调用。本次未调用外部模型，实际令牌数和模型遵循效果待实测 |
| 测试范围 | 当前列为生产代码配合固定宿主样本的实际出站文本，拟改列为离线对照。额外分支采用独立合成样本，不算入该轮成本 |

## 实施前检查位置

- [预设与宏](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/config.mjs)、[分层与配置合并](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/request-layers.mjs)及[资料边界校验](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/narrative-source-policy.mjs)需同步核对开头、结尾、句中引用和合并位置。预设 identifier 保持原名。
- [叙事资料](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/narrative-material.mjs)、[历史](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/history-layers.mjs)、[召回](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/narrative-recall.mjs)与[宿主来源](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/native-source-layers.mjs)分别核对结构、转义及空槽。用户内容中的同名字样不能充当新边界。
- [动态表单](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/materials.mjs)、[表单归属](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/reply-form-ownership.mjs)、[扩展](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/extension-generation.mjs)与[最终请求](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/host.mjs)核对触发条件和单次落位。旧方括号名若留在判定条件中，可能跳过交付检查。
- 正式接入前需复核词条自定义保留、编译产物、授权关系、历史缺项、长世界书及扩展组合。用户确认前不发布英文步序。
