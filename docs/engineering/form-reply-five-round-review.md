# FORM-02 · 真实回复分组与字段填写审阅稿

先行版 `caadc73`，2026-12-12。待确认，先行版当前仍使用原文。仅摘录两次原生请求中与故障相关的公共协议。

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