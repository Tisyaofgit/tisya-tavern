# 工作区读写、持续状态和变更分发

2026-12-31 · [重构分支 3f16101c](https://github.com/Tisyaofgit/tisya-tavern/commit/3f16101cd1b7d0eb30abc939fc30d0b38f86f3e7) · [连续推进 d7604cc2](https://github.com/Tisyaofgit/tisya-tavern/commit/d7604cc2160d04d83613e765a07232ee8b1d3db6) · [唯一待办](backlog.md#core-04) · [首次打开与请求](workspace-restore.md) · [能力边界](foundation.md)

**存档中的正式数据以 Matrix 为准。** 工作区负责记住这次打开核对过的来源，把获准的申请合并执行。关闭页面会丢掉查询结果、计算图和唤醒队列。下一次打开能从正式记录恢复进度。

生成时的读写和预装配见[从工作区到实际请求](context-workspace.md)。普通表单写入、自动宏和判定回执进入同一工作区队列。依赖关系与各项写入权限仍由原服务核对。

## 一次发生怎样走完

### 玩法表的读写

[世界书数据公约](worldbook-data.md#开发接入)给出 `bookTables` 的调用示例。图鉴和写卡台共用工作区的装配结果、定向读取和版本写入。首次写入同时登记必要约束，表与首行可一起回滚。重新打开和写前检查原生书内容，停用后撤回旧查询和写入路径。导出玩法包不复制本地记录。

### 回包和审核

发送之前，[世界书装配](worldbook-modules.md)通过工作区提交回合机会与状态进度。包版本和节点索引随同一笔历史恢复。回包审核沿用下列路径，不重复推进本轮的书内状态。

[重构分支 ea5b0f8e](https://github.com/Tisyaofgit/tisya-tavern/commit/ea5b0f8e8522daf7e6913ac6f62c990e1c1666b3) 把收到回复后的工作纳入本次访问的总调度器。

1. 生成结束后，按本次生成或候选身份收拢并发通知。重骰等当前候选保存完，再检查楼层、候选序号、内容与访问归属。
2. 既有解析器提取表单和变更提案。开启人工审核时保留待审内容，确认、检查、撤回与提案各有操作身份。同一份输入在途只处理一次，失败后允许重试。
3. 存档提交仍经过统一写队列和版本校验。提案审核在提交所用的基线上读取目标，避免为单条审核复制全库。切档或审核输入改变时拒绝旧提交。
4. 持久化成功后，当前材料、字段订阅和下轮准备使用已提交的视图。低内存或预热未命中时按需读取。只有发生真实发送时才可能申请[世界书抽选](worldbook-program.md)。

统一报告中的 `replyRuns`、`replyJoined`、`reviewRuns`、`reviewJoined` 记录实际执行与合并次数，`replyFailed` 和 `reviewFailed` 记录失败。诊断不保存审核原文。

### 常规调用

[底座复审](foundation-review.md)补充同一条件多处使用时的快照借用、存档替换与未保存草稿的冲突处理。手动保存、页面重绘和限次机会分别计数。

在[贯通用例](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/tests/workspace-acceptance.test.js)里，人物的火把和地点的灯共用十份库存。两个来源都在第四分钟到点。处理第一笔后，地图读取「库存」，叙事读取「余量」，两处得到 9，重量同步为 18。另一窗口重送第一笔，只拿到原回执。第二个来源仍然排在第四分钟，单独处理后剩 8。每次余额改变，重量订阅只收到一次通知。

| 入口 | 调用方提供 | 宿主交还 |
| --- | --- | --- |
| [`openQueries`](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/workspace-queries.mjs) | 一个可信范围内的字段绑定、纯工具、当前性与授权函数 | 按模块 `bind(owner)`，只交出 `read`、`call`，挂接词表可用 `readTerms` |
| [`openFields`](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/factor-registry.mjs) | 具体来源、可读依赖、求值函数、可选的时钟来源键 | `read`、`next`、`subscribe` 和 `close`。订阅只给变动键，读值时复核授权 |
| [`openWork`](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/workspace-program.mjs) | 版本、参数校验、读写授权、字段坐标、任务与依赖 | `run({intentRef,input})`，返回状态、回执修订、变更参数的数量和必要记录。重送不再跑任务 |
| [`openDurations`](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/host.mjs) | 一个世界与时基、经核准的时点、主体、来源、代次、字段、规则和边界效果 | `peek(through)` 只看最早到期项，`runDue(through)` 处理已获准的时段，`run({id,now,event,to})` 向同一调度器提交一次发生 |
| [`compileTerms`](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/parameter-registry.mjs) | 原有档案、状态、术语或知识书的授权投影，附领域、历史、时段和用途 | 先唯一定位，再统一读写键。显示名、旧对白、其他领域内同名项保持原样 |

入口由可信宿主装配。业务模块持有自己的读取或执行句柄。配置包传数据，不能注入脚本、存储实例、任意坐标或授权函数。`current` 要覆盖观察者、用途、授权和所用定义的有效期。规则、工具或验证函数语义变化时更新版本。视图退出调用 `close`，离开聊天也会统一清理。

### 读、算和显示

- [指令按宏取数](command-values.md)。手动执行从当前确认的快照调用 `readRecordSelection`，自动执行将启用指令的数值依赖并入 `readConditionFrame`。物理坐标在授权后去重，条件、指令和逐期重算复用同一套依赖图。金额证明单独核对，保持进入条件的前次观察。纯写入来源不会自动加入发送模板。结算沿用 `record.command` 和 `record.turn` 的回执与版本核验。
- [参数声明](record-parameters.md)负责校验允许的来源、类型与取值。条件、公式、指令、掷骰把所需的引用交给同一批查询。读取只使用调度器给出的当期数据，跨时点不能借用上期结果。
- [两端取宏的比较](macro-comparisons.md)把两端和各自的公式依赖一起交给调度器。只改右端也要重判。同一时点的动作先读同一份值，结算后的模板再核对最新值。
- [计算有效值](effective-history.md)与原值共用同一批有权限的输入。每个观察点只重算有变化的依赖。宏层与工作区的字段、修正服务共用 `createDerivedFields`、`compileInfluenceRules`，在已借用的快照里工作，避免再次打开工作区。周期判定沿用时长计算和时间线队列，统一提交。
- [单值、历法边界和共享条件](shared-readings.md)由同一查询队列合并。先核对故事与偏好版本，再沿用工作区字段调度。编辑器试读复用计算方法，草稿与模块读取的已存定义分开。
- 一批请求借一个核实过的工作区视图。按表、行、字段合并，逐份裁剪。未知字段不给旧值。多个名字指向同一参数时先归一。两个同名实体在证据不足时不产生写地址。
- 只有登记为纯计算的工具可以复用。传给工具的是实际输入，包含影响结果的单位、版本和选项。每轮分别验证请求人。默认并发 4，最多保留 128 项，超时 10 秒。重置范围、提交或离开时旧计算不能交付。字段值不跨批缓存。
- 每个派生图记录实际访问的来源。数值相同停止向下传播，换来源仍更新依赖、授权和下一次检查日期。`openFields.clock` 传该图内提供整数时点的字段键。`openDurations.clock` 传时基名称，由传入的 `time(now)` 核准本次时间。
- [变更提取](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/journal.mjs)复用事务补丁和最终状态。一次成功提交后才分发坐标，最长保留 32 次、8192 个坐标。跨越回退、修订断层、缺失证明或同版本替换时，按当前视图重读。内置状态面板合并同帧更新，异步挂载中也接收最新值。自定义渲染器缺少依赖声明时保留完整更新。
- 窗口之间只传数字 `1`。活动窗口、后台恢复或获得焦点时检查当前存档及全局偏好的标记。初装期间收到并发改动，装配结束前再核对。仍保留原有冷启动投影、空白聊天首发和请求末端新鲜度校验。

### 结算与重试

1. 同一次实际发生沿用一个 `intentRef`。相同内容的两次独立行动各有自己的引用。查原回执在扣款、抽取和执行效果之前。旧历史上已经脱离的操作不可当作新操作。
2. 用 `needs` 声明先决任务，用 `reads`、`writes` 声明字段。明确需要本轮初值时登记 `initial`。跨所有者只交付 `gives` 允许的输出。没有依赖的任务限并发运行。已有依赖优先于排序，其余沿用 Timeline，同一字段按次序把候选末值传给下一位。
3. `when` 返回真、假或未知。普通可选任务跳过后，显式依赖它的任务一起跳过。缺少证据不能通过否定。要求整笔同成同败的条件登记 `required:true`，未通过时整笔保留原状。拒绝、超支、授权收回与保存冲突均不发布成功变更。
4. 最终一笔事务保存字段、必要历史、检查及回执。同一检查或同一发生位置计数冲突会阻断。独立的等额扣款分别记账。中间跟踪信息丢弃。故事和全局偏好在同一 IndexedDB 快照下取证，在写事务内再核对。空库、已有零修订和无版本头旧库分别处理。
5. 持久公式中的随机抽取在任务的 `settles` 指定，依赖的结果留到已确认后读取。纯重算、预览、读取和重复提交不推进随机数。缺少获准记录的公式返回未知，旧骰点不能借给不同分支的表达式。原生一次性行动保留原结算入口。

### 持续状态、继承与停用

[持续规则与唤醒索引](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/state-transitions.mjs)只负责提案和排程。由所有者在现有可写 `OBJECT` 或 `JSON` 字段托管一代进度。新绑定须指定 `executor: 'workspace'`。已有原生执行器的效果继续走原路。未给全表追加计时器，也没有让打开界面、模型回复耗时或设备时间自动结算。

- 已确认的开始、暂停、恢复、事件、周期和终止沿原时基处理。累计时长只计有效区间，绝对截止不随暂停延长。首个到期边界优先。同刻还有未处理项时，较晚操作收到 `due` 和真正的下一项。按原执行者授权逐笔处理。`peek` 不消费边界，缺证、拒付和重开都能重试。
- `exclusive` 在同一主体内限制同组来源。暂停仍占位。续期可用下一代接替，`replace` 同笔处理旧代离开和新代进入。用一个回执登记两个发生位置，单独重送任一半均不可重复执行。来源停用时，由原所有者提交取消或交接，已发生的消耗保留。停用界面和退出工作区不代替行动。
- 分叉先用已有历史前缀回退。只允许从宿主确认的祖先重绑，保留已得进度和暂停原因，生成子档自己的唤醒凭据。重绑不改源档。重新打开或替换备份按正式字段重建索引。离场推进把无法用普通数字保真的余量留在原记录中，旧记录从现有数值起算。
- [换版检查](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/worldline-schema.mjs)覆盖已有字段类型、只读性、必填、枚举、引用和非空表新增必填列。自动恢复与手动采用均检查。新定义试装失败沿用旧代，旧任务不得在换代后写回。改变旧数据语义、行动归属或在途义务仍走显式迁移。

### 在获准的时段内连续推进

[`runDue(through,{limit})`](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/engine/workspace-program.mjs) 适用于同一所有者已登记的一组持续状态。由 LIFE 先核定这组事件能够独立处理的时间范围。有更早的外部事件时，先在它之前交回控制。它不修改世界时钟、不接管其他执行器，也不从屏幕时间推算进度。

每次从最近的已核实边界重新选择。一次发生的效果、进度与凭据同一笔提交。前几次已经成功，下一次缺证或保存失败，已确认的部分仍保留。补证后再用同一个终点调用即可。默认单批上限 256，最高 8192，遇到仍有到期项而达到上限时返回 `limited`。同一组正在处理时拒绝重入。每个边界分别核对当前时间授权和写入权。

[验收用例](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/tests/duration-settlement.test.js)在第 5 和第 10 分钟各消耗一份，第 12 分钟结束。直接走到第 20 分钟，或分段、限一次、重开再继续，最终都剩 8。第 10 分钟缺证时保留 9，补证后继续，不重复扣第 5 分钟。读操作、旧凭据和上一代任务不取得新执行权。

## 复跑与适用范围

[统一诊断](https://github.com/Tisyaofgit/tisya-tavern/blob/d7604cc2160d04d83613e765a07232ee8b1d3db6/inspection-report.js)的 `changes`、`queries`、`terms`、`settlement`、`formulaDraws`、`duration` 仅保留状态、固定码和计数。业务键、人物、正文、输入和实际骰点均不放入这些摘要。

专项包括 1000 项派生图单项到期与下一天零项、1000 项唤醒索引单项改动、64 个等参工具请求只计算一次、双窗口同版本恢复、权限撤回、跨存档重开，以及一小时整段与六次十分钟推进的首次达线对照。

`3f16101c` 覆盖 82 个测试文件。专项 241 项、贯通 2 项、开局与宿主等 273 项、跨模块回归 517 项，合计 1,033 项通过，无跳过。`d7604cc2` 在此基础上增加连续时段的处理和 3 项测试，复跑 31 个相关测试文件，共 321 项通过，无跳过。两次结果有重叠，分列计数。两次构建检查都通过，38 组 667 个脚本各有唯一归属。

下列命令在该提交的根目录用 Bash 执行。测试使用合成存档、模拟 IndexedDB、宿主与界面夹具。未向外部模型发请求，未做真实酒馆、Android 或全库发布验收。仅调整重构分支，保留原视觉素材、消息协议及母版。既有业务入口仍按各自的数据归属逐项接入。

```sh
# 3f16101c
node --test --test-concurrency=2 tests/{workspace-dispatch,influence-projection,shell-dispatch,worldline-panel-runtime,worldline-schema-matrix,worldline-renderers-binding,field-receipts,inspection-report}.test.js tests/{derived-fields,condition-evidence,duration,duration-index,duration-settlement,offstage-precision,runtime-random-boundary,workspace-changes,workspace-program,workspace-settlement,workspace-queries,workspace-terms,workspace-routing,workspace-revision,worldline-schema-guard}.test.js tests/workspace-acceptance.test.js
node --test --test-concurrency=2 tests/{phone-clock-integration,phone-core,phone-workspace,matrix-host-lifecycle,matrix-lifecycle,blank-context,default-activation,matrix-native-layer-host,matrix-preference-editor,reply-workspace-reuse,final-projection-cache,initialization-opening,worldline-package-workspace,workshop-service,workshop-influences}.test.js
node --test --test-concurrency=2 tests/{workshop-pack,matrix-engine,matrix-settings-save,matrix-history-window,matrix-value-semantics,matrix-legacy-recovery,extension-preferences,initialization-worldline,projection-cache,state-linkage,field-history,state-transitions,state-formulas,state-topology,timeline,event-pools,rule-references,parameter-registry,knowledge-retrieval,conditions,condition-rules,offstage-life,itineraries,matrix-differential,matrix-condition-service,matrix-atlas-cache,workshop-runtime,worldline-story,worldline-bundle,matrix-registration-next-turn,matrix-context-recorder,matrix-preferences-rendering,matrix-message-identity-boundary,matrix-request-layers,configuration,native-config,workspace-tasks,message-cache-scheduling,message-event-scheduler,shell-inspection,shell-selection,shell-world-panel,theme-pack}.test.js
# d7604cc2
node --test --test-concurrency=2 tests/{workspace-dispatch,influence-projection,shell-dispatch,worldline-panel-runtime,worldline-schema-matrix,worldline-renderers-binding,field-receipts,inspection-report}.test.js tests/{derived-fields,condition-evidence,duration,duration-index,duration-settlement,offstage-precision,runtime-random-boundary,workspace-changes,workspace-program,workspace-settlement,workspace-queries,workspace-terms,workspace-routing,workspace-revision,worldline-schema-guard}.test.js tests/{workspace-acceptance,timeline,offstage-life,itineraries,state-transitions,parameter-registry,blank-context,reply-workspace-reuse}.test.js
# 两个提交分别检查
npm run build:extension
python3 tools/build-phone.py
npm run test:build
node tools/check-module-index.mjs
```
