# 复跑稳定身份与同名续写

[公约和边界](../../../docs/engineering/stable-identity.md) · [前置试验](../atlas/README.md#world-names)

2026-12-30 在干净的产品检出运行。使用 Node 24.24.0、产品锁文件和单独的手册归档。需要本地已有两个修订。每个独立脚本开一个进程，所有人物、聊天、书目和 IndexedDB 都是合成样本。没有调用模型、浏览器和用户资料。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,adoption} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test,identity/*.test}.mjs
for name in identity/controls identity/trial atlas/world-trial atlas/branches atlas/rehearsal
do
  node "$t/$name.mjs" "$TISYA_PRODUCT"
done
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{global-object-identity,source-definition-identity,source-definition-closure,workshop-genesis-identity,workshop-genesis-transfer,world-atlas-transfer,database-identity,matrix-identity,matrix-identity-save,user-identity-service,user-identity-origin-recovery,object-archive,object-assemblies,branch-recovery,field-history,matrix-atlas,matrix-atlas-cache,matrix-minimal-forms,matrix-creation-sheets,database-snapshot,character-knowledge-adversarial,inspection-report}.test.js
git status --short
```

## 判读结果

| 检查 | 这次看到什么 |
| --- | --- |
| [原宿主对照](controls.mjs) | `originalAcceptedLinkOnlyChange` 与 `ambiguousOnReopen` 均为真，代表成功复现旧错误。将来产品修复后应改为验证提交前已拒绝 |
| [来源](source.test.mjs) 8 项 | 书目、来源版本、换号、无世界绑定、删除、内部表、权限和整批复核 |
| [原表单适配](forms.test.mjs) 10 项 | 裸编号对照、双人双向关系、原状态续接、失效选择、旧档错指、越权与自定义关系名 |
| [命令与报告](operations.test.mjs) 6 项 | 同名与同号、独立位置、换档与篡改、结构查重、统一诊断 |
| [首存及完整历史](trial.mjs) | 空档一笔建立首行和索引。另一个历史锚点后一次创建 10 个具名对象，共 14 行，两件实物另建。表单产生 6 行，分别核两份档案、两条状态和两个方向的关系 |
| [同一历史内重新打开](trial.mjs) | 改名后改回、两份同名来源、当地改名后同源重开、改版和占号。撤回后保留首行，原单返回 `OPERATION_DETACHED` |
| [原专名登记](../atlas/world-trial.mjs)、[分叉](../atlas/branches.mjs)、[维护](../atlas/rehearsal.mjs) | 原登记一批 6 行，重放和过期拒绝。双历史写入 3 次，关闭后活动窗口为 0。维护结束 `different=0` |

手册 173 项通过，含上次的 149 项。产品基线 22 份相邻测试共 277 项通过。两组均无跳过。构建校验与 38 组、664 个脚本归属校验通过。独立场景单列，未并入测试项数。没有运行整库、实机或真实模型验收。

## 接口归属

1. [作者装配](../atlas/author.mjs)读取受信存档及版本头，复用历史核验与图鉴检查。`identityAccess(snapshot)` 提供有效授权和已固定的定义书条目。工作项由宿主签发，不能让模型自己填“确认新建”。`trial.mjs` 里的布尔授权是合成测试替身。
2. [来源预检](source.mjs)从产品书目网关读取的结果提取原有来源信息。对同一书目核存量记录及活跃回执。回执只可阻止重复采用，不能单独授予重用权限。只为本批建立临时索引，源对象与元数据仍归 Matrix。
3. [提案和确认](operations.mjs)沿用 `WORLD` 和 [总调度](../dispatch/dispatcher.mjs)。`author.objects({intentRef,steps})` 返回 `ready`、`reuse` 或 `replayed`。只有可写预览提供命令。拒绝时 `IDENTITY_REVIEW` 表示待核，`IDENTITY_DENIED` 表示权限或提案不符，`IDENTITY_ORIGIN_CHANGED` 表示原点被替换。预览版本过期、存储竞争和撤回使用原错误码。
4. [表单](forms.mjs)面向已获准的作者。`person(entityId)` 的选择仅在本次装配存活，`propose` 在本轮原生表单中验证回读，仅生成候选改动。`IDENTITY_FORM_DENIED` 不回显内容。示例只开声线、情境性格、姿态、即时外观、态度及相处方式。
5. [隔离加载](overlay.mjs)把 [A10 内存候选](../assembly/atlas-trial.mjs) 的一处检查替换为限定范围的判定。已确认数组仅能使用一次，未确认数组不能创建具名对象。原人物绑定、状态、量表、活动持有、关系、事件等继续核验。此命令面没有开放删除、合并和换绑。A10 的授权换绑试验单独运行。
6. [统一诊断](../atlas/diagnostics.mjs)复用 `diagnosticReader`。把 `author.identities` 传给 `identities` 即可读取预览核验次数、异常次数和固定结果码。失权后不提供计数。检查覆盖空、正常、异常、无权、超时、迟到和隐私标记。命令的正式回执和提交次数继续由宿主管理。

本试验偏重正确性。复核比较会重读已授权快照和检查完整索引。正式热路径的性能、存档书迁移、多人同时编辑及真实世界书变更通知仍需接入测试。
