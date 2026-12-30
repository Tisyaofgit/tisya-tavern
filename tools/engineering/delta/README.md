# 复跑字段依赖、增量计算和变化分发

[设计与测量](../../../docs/engineering/field-updates.md) · [工作区读取](../store/README.md) · [产品基线](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/AGENTS.md)

仅在干净产品检出与独立试验目录运行。实测 Node 24.24.0，使用产品锁定依赖和已获取的手册分支。以下为 Bash 命令，已有对应依赖可跳过安装。

```bash
set -eu
test "$(git rev-parse HEAD)" = "f3469974a8bad4752d06ae69730092b85ed3e702"
test -z "$(git status --porcelain -uno)"
npm ci --ignore-scripts --no-audit --no-fund
tmp=$(mktemp -d)
git archive origin/docs/tisya-engineering-handbook tools/engineering/{base,store,delta} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test "$t"/{delta/graph,base/base,store/workspace}.test.mjs
for probe in store/write delta/calendar delta/runtime delta/birthday delta/persist
do
  node "$t/$probe.mjs" "$PWD"
done
```

| 试验 | 验证范围 |
| --- | --- |
| [graph.mjs](graph.mjs) · [graph.test.mjs](graph.test.mjs) | 依赖登记、实际使用的分支、同值换绑、求值顺序、状态、单位、预览作废、订阅授权与失败隔离。另对照 1,000 笔确定性输入和弃稿。新 12 项连同 BASE 16 项、STORE 13 项共 41 项通过 |
| [runtime.mjs](runtime.mjs) | 单个 Runtime 实例内的对照。相同输入和原表达式，两个记录的六次对照结果一致。一次改动的原版求值 10 次，候选 4 次。没有替换原文件、原型或引入动态脚本 |
| [calendar.mjs](calendar.mjs) · [birthday.mjs](birthday.mjs) | 复用产品历法、Timeline 和三值条件。5,400 个日期、明确与不确定生日、日程替换、快进、阈值、撤权、阶段停传、同批变更和 1,000 个活跃年龄字段的到期范围 |
| [persist.mjs](persist.mjs) · [写入保护](../store/write.mjs) | 原事务、合成 IDB、注入中断、并发、同修订替换、重开回执与按需读回。写入候选只在 Node 加载钩子指定的控制器副本中加入，原脚本仍可独立运行 |

**内部接口。** `plan` 只接收领域已核准的末态输入，`accept` 由持久化入口在成功后调用。定时字段以 `{value, at}` 返回当前结果和下一次逻辑时点，`at: null` 表示等待输入变更。只给确定性同步函数登记。读取当前值用 `read`，不经过求值与提交。每个图绑定单一可信上下文。外部调用者没有直接读取任意字段的能力。

**失败处理。** 缺引用、循环、直接写派生字段、逾期计划和向后推进时钟分别报告 `DELTA_MISSING`、`DELTA_CYCLE`、`DELTA_READ_ONLY`、`DELTA_STALE`、`DELTA_TIME`。公式执行异常停止预览。已提交的刷新错误只计数。明细只用于受控自检，生产统一报告只收允许的计数、状态与固定失败码。

### 相邻回归

```bash
node tools/check-module-index.mjs
npm run test:build
node --test --test-concurrency=2 tests/{timeline,matrix-engine,matrix-condition-service,state-formulas,state-linkage,condition-rules,conditions,effect-runtime,matrix-lifecycle,matrix-atlas-cache,matrix-atlas,field-history,reply-workspace-reuse,worldline-panel-runtime,inspection-report}.test.js
```

同一基线的 38 组 664 脚本归属检查与构建通过。上述 15 份文件共 276 项通过、零失败、零跳过。属于工程手册中的试验。未跑全库发布门禁、真实酒馆、外部模型或手机真机，也未迁移存档。
