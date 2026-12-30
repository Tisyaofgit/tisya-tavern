# 复跑人物子表和持有交接

[设计与示例](../../../docs/engineering/belongings.md) · [人物采用](../adoption/README.md) · [重生者](../rebirth/README.md)

使用 Node 24.24.0 和原产品的锁文件。先核对产品检出与手册版本。测试在内存中使用合成存档，不读取用户档案或请求模型。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,adoption,rebirth,belongings} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test,identity/*.test,adoption/*.test,rebirth/*.test,belongings/*.test}.mjs
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{evidence-lists-holdings,list-actor-reference,global-object-identity,inventory,asset-accounts,object-assemblies,object-archive,form-time-text,world-atlas-transfer,world-atlas,matrix-atlas-cache,initialization-opening,journey-orbs,journey-mail-store,field-history,branch-recovery,database-snapshot,event-memory,inspection-report,user-identity-origin-recovery}.test.js
git status --short
```

## 2026-12-31 的核对

手册 280 项通过，含本次新增 49 项。原产品相邻 20 份测试共 182 项通过。两组无跳过。构建检查与 38 组、664 个脚本归属检查通过。

| 入口 | 范围 |
| --- | --- |
| [子表取值](parts.mjs) · [采用计划](plan.mjs) · [合成来源](sample.mjs) · [断言](parts.test.mjs) | 31 项。先沿用原人物对应和基础字段比较。受信的作者工作区限定来源、目标、批量授权和明确映射。所选子表完整核对，提交前复核来源许可和目标时间点。测试同字换序、单位换算、生日、漏选、隐私、坏关联、双边冲突及统一检查 |
| [原宿主](host.test.mjs) | 1 项。原 Matrix 事务接收 7 行，包括档案、实体、原点引用、两项语言、一份身高与一份生日。目标单位、历法和地点已存在。模拟拒写、重复提交、冷开、改名并发、撤权、解除绑定和子行改动 |
| [反向索引](dependencies.mjs) · [断言](dependencies.test.mjs) | 8 项。对比旧目录的空集、有效子行、退场行、前后两位父对象、回退、单位、历法、地点、权限及历史失效。失效返回 `null`，受信调度器重建后再取数 |
| [实物](custody.mjs) · [断言](custody.test.mjs) | 9 项。保留原清单三行的对照。两把同名实物、同一把共有、交接、冲突、未知数量、地点隐藏和本地使用条件。亲历试验独立调用原 `bindEventMemory` 和手册 `privatePast` |

第一轮回归发现来源版本倒退虽已被父计划拒绝，外层仍笼统返回 `PART_REVIEW`。改为保留过期类别 `PART_STALE`，并覆盖同版换内容和旧版重放。`PART_DENIED` 表示缺权限，`PART_MAPPING` 表示对应或换算不可用，`PART_CONFLICT` 表示待比较。实物无法可靠定位时只报 `CUSTODY_UNAVAILABLE`。

统一检查沿用 [diagnosticReader](../atlas/diagnostics.mjs)。`parts` 与 `custody` 两块只保留检查及错误次数、固定代码和状态。测试覆盖空、可用、不可用、错误、迟到、超时及私文标记。计划和实物结果是作者工作区内部数据，不能直接交给叙事或普通读者。

跨世界来源采用原点已核实的合成快照，宿主模拟授予和失效。`valid()` 在测试存储提交前同步执行。使用现行持有记录的试验要求完整且已生效的历史，另行安排的将来交接不应预先写为本期持有。样本只验证已声明的整数比例和固定历法。不包含自动提取来源、通用历法转换、任意子表、容器嵌套、迁移入口或产品发布。
