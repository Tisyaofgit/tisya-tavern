# 底座复审与现有能力的用法

2026-12-31 · [重构分支 3c410161](https://github.com/Tisyaofgit/tisya-tavern/commit/3c410161ad17768ddcc8bc728b77709b0a26b1bf) · [审计前 30e03d3a](https://github.com/Tisyaofgit/tisya-tavern/commit/30e03d3aad738458dddcc4d61277e52eed480094) · [工作区接口](workspace-operations.md) · [待办](backlog.md)

**优先把同一次操作接回同一份数据。** 这次查到的丢勾选、机会提前消耗、旧草稿覆盖和重复回调，都能在原服务里处理。没有增加应用模块、数据库、协议字段或提示词。工坊和叙事继续访问同一个世界，作者的草稿要等到明确采用才会改变这个世界。

## 怎样判断该用哪个入口

例如同一座钟楼既是地点又是场景，人物入内可以听到整点钟声。先让地点具备场景能力，再按现有引用选中它。不要复制第二座钟楼。以下是接入方案，用现有通用能力分解需求，产品没有新增钟楼玩法。

| 需要什么 | 交给谁 | 怎么判定接对了 |
| --- | --- | --- |
| 认识同一个对象，允许不同叫法 | `object-registry`、`record-subjects` 与 `compileTerms` | 场景和地点都能找到该对象。同名对象有歧义时不能随便选一个。跨分支只复用获准的身份。 |
| 只读可知的楼层、高度和钟摆状态 | `openQueries` 提交字段申请，`createRecordSource` 按用途处理可见性 | 同范围同版本的相同字段合读。作者可见的秘密不因读者开着图鉴就能进入正文。未知、空值和零保持区分。 |
| 用公式或另一个对象的数值决定能否听见 | `openFields`、`record-parameters`、`condition-engine` | 条件任一端变化都要重判。读值不消耗机会，缺证据时不执行效果。 |
| 进场只响一次，停留期间每段响一次 | 按[触发规则](record-triggers.md)选择事件或持续语义。自定义时段交给 `world-clock`。宏走 `runRecordTurn` 与 `createPulsePlan`，跨主体工作走 `openDurations` | 同一次进场只结算一次。停用、重开、切档后依已有事件和进度续算。两条路径择一持有该效果。 |
| 决定前置任务、处理顺序与共享资源 | `registerWorkParameters` 和 `openWork`，归属模块提供授权与写入计划 | 无依赖的任务可并行。依赖读取前驱结果。相同效果去重，互斥结果须有业务次序或拒绝，不能看哪个请求最后返回。 |
| 把钟声写进正文，只刷新受影响的区域 | `record-formats`、`record-composition`、`record-macro-session`、宿主 `payloadReady` 与 `scheduleRender` | 保存后首次实发与预览一致。未授权字段不出现在请求里。重试不重投骰子、不叠加一份素材。 |

[宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/3c410161ad17768ddcc8bc728b77709b0a26b1bf/engine/host.mjs)负责装配。工作区打开时经 `restoreWorkspace` 恢复工坊，查询由 `workspace.reader` 合并。每个入口声明用途、主体、版本和权限。异步切档、撤权和提交前比较版本都保留。对每一项重新打开完整数据库会浪费读数，跨这些边界沿用旧结果则会改错档。一次工作以一次已确认的业务发生为界。不同世界、个人偏好和故事本身仍有各自的提交凭据。

## 修复与对照

| 复现路径 | 此前 | 本次结果与回归 |
| --- | --- | --- |
| 两个角色共用同一条件，读取心声 | 一人时读两次，两人时重复引用报错 | 同一批只读一次世界、投影一个引用。世界线角色用 `worldlineRoleConditions` 去重。信箱、旅程状态、正文资源、宿主展示用各自已有的同版快照。切档后旧结算不再发布到新会话。见 `matrix-condition-service`。 |
| 同一媒体先激活，再过期或证据未知 | 媒体只看激活条件，结果一直命中 | 路由引用和所属激活节点都交给 `projectConditions`，核对激活、过期、权限和作用域。未知不触发，不抽签，不写回。保持现有媒体编辑器的路由存法。见 `media-atlas` 和 `matrix-condition-service`。 |
| 限用一次的标签尚未分配，后来才挂进当前世界 | 第一次无对象也消耗机会 | 无候选时抽取 0 次，真正加入后首次命中。按最终投影的主体规则找候选，再按注册顺序提交。显式选择、坐标同分和待决候补保持原语义。见 `tag-conditions`。 |
| 工坊暂存其他包时，原生插件把值从 1 改成 2，再保存草稿 | 旧草稿把值改回 1 | 经核实的同一插件单行回执可更新对应基准，保存无关包不重写插件。撤权、改版、并发修改、同版本换档都保留冲突保护。见 `workshop-service`。 |
| 有未存包时切到空白故事 | 旧故事的外观、语料等仍被沿用 | 已发布内容跟随当前工作区。旧草稿保留来源，可回原档继续或放弃。不得把旧档草稿提交到新档。见 `workshop-service`。 |
| 勾选关注，点完成，再切互动对象 | 界面重绘丢勾选 | 只暂存增删差量。完成只收起面板，切互动只保存互动，明确保存关注时合并最新可见版本。并发冲突可重读再试。切换档案或开局不会串带。见 `world-drawer`。 |
| 酒馆把同一个已组装请求再次交给发送回调 | 没有资料宏时第二次报 `PROMPT_MATCH` | 同一准备周期、同一请求对象且消息内容匹配才借用原输入。仍检查当前身份、会话、设置、历史和权限。被篡改的消息不享受复用。见 `record-macro-delivery`。 |
| 同一批次删除再建档案 | 早期记录曾报增量图鉴缺行 | 本轮改动前已通过 Runtime 与模拟宿主两路复测，保留回归，没有再次重写图鉴。 |

诊断只带固定码、计数与布尔值。数据检查的 `conditionReferences` 可区分投影批次、引用、拒绝与标签候选，`mediaConditions` 读取当次已有的媒体结果。运行检查的 `worldline.watchlist`、`worldline.release` 与 `nativeGeneration.history.deliveryReuses` 分别记录关注修改、发包冲突与回调复用。无可用快照时不额外开库。检查报告看不到人物、消息、引用 ID、抽取内容和私有请求。

## 结构变化与覆盖范围

Git 跟踪 1,901 个文件，应用脚本 689 个。剔除三个生成包后，依赖图有 686 个脚本。下列七组入口可以重叠。主扩展 584，工作线程 186，写卡台 83，手机 34，状态栏 39，世界书 3，角色组 3。导入边由 2,211 变为 2,210，跨维护组的边由 1,409 变为 1,407。

唯一的循环牵涉 10 个文件。提案审核为了读取回复外壳，反向导入了处理提案的回复模块。为了打包，又带入工坊、偏好、身份和创作。现在两处纯函数分别归 `tags.mjs` 与 `tag-system.mjs`。已按基线核对原函数内容完全相同，旧位置重导出。循环归零，工作线程静态可达脚本由 200 减到 186。静态依赖数仅说明引用范围，不能推算真机耗时。

在 26 个选定基础入口中，任务、批量查询和工作程序都由宿主直接导入。字段读取器有 6 个直接导入者，覆盖存档书、类型服务、指令、宏会话、宏和条件服务。条件求值器有 28 个直接导入者。它们没有义务都通过一次额外的服务调用来执行纯计算。需要统一的是输入来源、证据范围、执行时点和结算权。

### 38 组复核表

表中「可达」是七组入口可以沿静态依赖找到的文件数。「用到的入口」指该组直接导入过多少个选定基础入口。「表、判断、事务、刷新」分别统计含 `.tables`、选定判断函数、`.transaction(`、选定排队或 DOM 替换写法的源码文件数。排除已标记的生成内容。可达与源码线索分别统计，列间可重叠。表格用于决定回查先后，不能拿来计算重复读取次数。

| 组 | 职责 | 可达 / 入图 | 用到的入口 | 表 | 判断 | 事务 | 刷新 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| BASE | 宿主与生命周期 | 9 / 9 | 17 | 6 | 1 | 2 | 4 |
| STORE | 工作区与事务 | 8 / 8 | 2 | 2 | 0 | 2 | 0 |
| ID | 世界、原点与稳定身份 | 8 / 8 | 1 | 6 | 0 | 0 | 0 |
| USER | 主控与原生身份 | 6 / 6 | 0 | 0 | 0 | 0 | 1 |
| CAST | 人物目录与角色卡 | 13 / 13 | 1 | 1 | 0 | 0 | 2 |
| WORLD | 世界面板与整合包 | 98 / 102 | 3 | 16 | 1 | 3 | 17 |
| BOOK | 世界书管理 | 14 / 15 | 0 | 2 | 0 | 0 | 0 |
| CREATE | 创世与来源采用 | 4 / 6 | 0 | 1 | 0 | 0 | 1 |
| FORM | 统一表单与量纲 | 15 / 16 | 1 | 8 | 0 | 0 | 1 |
| MIG | 格式转换与迁移 | 3 / 3 | 1 | 1 | 0 | 0 | 0 |
| RULE | 条件与计量 | 39 / 42 | 7 | 12 | 8 | 3 | 2 |
| TAG | 标签与工坊 | 6 / 6 | 0 | 3 | 0 | 0 | 1 |
| PREF | 偏好、提案与审阅 | 16 / 16 | 2 | 4 | 0 | 1 | 4 |
| PRESET | 预设与身份槽 | 16 / 16 | 0 | 3 | 0 | 0 | 0 |
| MATERIAL | 资料权限与提示词 | 34 / 34 | 9 | 12 | 3 | 0 | 2 |
| DELIVER | 生成、传输与分区 | 20 / 20 | 0 | 0 | 0 | 0 | 1 |
| CHECK | 回稿、核对与恢复 | 24 / 24 | 1 | 5 | 0 | 1 | 5 |
| PROOF | 叙事来源核验 | 1 / 1 | 0 | 0 | 0 | 0 | 0 |
| MEM | 记忆、档案书与图鉴 | 23 / 25 | 6 | 15 | 0 | 2 | 2 |
| HISTORY | 历史与正文接续 | 11 / 11 | 2 | 4 | 0 | 0 | 1 |
| MIND | 角色知情与关系 | 5 / 8 | 1 | 7 | 0 | 2 | 0 |
| LIFE | 场外推进与时间 | 6 / 9 | 1 | 5 | 1 | 3 | 0 |
| PLAN | 设计规划与长篇 | 7 / 7 | 0 | 3 | 0 | 0 | 1 |
| AUX | 论坛、弹幕和小剧场 | 19 / 19 | 2 | 7 | 0 | 0 | 6 |
| MAIL | 旅途通讯 | 10 / 10 | 2 | 5 | 0 | 0 | 1 |
| PHONE | 手机工作区与联络 | 41 / 41 | 3 | 7 | 0 | 1 | 5 |
| APPS | 生活应用与社交 | 5 / 5 | 0 | 0 | 0 | 0 | 0 |
| JOURNEY | 旅程与命途 | 23 / 24 | 1 | 6 | 0 | 0 | 7 |
| MEDIA | 素材、媒体与音频 | 20 / 26 | 1 | 3 | 0 | 0 | 4 |
| READ | 阅读、书签与区块 | 31 / 31 | 2 | 1 | 0 | 0 | 8 |
| NATIVE | 原生卡和侧栏 | 11 / 11 | 0 | 0 | 0 | 0 | 1 |
| HOME | 主页、主题与动效 | 23 / 23 | 0 | 0 | 0 | 0 | 5 |
| SETTING | 导航与设置 | 14 / 14 | 2 | 1 | 0 | 0 | 5 |
| CHAT | 消息、输入与行动 | 17 / 18 | 1 | 0 | 0 | 0 | 3 |
| TRACE | 诊断与导出 | 6 / 6 | 3 | 1 | 0 | 0 | 1 |
| SHEETS | 业务任务与表单面板 | 18 / 18 | 1 | 8 | 0 | 0 | 1 |
| PROTOCOL | 写作配置与历史协议边界 | 28 / 29 | 0 | 4 | 0 | 0 | 0 |
| COMMON | 共用工具与构建 | 6 / 6 | 0 | 0 | 0 | 0 | 0 |

### 哪些已经能用，哪些仍要核对

**取值和写入。** 159 个文件出现表访问写法，19 个同时出现界面和表访问，不能因此推断有 19 个页面绕开调度。按 `readDatabase`、`readGlobalPreferences` 等直接函数写法找到 4 个文件，按提交写法找到 3 个。继续追踪时能看到 `preference-audit.mjs` 还会根据作用域选择方法名，文本筛选会漏掉这种写入。读库和写库走同一宿主也不保证只读了一次。

- 首先查 `engine/preference-audit.mjs`、`engine/ui.mjs` 和 `tables/service.js`。前两者跨全局偏好和本档，后者涉及辅助重绘。将列表只读需求分开测量，只有同一授权、同一版本的重复读取才合并。重绘等待后再次核对原稿，保留。
- 15 个文件出现浏览器存储字样。Matrix 工作区、离线媒体和消息缓存、创作中断草稿、抽屉位置各有用途。例如 `creation-task.mjs` 保存尚未采用的创作过程，`turn-review-ui.mjs` 记位置。不能把这些内容当成世界的正式表再往回写。冷启动缓存保留。
- 20 个文件出现事务写法，其中 10 个在正式入口可达。回复登记、分区接收、提案暂存与最终确认各有失败和恢复语义。应按操作标识、读写范围、最后的持久化回执核对，不能靠删除几处 `.transaction` 实现统一写入。

**判断、状态和时间。** 只看条件、提交机会和持续结算要分开。状态的通用执行由 `action-entries → state-linkage → state-domains / state-transitions / state-execution` 组织。宏的逐期结算保留自己的游标和同轮回执。日期、周期和时段通过校准的世界时钟进入运算。世界时间推进中的 `advanceAttitudes` 按实际时长、边界和已知状态连续变化，不能直接替换为每满一段扣一次。16 处随机相关文件还含界面动效和标识生成。检查抽取必须计数真正使用机会的调用。

**显示与发送。** 92 个文件有帧调度、微任务或节点替换写法。消息流与世界抽屉的失效粒度不同。先按同一个视图、相同来源和变化范围合并重绘。保留关闭、切档、选择变体的失效检查。发送回调验证和私有上下文记录共用原消息比对，保持输入私有，不把整份请求复制到诊断。

### 正式入口之外的 28 个脚本

另查 HTML、动态导入、URL、离线工具、测试与工作线程。文件名未写目录时位于 `engine/`，未写扩展名时为 `.mjs`。三个集合互斥。

- 20 个只见测试直接使用。包括 `/bubble-audio.js`、`/config/composer-draft.js`、`activity-pools`、`atelier/spaces`、`custom-types`、`event-memory`、`fate-atlas`、`fate-effects`、`knowledge-atlas`、`knowledge-disclosure`、`knowledge-evidence`、`media-reader`、`object-archive-book`、`organization-mandates`、`production`、`quest-events`、`synthesis-ui`、`world-operations`、`/swipe-gestures.js` 和 `/worldbook-order.js`。
- 5 个由上述模块引入。世界操作依赖 `object-assemblies` 和 `inventory`。媒体阅读依赖 `offline-voice`，后者引入 `kokoro-ort` 和 `kokoro-worker` 并用 Blob 启动线程。部分文件也有直接测试。
- 3 个供 `tools/foundation-narrative-roundtrip.mjs` 使用，位于 `tables/foundation/` 的 `extraction.js`、`extraction-layout.js` 和 `semantic-contract.js`。

有消费者的原型与工具继续保留。要把某项算进酒馆能力，先给出实际入口、绑定来源、触发、结果读回和重开后的复验。比如 `quest-events` 有过期和审核测试，无法据此认定已上线一套额外的任务引擎。

## 复审后的接入顺序

[工作区上下文归并](context-workspace.md)已优先落地。下列偏好、机会与显示项作为同一链路的验收场景。先看预热和实发是否一致，按需再追到具体来源。

1. **偏好读取和改后即发。** 在两个可丢弃故事里，以全局偏好、单档覆盖和同修订号替换为三组输入。测只开列表、展开一项、保存立刻发送、等待重绘时切档。记录读取批次、字段数、实际提交与冲突数。没有重复读取证据就不改提交边界。
2. **条件引用编辑往返。** 媒体下拉框保存路由，通用子引用字段表达激活节点。读取已统一。用同一张媒体在两个入口来回编辑，验证保存、重新打开、改到期组和撤权。保留原数据，避免在读取时主动改格式。
3. **机会与显示。** 给标签预览、正式发送、同轮重试分别计数。区分没资格的标签、可能成为候补的标签和最终命中。再测同一消息的多条变更是否合成一次有效更新。只读视图不能额外改变正式机会。

## 证据与复跑

[核对脚本与说明](https://github.com/Tisyaofgit/tisya-tavern/tree/3c410161ad17768ddcc8bc728b77709b0a26b1bf/tools/architecture) · [现有脚本归属](https://github.com/Tisyaofgit/tisya-tavern/blob/3c410161ad17768ddcc8bc728b77709b0a26b1bf/docs/module-files.md)

在重构分支固定提交上安装锁定依赖后，运行下列命令。清单放到检出目录外，先核对 `base`。按 `ownerReview`、`serviceConsumers`、`unplaced` 和 `cycles` 分别追踪组、入口、原型和循环。

```sh
npm ci
node tools/check-module-index.mjs
node tools/architecture/audit.mjs --check > ../architecture.json
node tools/architecture/field-check.mjs
node tools/architecture/atlas-check.mjs
node tools/architecture/watchlist-check.mjs
npm run test:build
node --max-old-space-size=3072 --test --test-concurrency=3 tests/condition-evidence.test.js \
  tests/condition-rules.test.js tests/conditions.test.js tests/extension-host-ui.test.js \
  tests/heart-status.test.js tests/inspection-report.test.js tests/journey-mail-dispatch.test.js \
  tests/journey-mail-roll.test.js tests/journey-mail-source.test.js \
  tests/journey-mail-store.test.js tests/journey-mail-view.test.js \
  tests/matrix-condition-service.test.js tests/matrix-context-recorder.test.js \
  tests/matrix-host-lifecycle.test.js tests/matrix-main-proposals.test.js \
  tests/matrix-native-preset-layers.test.js tests/matrix-reply-recovery.test.js \
  tests/matrix-reply-sheets.test.js tests/matrix-tags.test.js tests/media-atlas-ui.test.js \
  tests/media-atlas.test.js tests/message-event-scheduler.test.js \
  tests/proposal-presentation.test.js tests/record-commands.test.js \
  tests/record-composition.test.js tests/record-effective.test.js \
  tests/record-macro-delivery.test.js tests/record-macro-ui.test.js \
  tests/record-parameters.test.js tests/record-pulses.test.js tests/record-source.test.js \
  tests/record-trigger-templates.test.js tests/record-triggers.test.js \
  tests/reply-workspace-reuse.test.js tests/state-linkage.test.js tests/tag-conditions.test.js \
  tests/tag-pack-ui.test.js tests/tag-system.test.js tests/workshop-atlas.test.js \
  tests/workshop-pack.test.js tests/workshop-runtime.test.js tests/workshop-service.test.js \
  tests/workspace-acceptance.test.js tests/workspace-changes.test.js \
  tests/workspace-dispatch.test.js tests/workspace-program.test.js tests/workspace-queries.test.js \
  tests/workspace-revision.test.js tests/workspace-routing.test.js \
  tests/workspace-settlement.test.js tests/workspace-tasks.test.js tests/workspace-terms.test.js \
  tests/world-drawer.test.js tests/worldline-bundle.test.js tests/worldline-git.test.js \
  tests/worldline-journey.test.js tests/worldline-media-ui.test.js \
  tests/worldline-openings.test.js tests/worldline-package-workspace.test.js \
  tests/worldline-panel-runtime.test.js tests/worldline-renderers-binding.test.js \
  tests/worldline-schema-guard.test.js tests/worldline-schema-matrix.test.js \
  tests/worldline-story.test.js tests/worldline-theater-characters.test.js \
  tests/worldline-worldbook.test.js
node --test --test-concurrency=1 tests/shell-archive-shelf.test.js tests/shell-dispatch.test.js \
  tests/shell-inspection.test.js tests/shell-object-types.test.js \
  tests/shell-record-macros.test.js
node --test --test-concurrency=1 tests/shell-world-panel.test.js tests/shell-navigation.test.js
```

最终构建校验、归属和审计均通过。73 个测试文件合计 949 项通过，失败、取消、跳过和待办均为零。其中相邻回归 894 项，模拟酒馆 55 项。首次模拟酒馆回归中，旅程页读取 NPC 年龄超时。测试夹具漏装了新共用函数，补入真实导出后，原用例和上述各组全部复跑通过。未放宽断言或延长超时。

另用 500 组合成世界各跑 16 种条件组合，对照改动前的投影函数。8,000 组的文字、顺序、命中与资源一致。仓库内 `tag-conditions` 留有同种子全量候选与筛选后投影的对照。字段检查覆盖 225 表、3,407 个字段，含 110 个人物档案字段，三个双人样例通过。Chromium 131 中使用合成世界，在 320、390、1080 CSS 像素各执行五种关注名单操作，15 次通过。使用浏览器直接挂载模块，没有登录真实酒馆或请求模型。

本次未运行全部 514 个测试文件。真实酒馆、外部模型、Android 设备和长档性能仍需分别验收。工作线程可达数量变化不代表实测内存或速度变化。
