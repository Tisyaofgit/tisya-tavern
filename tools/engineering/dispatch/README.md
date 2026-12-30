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
