# 复跑工作区总调度

[设计与测量](../../../docs/engineering/workspace-dispatch.md) · [BASE](../base/README.md) · [STORE](../store/README.md) · [字段联动](../delta/README.md)

以干净产品检出作只读基线，使用同一手册提交里的四个试验目录。实测 Node 24.24.0。已按锁文件安装依赖可跳过安装。

```bash
set -eu
test "$(git rev-parse HEAD)" = "f3469974a8bad4752d06ae69730092b85ed3e702"
test -z "$(git status --porcelain -uno)"
npm ci --ignore-scripts --no-audit --no-fund
tmp=$(mktemp -d)
git archive origin/docs/tisya-engineering-handbook tools/engineering/{base,store,delta,dispatch} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test "$t"/{base/base,store/workspace,delta/graph,dispatch/dispatcher}.test.mjs
for probe in base/demo store/read store/write delta/runtime delta/calendar delta/birthday delta/persist dispatch/commands dispatch/panels dispatch/commits
do
  node "$t/$probe.mjs" "$PWD"
done
```

| 入口 | 覆盖 |
| --- | --- |
| [dispatcher.mjs](dispatcher.mjs) · [refresh.mjs](refresh.mjs) | BASE 的宿主门面与可选显示接线。一个 STORE 显示信号对应一个调度器。页面只拿自己的结果。工具输入和字段依赖共用[值比较规则](../base/value.mjs) |
| [dispatcher.test.mjs](dispatcher.test.mjs) | 19 项。64 个同时等待者、主体隔离、换实现、撤权、失效、关闭、补读、错误、超时、缓存容量、提交覆盖、空结果与隐私。连同 BASE、STORE 和派生字段共 60 项 |
| [panels.mjs](panels.mjs) | 用产品表单解析器、控制器试验副本与 fake-indexeddb 逐项对照。`selections` 的位 1、2、4 分别表示标题、名单、年龄栏。7 种组合 × 独立、只并读、总调度、重绘。各次冷读重新开工作区。另验改名重开与已缓存后的拒绝 |
| [commits.mjs](commits.mjs) | [同一持久化用例](../delta/persist.mjs)注入不同的显示接线。断言提交成功两次、工作区刷新两轮、面板成功接收三份值。中断、并发落败、回执重放和同修订替换均未增加刷新 |
| [commands.mjs](commands.mjs) | 原 Runtime 内存事务，两次独立消耗、一次同意图重放、一次异参冲突和两次无权调用。共进入事务四次，实际扣除两次，无显示读取 |

**回归定位。** 首次负向试验发现当前版本证明失败时，已显示的旧值可能保留。另两项在异步释放期间撤销整轮或单个字段权限时仍返回旧值。当前轮失效时遮蔽其全部显示，并在恢复后补齐。被新轮赶上的结果直接丢弃，关闭后不再改动页面。BASE 在查询资源释放结束后再检查调用链与被选字段。三个用例保留在上述测试中。

**诊断和边界。** `report()` 只给出纯工具申请、启动、等待同一任务、已完成复用、淘汰、失败、超时、取消、在途、留存与关闭状态。`baseReport()` 保留 BASE 原计数，STORE 自行报告读取。`bindDisplay` 报告轮次、交付、不可用和待刷新数，不附带输入、私有值、键、角色身份和实现错误正文。

- `DISPATCH_DEFINITION`、`DISPATCH_SCOPE`、`DISPATCH_PANEL` 表示登记、实例边界或显示声明有误。`DISPATCH_INPUT` 表示纯工具参数超出数据范围。`DISPATCH_STALE` 表示失效或取消，`DISPATCH_FAILED`、`DISPATCH_TIMEOUT` 表示未产出有效结果或超时。调用者失效也可能先收到 `BASE_STALE`。
- 原型默认至多保留 128 个已完成的纯结果，按最近使用淘汰。`capacity: 0` 只合并在途计算。`timeoutMs` 默认 10 秒，限异步纯工具等待，不能抢占阻塞主线程的同步代码。超时只撤掉任务并发出取消信号。实现须主动响应，迟到的结果无权写入。两个参数是试验取值。
- 所有数据均为合成。Node 加载钩子只影响指定 URL 对应的产品控制器副本。真实授权、业务索引、备份与写入区、宿主诊断和手机端开销还需正式接线验收。

## 相邻产品回归

```bash
node tools/check-module-index.mjs
npm run test:build
node --test --test-concurrency=2 tests/{reply-workspace-reuse,database-snapshot,projection-cache,final-projection-cache,worldline-package-workspace,worldline-panel-runtime,worldline-renderers-binding,matrix-message-identity-race,matrix-atlas-cache,shell-inspection,inspection-report,matrix-lifecycle}.test.js
```

模块归属校验 38 组 664 个脚本，构建校验通过。12 份相邻测试共 145 项通过，失败、取消和跳过均为零。未运行全库发布门禁、真实酒馆、外部模型或 Android 真机。
<a id="write"></a>
## 统一写入调度

[五组顺序及公约](../../../docs/engineering/workspace-settlement.md)沿用上述环境和路径，加入写入侧回归。

```bash
export TISYA_PRODUCT="$PWD"
node --test "$t"/{base/base,store/workspace,delta/graph,dispatch/dispatcher,dispatch/work}.test.mjs
for probe in oil shift settle
do
  node "$t/dispatch/$probe.mjs" "$PWD"
done
```

- [参数](parameters.mjs)只登记约束和权限。[执行](work.mjs)在注册时用产品 Timeline 确定任务顺序，按字段接上前序，再用就绪队列分派工作。`d.action(definition,options)` 将其接到 BASE 命令，受宿主权限与生命周期约束。传入 `Timeline, parameters, tasks, open`。试验默认每笔最多四个在途任务，夜班用两个。不同意图在同一执行入口排队，等前一项结束再取基线。不同入口不共享此队列。
- [13 项写入回归](work.test.mjs)与 60 项既有试验共 73 项通过。覆盖依赖环、同字段次序、显式原值、跳过与传值、跨归属输出许可、日志筛选、撤权、取消、重复意图与 1,000 个就绪任务在上限 7 时的峰值。另有前述 10 个脚本及以下 3 个脚本通过。产品基线和相邻回归范围不变。
- [油桶](oil.mjs)反向登记五组。依赖优先、无前置时按优先度、同级按登记次序、竞争最后一份、先增后减末态相同。每笔只交一次，未给同一发生证明的历史分别保留。
- [夜班](shift.mjs)合成条件与工具联测。检查与领油并发，先完成的领油解锁点灯，检查结束前已派出下一项。两份相同参数仅做一次格式化，五条候选记录最后保留三条。
- [提交](settle.mjs)使用原 Runtime 和现有写入试验的原子版本校验。三次 CAS 尝试中一次注入回滚，一次成功，一次基线失效。另验重放和同号异参冲突。日志表为合成业务包的一部分，仅含历史和检查，本例没有额外持久服务。
- 诊断 `diagnose` 只收阶段、启动、跳过、未知、峰值、提案和最终字段与记录数量。任务可报告可恢复的错误摘要，临时内容不交给存储。致命错误放弃整笔候选，原错误保留给可信调用者。`WORK_DEFINITION / WORK_ACCESS / WORK_MISSING / WORK_CYCLE` 校验登记，`WORK_VALUE / WORK_WRITE / WORK_OUTPUT` 校验数据与传值，`WORK_RECORD / WORK_RECORD_CONFLICT` 校验日志。`WORK_CANCELLED` 阻止提交前的迟到结果。存储已经受理时由其确认成败。
- 核心协议假设所有已登记步骤均为可信无副作用的提案函数。`input` 只放各任务都获准共享的业务参数。跨模块输出由 `gives` 指定一级字段，复杂对象必须先在领域内裁剪。授权变化应撤销整个代次。正式接入仍需核真实失败归档、并发上限与超时、异步副作用、跨端回执和统一诊断。
