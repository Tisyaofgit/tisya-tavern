# 药箱分批、搬运与历史回放

[设计与边界](../../../docs/engineering/cargo.md) · [持有期对照](../belongings/README.md) · [唯一待办](../../../docs/engineering/backlog.md#core-04)

从干净产品检出和手册版本复跑，使用 Node 24.24.0、合成物品和内存聊天。宿主回放单独执行，以便区分 Node 测试进程的内存读数。运行过程无需真实聊天或模型请求。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,adoption,rebirth,belongings,cargo} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test,identity/*.test,adoption/*.test,rebirth/*.test,belongings/*.test}.mjs
node --test --test-concurrency=1 "$t"/cargo/{containment,units,settle,legacy-control}.test.mjs
CARGO_SAMPLE=1 node "$t/cargo/host.test.mjs"
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{inventory,asset-accounts,evidence-lists-holdings,global-object-identity,common-unit-registration,object-assemblies,object-archive,form-time-text,world-framework,journey-orbs,journey-mail-store,initialization-opening,field-history,branch-recovery,database-snapshot,inspection-report,world-atlas,archive-products-consumption,list-actor-reference,itineraries}.test.js
git status --short
```

## 实验组成

| 入口 | 核对点 |
| --- | --- |
| [容器](containment.mjs) · [7 项](containment.test.mjs) | 非递归构建容器树。用先序区间去除选中范围的重叠。含 2 万层嵌套、跨层移动、非法嵌套和循环检查 |
| [质量单位](units.mjs) · [6 项](units.test.mjs) | 复用原 `compileUnitRatios`。以十进制精确分数校验每条路径，拒绝量纲、世界、偏移、精度和正反换算冲突 |
| [原表读取](inventory.mjs) · [结算](settle.mjs) · [26 项](settle.test.mjs) | 单件、分包、合并、交接、实际所有与保管、承重、拒写、去重、无权读明细及统一检查。内存回放使用原 Runtime 与唯一性校验 |
| [原产品对照](legacy-control.test.mjs) | 2 项。独立保留原 `SELL` 名称背包和原日程的直接角色容器行为。对照通过表示旧行为仍可复现 |
| [合成药箱](fixture.mjs) · [宿主回放](host.test.mjs) | 1 项。原 Matrix 接口和提交版本控制。拒写后重交、回执丢失、竞争提交、冷开、指定点分支、撤回及兄弟存档隔离 |

宿主提供绑定当前世界、使用者、历史、版本和规则的可撤销许可。`inventory` 只在有权获得完整状态的调度器里使用。`inspect` 和 `settle` 分别授权清单和动作。真实用户的权限、知情和叙事投放仍待联测。动作重试只使用原单和原内容。所有派生索引可以从现有记录重建。试验的整批预检会遍历所选工作区。正式接入前需要量测长档和局部变更范围。

统一数据检查仅发布 `CARGO_EMPTY`、`CARGO_CHECKED` 或 `CARGO_ERROR`、检查和错误次数。不可用、超时和切页丢弃走原路径。不会返回角色、具体物品、数量、去向、凭据或异常原文。
## 2026-12-31 核对

产品基线 `f3469974`，手册旧组 280 项、此次 41 项独立检查与 1 项宿主回放合计 322 项通过。产品 20 份相邻回归共 197 项通过。各组无跳过。构建检查和 38 组、664 个脚本归属检查通过。分组执行，未运行全库发布门禁。

1. 原存档接口在第一次拆分时以 `DERIVED_WRITE` 拒绝直接填写实体名称。新批次改建 `M_FIELD_REFERENCES` 指向物品定义，名称由原宿主派生。
2. 原样本把 1600 克负荷加 200 克空盒误判为超出 1800 克。回归改为正好装满允许，再向最内层加 1 克时拒绝。
3. 每步重建宿主的长回放两次耗尽约 2 GiB 的 Node 堆。分步记录显示第二次终止于创建分支。调整测试的宿主生命周期、低内存选项、快照范围与整档比对方式，未提高堆上限。最终冷开、分叉、撤回均通过。合成回放中 12 个存储写入采样点的堆用量在 203 至 749 MiB 之间，只是瞬时采样，不能推断峰值或单项优化的收益。写入样本含聊天锚点等宿主工作，不等于货物流转次数。

试验使用原宿主代码、原表和合成内存存储。真实酒馆、Android、联机、模型和用户存档未测。未将手册计划接入生产界面、运输或出售命令。
