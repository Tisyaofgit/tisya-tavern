# FORM-02 · 真实回复分组与字段填写审阅稿

先行版 `caadc73`，2026-12-12。以下五处已确认，先行版 `c5efcef` 已发布。仅摘录两次原生请求中与故障相关的公共协议。

零轮原档有 16 条缺号。调用既有显式迁移后，待编号为零，实际出站包含 4 个不同的人物专号。两次独立首轮均正常结束，均未通过保存校验。两次归档都以无分组标题的第 19 行开始。第二次另有 8 个当前表单问题，涉及规则、数量、数值、条件和引用。两次都未采纳。未验证跨轮或来信命中。

## 范围

主回复的表单材料槽 `tisya_material_cell_prompts` 和输出骨架 `tisya_registry`。补上已有引用的标签，移除容易照抄的裸行示例，在输出位置就近说明表头与类型。保持当前读写权限、三块归属、启用范围、叙事和角色指引、表号、字段、校验、计费模型和模板顺序。保留用户自定义文本。以下各项上方为实测原文，下方为拟改全文段。

## 1. engine/reply-form-ownership.mjs · CELLS_PROTOCOL

原文

```text
<cells> 填当前状态、本轮业务变化及新人物档案；状态依据可标 | Pn，任务保留接受证据。
```

拟改

```text
[CELL_PROMPTS]
<cells> 填当前状态、本轮业务变化及新人物档案；状态依据可标 | Pn，任务保留接受证据。
```

## 2. engine/reply-form-ownership.mjs · ARCHIVE_PROTOCOL 证据行

原文

```text
每个新增／修订分组至少在一条依据字段行末标 | Pn，如 19：旅人把信交给船夫 | P3；跨段用 | P3..P5，分散段用 | P3、P7。段号取自本轮 <body>。
```

拟改

```text
每组先写标题，再按该表行号填写；至少一条依据字段行末标 | Pn。单段用 | P3，跨段用 | P3..P5，分散段用 | P3、P7。段号取自本轮 <body>。
```

## 3. tables/foundation/engine.js · sharedInstructions 仅主回复

原文

```text
<cells> 使用下列分组简表：
```

拟改

```text
<cells>、<archive>、<proposals> 各用 [FORM.ALL_TABLES] 中本块名下的分组简表。
```

## 4. presets/Tisya-Matrix.json、presets/Tisya.json · tisya_registry

原文

```text
<cells>
按[CELL_PROMPTS]与@FORM.OWN填cells。
</cells>
```

拟改

```text
<cells>
按[CELL_PROMPTS]与@FORM.OWN填cells。每组首行写【表名／本批序号】或照抄已有【表单编号】。只填本表开放行，逐行核对编号、类型、枚举和引用；缺依据按@MISSING处理。
</cells>
```

## 5. presets/Tisya-Matrix.json、presets/Tisya.json · tisya_registry

原文

```text
<archive>
按[CELL_PROMPTS]与@FORM.OWN填archive并记录正文P段号。
</archive>
```

拟改

```text
<archive>
按[CELL_PROMPTS]与@FORM.OWN填archive。每组首行写【表名／本批序号】或照抄已有【表单编号】，下接本表的“行号：值 | P段号”。双层历史事件归入本块。
</archive>
```

## 复验

核对源文件、编译产物、已安装原厂预设及自定义文本。使用同一已编号零轮档，检查最终消息中的标签和约束各一次、材料顺序和令牌变化。逐轮核对表单、扩展、归档、采纳和跨轮回读。首错停测，修复后从零轮重来。
## 小剧场漏发复核

旧编译物含“当前轮没有符合范围和时间线的角色时，跳过小剧场。”以及空候选提前返回。界面说明已删。开启时，空候选使用所选角色范围，不提供空数组。已有候选时保留原名单，关闭仍不发出指令。旧编译物在该条件下无对应段落。以下是截图设置下 `engine/theater.mjs` 的实际新段。

```text
小剧场：本轮在 <extra> 内追加一个 <theater title="小标题">纯叙事文本</theater>。小标题用 1 至 6 个字，正文约 300 字。
优先写人物反差与萌点；内容方向 "轻松诙谐，丰富人设，日常塑造"。从另一位在场参与者的视角回看本事件，遵守该角色的知情范围。
涉及角色：主控和互动角色。遵守主控权限；小剧场独立于正文，不推进主时间线或提交状态。
```

实测发送一次，原生宿主收到一段小剧场，点击展开后 5 段可读，去除空白后与回复一致。归档已生成分组标题。首次校验 7 处当前表单问题、1 处归档问题。修复同批人物自身引用后，在原始回复上复核为 5 处当前表单问题、1 处归档问题。未采纳。

## 第二批 · 待确认

本轮只涉及类型指引和新事件短码。实际表单材料与输出骨架之间隔着超过 42 万字符的原卡材料。去掉“来源前缀统一”造成的歧义，在输出位置就近重申失败的字段格式。保留读写权限、三块归属、正文风格、角色选择和时间线。无新增调用、表、字段或解析方式。以下为先行版实测原文及拟改全文段。

### 1. tables/foundation/engine.js · sharedInstructions · 仅主回复

原文

```text
6 @TYPE := 时间、数量、年龄、枚举和JSON按字段声明填写；观察证据只取本轮<body>段号；来源前缀统一“描述：”。时间名称或模糊时间写原文，不推算历法、精确时刻或到期触发。
```

拟改

```text
6 @TYPE := 各行按本表字段声明填写。@OBS 写“是，P段号”或“否，P段号”，依据只取本轮<body>，判断不了填 ?。@RULE、@EFFECT 的原文用“描述：”起头。@REF 只写目标表已登记或同批建立的名称。时间原文填 @TIME，时间锚身份只引用已有时间锚。时间名称或模糊时间写原文，不推算历法、精确时刻或到期触发。
```

### 2. presets/Tisya-Matrix.json、presets/Tisya.json · tisya_registry · cells

原文

```text
<cells>
按[CELL_PROMPTS]与@FORM.OWN填cells。每组首行写【表名／本批序号】或照抄已有【表单编号】。只填本表开放行，逐行核对编号、类型、枚举和引用；缺依据按@MISSING处理。
</cells>
```

拟改

```text
<cells>
按[CELL_PROMPTS]与@FORM.OWN填cells。每组首行写【表名／本批序号】或照抄已有【表单编号】。只填本表开放行，逐行核对编号、类型、枚举和引用；缺依据按@MISSING处理。@OBS 只填是或否加中文逗号和本轮P段号，未知填 ?；@RULE 原文写“描述：原文”；@REF 只引用对应表的名称。
</cells>
```

### 3. presets/Tisya-Matrix.json、presets/Tisya.json · tisya_registry · archive

原文

```text
<archive>
按[CELL_PROMPTS]与@FORM.OWN填archive。每组首行写【表名／本批序号】或照抄已有【表单编号】，下接本表的“行号：值 | P段号”。双层历史事件归入本块。
</archive>
```

拟改

```text
<archive>
按[CELL_PROMPTS]与@FORM.OWN填archive。每组首行写【表名／本批序号】或照抄已有【表单编号】，下接本表的“行号：值 | P段号”。双层历史事件归入本块。新事件省略第3行，短码由程序分配；续接事件照抄本轮已有事件编号。
</archive>
```
