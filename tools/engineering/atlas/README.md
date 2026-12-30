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
node --test "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test}.mjs
node "$t/assembly/cutover.mjs" "$TISYA_PRODUCT"
node "$t/atlas/rehearsal.mjs" "$TISYA_PRODUCT"
```

- 2026-12-30 底座与调度测试首轮共 88 项，含原 73 项、7 项索引与诊断、6 项来源、2 项维护。均通过。两项联测脚本另计。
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
<a id="history"></a>
## 双历史与术语联测

沿用上面的产品检出、`TISYA_PRODUCT` 与 `t`。新测试走 [fixture.mjs](fixture.mjs)，共用原版和候选宿主、命令、IDB 工厂与版本检查。单历史与双历史各起一个进程。

```bash
node --test "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test}.mjs
for probe in store/write delta/persist dispatch/settle atlas/rehearsal atlas/branches
do
  node "$t/$probe.mjs" "$TISYA_PRODUCT"
done
node --test --test-concurrency=2 tests/{branch-recovery,character-knowledge-adversarial,character-knowledge-projection,database-snapshot,matrix-history-window,matrix-host-lifecycle,matrix-lifecycle,prompt-boundary,matrix-atlas,matrix-atlas-cache,inspection-report,shell-inspection,reply-workspace-reuse,final-projection-cache}.test.js
node --test --test-concurrency=2 tests/{global-object-identity,state-registry,form-field-alias,narrative-semantics,knowledge-evidence,knowledge-retrieval,fate-effects,tag-system}.test.js
```

2026-12-30，f3469974。底座和调度 104 项，含前一组 88 项。新增 [4 项窗口与报告](windows.test.mjs)、[5 项可见性与别名](visibility.test.mjs)和 [7 项术语及调度](../base/terms.test.mjs)。两组原产品相邻检查 176 项和 62 项。构建及归属检查通过。脚本另验存储拒写、增量投影、调度中断与重放、单历史和双历史。没有运行全量发行门禁。

[双线脚本](branches.mjs)应得 `fork.sameRevision=true`、`aliases.rolledBack=true`、`rollback.viewAheadOfDisk=true`、`delivery.preCommitRevocationRejected=true` 和 `delivery.lateSavedOnlyInOriginal=true`。`writes=3` 只统计窗口提交，另一次别名修改由原事务直接提交。`reads=22` 统计受测窗口与命令入口，排除建档、管理操作和冷开对照。`live=0` 表示所有显示已解绑。窗口与词表的计数经 [diagnostics.mjs](diagnostics.mjs) 接入诊断试验。

原版对照固定了两处暴露路径。源姓名加锁后仍命中派生实体，三档真名锁均可被原版读者查询搜到。若更换基线后这些对照不再成立，先重新核对修复，再更新原版断言。初次测试还把带所属区域的对象用作字段定义，得到 `TERM_DEFINITION`。现已拆分两种样本，分别检验定义碰撞和对象重名。

[跨历史边界](../../../docs/engineering/atlas-histories.md) · [同义词解析](../../../docs/engineering/terms.md) · [唯一待办](../../../docs/engineering/backlog.md#core-04)

<a id="address"></a>
## 称谓与知情

沿用页首固定检出和 `t`。先跑单项，再跑含该单项的整组。相邻产品回归在产品根目录跑。

```bash
node --test "$t/atlas/address.test.mjs"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test}.mjs
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{character-knowledge-adversarial,character-knowledge-projection,prompt-boundary,global-object-identity,knowledge-disclosure,knowledge-revisions,knowledge-evidence,knowledge-retrieval,branch-recovery,matrix-atlas,matrix-atlas-cache,field-history,inspection-report,shell-inspection,state-registry}.test.js
```

2026-12-30，f3469974。新增 [13 项称谓检查](address.test.mjs)，底座与调度共 117 项，15 份产品相邻回归 180 项。构建及 38 组 664 个脚本的归属检查通过。见[样本、权限边界和待验项](../../../docs/engineering/address.md)。

- 最早两项对照中，听者的 `event_ref` 受角色投影保护，亲耳听过却得到不可用。现由可信端只核对事件引用，保留角色读取限制，不向调用者交付事件内容。
- 复核时另证实适用范围未知、冲突的截止时间和相反的披露决定会放行私称。现有样本验证倒序仍只给周师傅。旧称停用后的识别和别名隔离分别有回归。
- [CAST](address.mjs) 的 `unit` 是调度入口。`read` 与 `report` 仅供可信端演练。诊断沿用 [diagnosticReader](diagnostics.mjs)，补了导出内容检查、空、错误、超时、迟到和换人。运行不需要用户存档，不会挂载到酒馆。未跑全量发行、真实宿主、模型或设备验收。
