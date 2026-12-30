# 复跑人物、图鉴与总调度

[设计、结果和范围](../../../docs/engineering/atlas-dispatch.md) · [原始迁移对照](../assembly/README.md) · [参数和任务](../dispatch/README.md#write)

在独立、干净的产品检出里运行。实测 Node 24.24.0，使用产品锁文件的开发依赖。需要本地已有手册远端跟踪分支。指定同一个手册提交提取各目录。实验只使用合成数据和进程内的 fake-indexeddb，无需现有存档或服务密钥。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test "$t"/{dispatch/*.test,base/base.test,store/workspace.test,delta/graph.test,atlas/*.test}.mjs
node "$t/assembly/cutover.mjs" "$TISYA_PRODUCT"
node "$t/atlas/rehearsal.mjs" "$TISYA_PRODUCT"
```

- 2026-12-30 底座与调度测试共 88 项，含原 73 项、7 项索引与诊断、6 项来源、2 项维护。均通过。两项联测脚本另计。
- [原对照](../assembly/cutover.mjs)与[本轮联测](rehearsal.mjs)共用[隔离加载器](../assembly/atlas-trial.mjs)。只替换带专用查询参数的两个模块，加载后解除挂钩。前者保留空字段更新作为旧对照，后者改用绑定到本次请求的独立维护清单。两个脚本分进程运行。
- 原对照应得 `oldDiscrepancies=2`、`finalDiscrepancies=0`、`replays=7`。新联测应得 `repair.before.different=2`、`repair.after.different=0`、`control.matchingCatalogs=true`、`control.missingOriginDetected=true`、`ordered.nameHistory=2`，最终 `saves=5`、`notifications=5`、`final.different=0`。
- [author.mjs](author.mjs)是测试用的可信装配。编辑者只能请求选定对象的改名和换绑。`exercise` 是脚本内部的有序操作对照，不能导出为面板、模型或通用插件的自由写入口。`preview` 产出计数和一次维护计划的确认入口。`report` 记录取档、复用、尝试、成功、重放、通知及显示失败次数。
- [audit.mjs](audit.mjs) 的 `auditAtlas` 只给固定码和计数。`inspectAtlas` 只供维护端解析可证实的坐标。拒绝用部分清单修复。依赖[人物来源校验](origins.mjs)。[报告回归](audit.test.mjs)把只读诊断接入原报告收集器，覆盖空、缺证据、错误、超时、失效和导出内容。

## 原产品基线

```bash
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{matrix-atlas,matrix-atlas-cache,field-history,matrix-lifecycle,reply-workspace-reuse,database-snapshot,projection-cache,final-projection-cache,inspection-report,shell-inspection}.test.js
```

以上构建核对、38 组 664 个脚本的归属检查、10 份相邻测试 141 项通过。未执行全量发行测试。单独在产品根目录执行 `node tools/architecture/atlas-check.mjs` 可以复现原缺陷，预期退出码 1，`runtime` 与 `host_mock_cas` 都报 `ATLAS_INDEX_DIVERGENCE`。原对照用候选实现再跑这两条检查，均为 `OK`。这些结果不能代替真实酒馆、原生存档书或 Android 验收。
