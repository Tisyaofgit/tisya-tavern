# PERF-09 · 读得到正文却跳过接续

2026-12-15 · [先行版 4593eb6](https://github.com/Tisyaofgit/tisya-tavern/tree/4593eb67e62252842c341895b0c574501eb4ec06) · 接续读取修订对照

## 复现

同一份预设与偏好，单条助手消息后输入“继续。”，历史窗口 10，关闭召回，无其他归档。用合成短文隔离错误。第二段号前有两个半角空格。

```xml
<reply><task>叙事|开场。</task><body>1 门开了。

  2 风停了。

3 雨落下。</body><extra><cells/><vars/></extra><archive/><proposals/><actions/></reply>
```

当前收稿读取三段，接续返回 BODY_UNREADABLE。把第二段改为“2：风停了。”也会触发。另一种复现是将段号恢复标准写法，任务行改成“叙事|用&lt;body&gt;里的字。”，接续将说明文字中的标签计入了结构。仅凭提示截图无法区分。收到原始消息后，确认本次命中任务说明内的标签。

## 此次原始消息的触发位置

脱敏后保留两处标签的位置关系。第一处在 task 里面，第二处紧跟 title 闭合标签。下方只展示关键结构。

```xml
<reply id="tisya-onepass-1"><task format="pipes">叙事|说明；<body>以示例形式呈现</task><anchor phase="before">构想|略</anchor><title format="pipes">标题|~|~|~</title><body min="2000" max="5000" unit="字">1 门开了。

2 风停了。

3 雨落下。</body><anchor phase="after">余波|略</anchor><extra><cells format="form"/><vars/></extra><archive format="form"/><actions min="4" max="6"/></reply>
```

在 6238a1e 按此结构合成 62 个编号，含章节分割线、表格、列表和引用。接续把任务中的文字计入标签深度，导致真实正文不在预期层级。只把任务内的示例标签换成“正文”，正文完全相同时，接续从读取失败恢复到能读取末段。删除全部换行也复现同样的开关差异，单行文本此时只识别为一个区块，不推测段号。此例使用与下节相同的接续前后对照。

## 只处理任务标签的修订选项

针对这次已核实的原因，可单独定稿这一项。仅当上轮接续无法确认正文边界，且完整收稿能确认唯一直属正文时，按收稿规则辨认任务说明里的标签文字。对取出的真实正文仍运行现有显示安全和连续段号校验。原本已能正常读取的消息沿用原路径，无额外解析。不会将任务说明、表单或第二份正文拼进上轮正文。无需改写旧消息，不增加请求、配置、权限或写作指令。此选项不调整段号规则。完整受影响段如下。

## 完整受影响段

入口为 engine/review-history.mjs 的 prepareReviewHistory，engine/history-layers.mjs 的 historySource 和 projectHistoryLayers。协议区块为 recent_situation。当前实际结果如下。

```xml
<recent_situation>
本轮用户
继续。
</recent_situation>
```

拟改结果与同一预设下标准段号的实际结果一致。

```xml
<recent_situation>
上轮正文
门开了。

风停了。

雨落下。

本轮用户
继续。
</recent_situation>
```

## 包含段号格式修正的完整方案

- 触发范围限于上轮只读接续。读取真实正文时按收稿规则区分任务里的标签示例和真实区块。对段号前空格、全角数字和段号分隔标点，在能核对原始编号从 1 连续、内容齐全时读回正文。保留正文原话和换行，原消息与存档不回写。
- 仍拦截正文缺失、重复、未闭合、真正的跳号、重号、缺段号、非法实体和不安全标记。无法核对时给出具体原因和可用的行号或段号。报告仅保留固定码和数字。
- 权限、归属与写作指引均不增删。仍只给本轮接续带入一次可核对的上轮正文。任务、锚点、表单、提案和尾部均不随正文进入。上轮用户、当前输入、较早正文和归档选取规则不变。
- 无预设文案、配置默认值、迁移、模型重试或额外请求。相对漏读情形增加原先应带入的正文和标题，正常消息的开销不变。

## 已发布的定位改动

[先行版 6238a1e](https://github.com/Tisyaofgit/tisya-tavern/commit/6238a1e82a47777f462988a27c4108bbfeb8c0fa) 已回读。此提交仅更新提示及报告，保持当前接续内容和校验规则，以上拟改结果仍待定稿。

若再次出现提示，可在下一次发送之前打开“完整检查”。只需查看 `runtime.report.nativeGeneration.history.lastBodyIssue`。成功带入正文后会清空这项原因，累计次数仍保留。行号从正文开始标签后第 1 行起算，含空白行。只显示读取器确认的位置。

| 观察到的固定码 | 可以核查的地方 |
| --- | --- |
| NUMBER_SEQUENCE | 对比 expected 和 actual，检查跳号或重号 |
| UNNUMBERED_PARAGRAPH | 看 line 对应的段首、缩进、署名后空行和前一段号 number |
| INVALID_NUMBER、EMPTY_PARAGRAPH | 看段号写法或无内容的段落 |
| BODY_BOUNDARY、XML_CLOSE | 看真实正文数量、起止标签配对和任务说明中的标签例子 |
| XML_ENTITY、XML_CHARACTER | 核查无法解析的字符引用或字符，普通连接符仍可用 |
| DISPLAY_UNSAFE_TAG | 正文包含无法安全展示的标签 |

对照 20 段合成回复，含署名换行、前后锚点、表单、提案和普通连接符。标准格式接续 20 段。仅把第 6 段改成带缩进的编号、全角数字或冒号分隔，均能展示并读出 20 个收稿片段，接续为 0 段。任务说明中单独提及正文起始标签也能复现。单独追加插件占位符则为 TAIL_UNVERIFIED，保留 20 段。这些对照可用于区分不同的故障类型。

18 项构建检查、112 项相邻回归通过。固定宿主模拟中，跳号轮只警告一次，正文和诊断不出站，正常轮清空旧原因且正文只出站一次。完整检查序列化只保留固定原因及数字位置。未在用户设备、安卓或外部模型实测。

## 回归记录

同一代码状态运行 npm test，3,294 项中 3,228 项通过，66 项失败，无取消或跳过。对照提交 4593eb6。失败数包括文件级退出，不能与重跑的子测试数直接相加。以下为与本次定位改动分开的核查记录。

其中 55 个同名失败在上一版也复现。包括以下首错和对应组别。

| 失败范围 | 首个差异 |
| --- | --- |
| assistant-matrix-identity | 恢复后保存按钮应禁用，实际为 false。先行版与基线均在第 47 行失败 |
| event-chain-identity、matrix-minimal-forms | 以名称或旧标题匹配既有记录时缺少现行表单 ID |
| matrix-engine、matrix-lifecycle、matrix-reply-sheets | 数值预期 7，实际 10 |
| matrix-main-proposals、matrix-ui-baseline | 重绘后为 redraw_pending，预期 pending。基线字段计数 2967 与 2957 不一致 |
| offstage-life、relation-attitudes | 后台任务投影与断言不符，关系数值 60 与 64 不一致 |
| phone-chat-switch、phone-replay-ownership、phone-reroll-bootstrap | 清空聊天时未按预期拒绝。另两组导入不到 tisya-phone-core.mjs |
| prose、prose-asides、shell | 旁白节点未找到，壳层测试首次报 readingMessage is not a function |

另 11 个文件出现文件级退出，按文件复核中。事件关系、条件服务、记忆归档、手机宿主和启动选择已单独跑通。单位定义断言和清空聊天检查的失败在上一版均可复现。
