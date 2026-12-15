# TEST-03 · 回复与工作区失败排查

2026-12-15。复核先行版 [0224a1e](https://github.com/Tisyaofgit/tisya-tavern/commit/0224a1ef615d18daccd4edbc4679c5df83b8fd7d)，对照 [4593eb6](https://github.com/Tisyaofgit/tisya-tavern/commit/4593eb67e62252842c341895b0c574501eb4ec06)。Node 24.24.0，模拟宿主、合成记录、本地存储。未连接真实模型或用户存档。以下临时对照均在工作区副本运行，产品和正式测试未改。

## 直接影响操作的三处问题

### 1. 打回后让下一轮正文修订偏好，可能另建提案

在 `tests/matrix-main-proposals.test.js` 的主请求场景中，创建一条偏好，打回，沿用同一预设并在 `host.payloadReady` 后查全部消息。两版都保留了名称和修改意见，只有新增表标记，找不到这条记录的编号 `Pre01`。用原测试的旧标题修订时，状态停在等待重绘。

在同一份初始数据上分别模拟两种回填。

| 模拟回填 | 结果 |
| --- | --- |
| 用新增表标记 `【pre】` 回填完整同名偏好 | 原提案仍等待重绘，另有一条待确认提案，两条修订次数均为 0 |
| 用已有编号 `【Pre01】` 只回填改动 | 原提案回到待确认，修订次数为 1，初始快照保留，采用后只有一条正式偏好 |

这证明漏号和重复路径都存在。真实模型选择哪种写法、发生频率没有测量。偏好页的“使用专项 API 重绘”走另一条路径，模拟请求的 3 项专项测试均通过，包括禁止替换其他提案及越权采用。

#### PREF-03 待审对照

[engine/main-proposals.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/0224a1ef615d18daccd4edbc4679c5df83b8fd7d/engine/main-proposals.mjs#L185) 的 `pendingMainProposalText` 由 [engine/materials.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/0224a1ef615d18daccd4edbc4679c5df83b8fd7d/engine/materials.mjs#L144) 写入 `tisya_material_cell_prompts`。下列为相同合成场景中完整的受影响段，实测当前请求只出现一次。

**当前出站**

```text
待打回重绘提案（沿用下列已有提案分组，只按用户指令修正；不得直接生效）：
克制控场｜用户修正指令：更强调停顿，不要重复
```

**拟改，未实施**

```text
待打回重绘提案（沿用下列已有提案分组，只按用户指令修正；不得直接生效）：
【Pre01】克制控场｜用户修正指令：更强调停顿，不要重复
```

只在已进入这段的每条等待重绘提案前带出其实际表单编号。本例增加 7 个字符。复用记录索引，不按名称或顺序猜编号。待审权限、采用条件、写作指引、作用域和专项请求均保持原状。检查同名并存、缺号与换聊天，确认正文出站只出现一次且修订后仍须用户采用。

### 2. 快速切换候选回复时，过期的图鉴读取会弹提示

`tests/shell.test.js` 的模拟宿主缺了 [阅读恢复模块](https://github.com/Tisyaofgit/tisya-tavern/blob/0224a1ef615d18daccd4edbc4679c5df83b8fd7d/index.js#L138)。临时补齐真实导出后，原 14 项中 13 项通过，剩下 1 项到达最后的错误提示断言。6 条消息连续切上一个、下一个、上一个，先行版另跑 3 次均报“读取图鉴版本期间会话或历史已变化”，旧版也复现。候选正确，前 5 条历史节点保持挂载，格式化记录没有重排历史，显示规则全局刷新 0 次。

[宿主读取版本](https://github.com/Tisyaofgit/tisya-tavern/blob/0224a1ef615d18daccd4edbc4679c5df83b8fd7d/engine/host.mjs#L1026) 等待期间消息已变，按设计拒绝旧结果。[自动图鉴链接](https://github.com/Tisyaofgit/tisya-tavern/blob/0224a1ef615d18daccd4edbc4679c5df83b8fd7d/extension-host.mjs#L163) 随后把过期通知当作错误上报。下一步在自动链接处丢弃过期任务，核对最新候选仍能取链接，保留跨聊天校验与真实读取错误。此提示与上轮正文边界提示分属两条路径。

### 3. 身份恢复成功后，旧面板保存按钮仍可点

`tests/assistant-matrix-identity.test.js` 第 47 行。模拟写入后持久化失败，新服务恢复完成，旧面板仍允许保存，提示身份已从其他位置修改。用实际按钮再点一次，数据库、保存意图、身份槽写入计数均维持 1，原身份未变。后续应区分同一保存回执已完成与另有修改冲突，保留真正未保存的草稿。

## 如何解读失败数

[原全库结果](history-continuation.md)属于诊断版 `6238a1e`，3,294 项通过 3,228 项，失败 66 项。55 个同名失败在改动前已复现。其余 11 个文件级失败，8 组独立复跑通过，1 组手机生活界面明确命中约 2 GiB 堆上限，分段跑完。另 2 组展开后暴露单位文案和清空或重载断言。不能把文件中断全归因于内存。

本次先行版按名称复跑并展开上述两组，得到 59 个失败报告，含加载失败和父子项。手机切换按父项名称执行，单选子项名会漏跑。下表是这 59 条的去向，未重跑整个全库，不能用 66 减 59 计算修复数。

| 组别 | 条数 | 复核结果 |
| --- | ---: | --- |
| shell、matrix-main-proposals、assistant-matrix-identity | 16 | 见上文。含 13 个仅因模拟宿主缺依赖受阻的用例 |
| phone-replay-ownership、phone-reroll-bootstrap | 2 | 测试仍导入旧文件名。临时改用现有核心、回合宿主、社交和种子路径，两个文件共 8 项全过 |
| phone-chat-switch | 3 | 父项和两个子项期望一律拒绝。实测同聊天清空和改写返回脱离状态，原样重载保留搜索，跨聊天拒绝。4 种情形均触发读取钩子，写入 0 次，重开进度一致。保留清空时能否短暂显示脱离状态的验收 |
| matrix-engine、matrix-lifecycle | 12 | 旧数值增减指令触发 FORM_MIGRATION_REQUIRED。合成对照中旧指令使数值保持 10，按现行记录号和字段写入得到 7。未逐项重验整个重抽、删除、回滚链 |
| matrix-reply-sheets | 1 | 改用记录号后，7 → 9 → 删除恢复 10 的断言通过，随后仍在要求执行旧微指令的断言失败 |
| offstage-life、relation-attitudes | 4 | 3 项经回复写旧 @TIME 指令。直接推进时钟、关系变化及失败回滚有通过项。另一项预期漏掉了已有任务号，补入【Ta01】后通过 |
| common-unit-registration | 2 | 改用当前【un】填写指引核对，2 项均通过 |
| event-chain-identity、matrix-minimal-forms | 11 | 现行记录号、带括号的引用对照分别通过 1 项及 7 项。其余 3 项为旧别名冲突错误文案、字段计数、旧标题指南。迁移时保留标点、重名和跨世界隔离测试 |
| matrix-ui-baseline | 1 | 非别名字段从 2,957 到 2,967，逐表比较仅人物档案多 10 项。根字段断言也差 10，684 对 694 |
| prose-asides、prose | 7 | 6 项依赖旧 ◆ 和 ■ 投影，现行段号对白、翻译和心声独立渲染测试通过。另 1 项只读取 style 节点，兼查 adoptedStyleSheets 后通过 |

人物档案新增字段为 `summary`、`signature_quote`、`form_variants`、`current_form`、`current_thought`、`current_location_ref`、`current_sub_location`、`archive_links`、`divine_residence`、`birthday_note`。

## 相邻复核

- 接续、来源、阅读恢复、表单 ID 与迁移、身份恢复、图鉴诊断、段落证据和引文等 102 项全过。覆盖任务说明里包含正文标签示例的 62 段回复，也保留第二个真实正文及缺失边界的拒绝测试。
- 故事区块、图鉴链接、时间表单、场外生活和关系变化共 76 项，通过 72 项。剩余 4 项已计入上表。
- 专项重绘及图鉴版本读取 4 项全过。临时对照结果单列，不替代正式门禁。仍须在同一提交、受控并发下完成全库回归。
