# 复跑渡口的两条新线

[完结重开与人物记忆](../../../docs/engineering/rebirth.md) · [历史分叉](../../../docs/engineering/atlas-histories.md) · [人物采用](../adoption/README.md)

使用 Node 24.24.0，在产品干净检出和临时手册目录之间只传路径。原宿主使用内存存档，个人证据使用另外构造的合成事件。无真实聊天、持久化私页、提示词改动或模型调用。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,adoption,rebirth} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test,identity/*.test,adoption/*.test,rebirth/*.test}.mjs
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{branch-recovery,timeline,event-memory,character-knowledge-projection,character-knowledge-adversarial,initialization-worldline,worldline-openings,worldline-story,worldline-bundle,worldline-git,fate-atlas,fate-turn,fate-effects,field-history,database-snapshot,inspection-report}.test.js
git status --short
```

## 2026-12-30 的结果

手册 **231 项**，其中本次新增 27 项。产品原有 16 份相邻回归 **149 项**。两组无失败、无跳过。构建检查和 38 组、664 个脚本归属检查通过。

| 入口 | 实验与限制 |
| --- | --- |
| [原生分叉](fork.test.mjs) | 合成宿主确认一轮，试验把这一版选作结局。两次建立新聊天，首次持久写入即核前缀、体力、事件、审批和归档批次。在其中一份打开私人读取，改选后重开宿主，原档与兄弟档逐项不变。私人窗口仍在试验进程内，未实现跨进程恢复 |
| [个人证据](witness.mjs) | 用原 `bindEventMemory` 写入个人亲历、在场和事后听说。第一次运行因虚构世界缺少历法被拒，补齐夹具时间，未放宽原检查 |
| [读取与计数](return.mjs) · [24 项](return.test.mjs) | 用已核实的有效历史、人物和事件对应缩小读取。只读原书中本人亲历与目击。次数由本线已确认的本人认出事件去重计算。检查错误、空结果、撤权、切档、超时和无私文报告 |
| [命途投放](folio.test.mjs) | 两篇共 12 组，核内页、参考、续填以及批准开关。非主控的获准动作可发，旧生设置和旧值未发。续填开放格分别为 6、8、9、10 和 3、4 |

`RETURN_UNVERIFIED` 表示建立窗口时历史或证据不足。`RETURN_UNAVAILABLE` 表示取用时来源、受众或权限失效。统一数据检查的 `rebirth` 块复用既有检查计数，只有 `RETURN_EMPTY`、`RETURN_CHECKED`、`RETURN_ERROR`、检查次数和错误数。无权查看某条证据时原记忆服务可直接返回空。

**复用前提**　试验输入由可信宿主提供，外部调用者无权自行填写「已封存」、角色对应、来源与事件的对应表、当前许可或认出事件。这里只验一个已选来源、同源分叉和有签名的已确认历史，未接入真实档案封存、跨世授权登记、身份解析或记忆提炼。`current` 由宿主同步检查作用域，正式异步实现还须逐次复核读取前后的工作区。首版拒绝无签名的导入基线。旧档能恢复普通开局，不代表有足够证据自动生成重生记忆。
