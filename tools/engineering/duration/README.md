# 持续状态的通用边界试验

[交互框架](../../../docs/engineering/interaction.md) · [唯一待办](../../../docs/engineering/backlog.md#core-04) · [规则实现](duration.mjs) · [隔离检查](duration.test.mjs)

在 Node 24.24.0 和 Bash 下从干净的产品基线与同一个手册版本复跑。使用合成输入，不需要模型、真实存档或前端服务。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,adoption,rebirth,duration} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test "$t/duration/duration.test.mjs"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test}.mjs
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{state-domains,state-linkage,state-topology,state-transitions,state-formulas,state-registry,timeline,conditions,condition-rules,matrix-condition-service,inspection-report}.test.js
git status --short
```

## 调用约定

```js
const rule = compileDuration({
  key: 'progress', version: 'v1', clock: 'world',
  budget: 8, every: 2, untilEvent: 'closed',
  while: {stat: 'level', min: 5}, onLoss: 'pause'
}, {stats: ['level']})
const view = rule.resolve(frame)
const candidate = rule.preview(frame, {type: 'start', ref: occurrence})
```

- 可信工作区构造 `frame`。`binding` 携带 `world, history, clock, subject, source, generation` 及可选的绝对截止 `until`。`now` 是所属时钟的整数时点。`value` 为本次已有进度或明确的空值 `null`。该值是调用视图，具体记录适配由事实归属方负责。
- `current()` 固定授权、数据修订、所属历史和时钟。`permit(mode)` 分别核准只读或预览。`facts()` 只提供已授权的条件输入。`receipt(operation)` 在确知未执行时返回 `null`，已执行返回原指纹。查不到凭据权限时不得当成未执行。
- `resolve` 只读。`preview` 接受 `start / pause / resume / cancel / check / event / wake`。`ref` 由发生来源分配。`event` 另传 `name`。时间唤醒使用 `wake.token`。调用方登记条件依赖并在证据变化时发送 `check`，不可省略中途变化。
- `ready` 携带一次候选、发生标识、指纹、阶段变化与下一边界。`due` 要求回到最近边界。`unknown` 要求暂停相关推进，补齐依据后在原处重查。`stale / blocked / unmatched / unchanged / replay` 均不产生新效果。异常只用固定码。
- 先由现有执行者复核资格和修订，再统一提交。成功后把最新 `wake` 交给原时间线，若为空则撤掉该实例的旧排程。同一实例只有一个唤醒键。重读可由已提交实例恢复该边界。预览本身不会写库、安排后台任务或运行效果。
- [统一数据检查](../atlas/diagnostics.mjs)只输出 `DURATION_EMPTY / DURATION_CHECKED / DURATION_ERROR` 和检查及错误次数。超时、失效、不可用、切页、私有字段与异常内容另有回归。

## 2026-12-31 核验

直接检查 18 项，手册相邻 149 项，产品 11 份测试 216 项。三组均无失败、取消或跳过。构建检查及 38 组 664 个脚本的归属检查通过。

| 试验 | 能说明什么 |
| --- | --- |
| 同一规则换人物、地点、关系、物品 | 更换绑定后独立生效。不同历史、来源、代次或规则版本不能直接借用已有实例 |
| 有效时长 8，每 2 个时间单位一次，第 3 刻暂停，第 7 刻恢复 | 一跳到 20 与逐刻重建排程，都在 2、8、10 产生周期，在 12 结束。到期时没有第四个周期 |
| 字段图、原状态转移与调度器 | 公式可影响维持条件，撤掉修饰不覆盖基础成长。到期不自动取得转移许可。同级冲突保留。模拟提交失败无部分结果，并发重试只采纳一次 |
| 原 Runtime 对照 | 固定效果由原执行器结算。试验只对照 3、6 两次周期与 9 到期，重放不多算。世界分钟推进不消耗有效用户回合 |

初次相邻检查的临时目录漏取 `assembly`，补齐后暴露 `identity` 与 `adoption` 依赖，复跑命令已包含。诊断断言曾把统一报告的检查用时 `elapsedMs` 误认作状态进度 `elapsed`。已改为核对具体字段和整个导出的隐私标记，再跑通过。这两处属于试验装配与断言。

未改生产加载、目录表或协议。测试替身负责持续实例的采纳与回执，原生固定效果对照单独运行。尚未验证新实例的正式落表、真实分叉重绑、多人并发、外部模型、真实酒馆与 Android。未执行全库发布门禁。
