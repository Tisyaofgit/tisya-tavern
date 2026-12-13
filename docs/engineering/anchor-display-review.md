# 阅读修复 · 跳过模型照抄的锚点占位行

2026-12-14 · READ-05 · [改动前 ee06db5](https://github.com/Tisyaofgit/tisya-tavern/tree/ee06db5a6a6650eb89ff6213838585409c7965c5) → [先行版 e5675ba](https://github.com/Tisyaofgit/tisya-tavern/commit/e5675ba006a282a0d4d5eeb118a2130dd6aa8fd4)。版本显示沿用 archive.29，核对更新请看提交号。

## 故障与取舍

在合成回复中，把内置前置锚点的前六行模板逐字放回原位。尖括号内是中文写作提示，XML 读取在第一处报 `TISHA_OUTPUT_XML_TAG`。成对空标签和自闭合空标签都复现。移除占位行后，两种空标签都能读取。

按用户确认，`engine/config.mjs` 的 `REPLY_ENVELOPE_RULE` 在 `tisya_registry` 中仅删除「空机器区块在原位置使用对应自闭合标签，不保留同名外壳后再嵌套空标签。」这一句。没有补写新指令。保留前后锚点模板和 `cells`、`vars` 等机器块的归属。写作、触发范围、权限、显示组件、媒体与变量规则不变。

- 展示副本按预设原文、位置和前后阶段匹配完整行。跳过复制的模板行，保留真实互动行。代码、引用、正文和机器记录不作同类替换。未识别的错误照常报告，不猜测结构。
- 若行动选项粘在同一行导致列数错误，保留标题、正文和行动错误码，隐藏无效选项。正文失去换行时连续显示，不推断段号。
- 旧阅读缓存按新版本重算，保留展开状态。消息显示检查和统一报告内 `anchorDisplay` 只记固定码、行数和状态，不放用户内容。跳过模板时标记 `TISYA_DISPLAY_ANCHOR_TEMPLATE_SKIPPED`。
- 阅读成功不表示表单、变量或归档已通过校验。不修改源消息，不替用户接纳错误数据，也不重发模型请求。

## 同一请求的前后原文

固定合成资料、同一套对白、心声及翻译偏好，通过宿主源码片段测试读取最终请求。各 29 条消息，完整请求除该句及换行外逐字一致。相关段减少 35 个字符，未实测模型令牌数。流式仍开启，末尾三条顺序不变。内置预设产物另更新内容版本摘要。

### 原文

```text
@ENVELOPE :: Whole response boundary
仅输出下方唯一 <reply> 根块，根块外无说明、触发符、变量更新、代码围栏或第二根块。
body 保留原卡内联显示标记；extra 按原顺序容纳完整独立面板及唯一 cells、vars 子块。沿用显示标签原名、字段顺序、同组关系与内容；“正文结束前”“消息末尾”或旧 context 中的独立面板均归 extra。每组件只输出一次。
显示标签直接输出供正则渲染，不包裹代码围栏，不复制 HTML、CSS 或 JavaScript 替换模板；字面代码示例除外。extra 显示不编段号，cells／archive 的 P 引用只指向 body 段落。
@BODY.BLOCK.ROUTE := {
  <body>中的直接对白 => @BODY.BLOCK.DIALOGUE;
  <body>中已获准展开的内心独白 => @BODY.BLOCK.THOUGHT;
  世界观与人物语言能力支持且对白确有需要（外语或古语）
    => 先写原语，紧接下一段使用 @BODY.BLOCK.TRANSLATION;
};

@BODY.BLOCK := {
  COMMON := {
    NUMBER := 普通正文和区块共用从 1 起的连续段号;
    HEADER := N【区块名称/角色名#情绪/备注@特效1@特效2】，紧接区块内容;
    FIELDS := 角色填内容归属；情绪填当下状态；备注填简短场景线索；特效按播放顺序引用已登记的名称;
    OPTIONAL := 缺省字段省略；只有备注时写 N【区块名称//备注】;
  };

  DIALOGUE := {
    NAME := 对白;
    CONTENT := 用人物自己的措辞和节奏写完整发言。旁白另起段。
  };

  THOUGHT := {
    NAME := 心声;
    CONTENT := 用第一人称写眼前触发的念头和感受，遵守主控心理权限与人物知情范围。
  };

  TRANSLATION := {
    NAME := 翻译;
    CONTENT := 只填默认叙事语言的译文，保留原句的语气、称谓和信息量。
    SCENE := 原文与译文算同一次发言，人物知情按原文和在场条件判定。
  };
};
cells／vars 只放机器数据，完整 UpdateVariable 仅入 vars；显示标记不入机器块。
空机器区块在原位置使用对应自闭合标签，不保留同名外壳后再嵌套空标签。
开局／创角触发符仅在本轮明确请求时按内联／独立面板归属输出，普通续写沿当前场景继续。
@END_ENVELOPE
```

### 发布后

```text
@ENVELOPE :: Whole response boundary
仅输出下方唯一 <reply> 根块，根块外无说明、触发符、变量更新、代码围栏或第二根块。
body 保留原卡内联显示标记；extra 按原顺序容纳完整独立面板及唯一 cells、vars 子块。沿用显示标签原名、字段顺序、同组关系与内容；“正文结束前”“消息末尾”或旧 context 中的独立面板均归 extra。每组件只输出一次。
显示标签直接输出供正则渲染，不包裹代码围栏，不复制 HTML、CSS 或 JavaScript 替换模板；字面代码示例除外。extra 显示不编段号，cells／archive 的 P 引用只指向 body 段落。
@BODY.BLOCK.ROUTE := {
  <body>中的直接对白 => @BODY.BLOCK.DIALOGUE;
  <body>中已获准展开的内心独白 => @BODY.BLOCK.THOUGHT;
  世界观与人物语言能力支持且对白确有需要（外语或古语）
    => 先写原语，紧接下一段使用 @BODY.BLOCK.TRANSLATION;
};

@BODY.BLOCK := {
  COMMON := {
    NUMBER := 普通正文和区块共用从 1 起的连续段号;
    HEADER := N【区块名称/角色名#情绪/备注@特效1@特效2】，紧接区块内容;
    FIELDS := 角色填内容归属；情绪填当下状态；备注填简短场景线索；特效按播放顺序引用已登记的名称;
    OPTIONAL := 缺省字段省略；只有备注时写 N【区块名称//备注】;
  };

  DIALOGUE := {
    NAME := 对白;
    CONTENT := 用人物自己的措辞和节奏写完整发言。旁白另起段。
  };

  THOUGHT := {
    NAME := 心声;
    CONTENT := 用第一人称写眼前触发的念头和感受，遵守主控心理权限与人物知情范围。
  };

  TRANSLATION := {
    NAME := 翻译;
    CONTENT := 只填默认叙事语言的译文，保留原句的语气、称谓和信息量。
    SCENE := 原文与译文算同一次发言，人物知情按原文和在场条件判定。
  };
};
cells／vars 只放机器数据，完整 UpdateVariable 仅入 vars；显示标记不入机器块。
开局／创角触发符仅在本轮明确请求时按内联／独立面板归属输出，普通续写沿当前场景继续。
@END_ENVELOPE
```

## 验证范围

- 18 项构建检查通过。阅读器构建脚本原先缺少已发布的第二列行动短标签处理，现已同步，生成的 `reader-core.js` 与原文件逐字相同。
- [专项用例](https://github.com/Tisyaofgit/tisya-tavern/blob/e5675ba006a282a0d4d5eeb118a2130dd6aa8fd4/tests/matrix-anchor-display.test.js) 覆盖两种空写法、无换行、别名、未知标记、重复根、机器嵌套、旧缓存与实际消息组件。
- 本地 WebKitGTK 用合成数据与原资源，分别以 390 和 1365 像素内容宽度组合两种换行和两种空标签，8/8 读到末句，原消息不变。正常换行保留 26 段与 4 个行动，无换行连续呈现且不生成按钮。
- 扩展回归共 430 项，通过 425 项。余下 5 项在 ee06db5 同样失败，均属 `tests/matrix-engine.test.js`。第 25–27 行的旧增量与重算断言分别得到 10、10、20，期待 7、5、17。第 31 行检查旧文案「分组简表」，第 108 行宿主回读缺值。此改动未放宽这些断言。未跑全库、真实客户端、外部模型或安卓实机。
