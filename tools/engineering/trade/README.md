# 复跑渡口的交易与履约

[剧情与数据](../../../docs/engineering/trade.md) · [批次与容器](../cargo/README.md) · [调度器](../dispatch/README.md) · [待办](../../../docs/engineering/backlog.md#core-04)

产品检出保持在下列基线。手册试验整体从同一版本取出。Node 24.24.0，Bash，使用合成角色、账户、聊天和内存存储。无模型请求，不要在真实存档中执行。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,adoption,rebirth,belongings,cargo,trade} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test,identity/*.test,adoption/*.test,rebirth/*.test,belongings/*.test}.mjs
node --test --test-concurrency=1 "$t"/cargo/{containment,units,settle,legacy-control}.test.mjs
CARGO_SAMPLE=1 node "$t/cargo/host.test.mjs"
node --test --test-concurrency=1 "$t"/trade/{funds,settle}.test.mjs
TRADE_SAMPLE=1 node "$t/trade/host.test.mjs"
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{inventory,asset-accounts,evidence-lists-holdings,global-object-identity,common-unit-registration,object-assemblies,object-archive,world-framework,journey-orbs,initialization-opening,field-history,branch-recovery,database-snapshot,inspection-report,event-memory,matrix-minimal-forms,archive-links,list-actor-reference,itineraries,event-relation-identity}.test.js
node --test --test-concurrency=1 tests/{phone-life-full,phone-life-host,journey-mail-store}.test.js
git status --short
```

## 入口和责任

| 文件 | 职责 |
| --- | --- |
| [场景](fixture.mjs) | 在原药箱之上添加同币账户、报价与已批准的凭据。`proof` 解析业务凭据，`quote` 在订立时取约定，`present` 确认双方在场。测试并未实现真实人物或玩家的授权 |
| [交易](settle.mjs) · [21 项联合检查](settle.test.mjs) | 每个可信快照一个 `trade(ctx)`。`prepare([ref,ref])` 合并同一凭据，`reserveTogether(refs)` 接受同一时点、同批货的预留申请。两者只生成方案。上下文包括历史所有者、当前绑定、修订、时间、读写许可和宿主提供的凭据函数 |
| [同刻预留](reservations.mjs) | 先独立核验，再由 `rank` 读宿主给的优先级和序号。调用原 `createWork` 和 `Timeline`，用共享余量及每个付款账户做注册参数。同一业务凭据合并，成交顺序由调度器返回。只生成每个付款账户一行和每张成交契约一行。未中选不写。单据本身无效则拒绝整个候选组 |
| [账户](funds.mjs) · [5 项检查](funds.test.mjs) | 复用 `assetBalanceTarget`。核对可见性、主体、显式账户、同币、可写性和安全整数。已冻结定金与可用余额分列，拒收解冻无需卖家余额。退款须由卖家当前可用款支付 |
| [契约和预留量](../cargo/claims.mjs) | 从本历史的契约重建剩余份数和占用量，复核签收、退货及实际交接。按本单上限与账户总冻结额双重检查。旧货物动作也遵守未交承诺 |
| [库存](../cargo/inventory.mjs) · [交接](../cargo/settle.mjs) | 同一可信视图提供可见记录、物源、计量、容器和保管关系。交易内部只索取实物变更，不另发保存。普通货物入口不接受交易指令 |
| [原生存档回放](host.test.mjs) | 1 项。一个聊天复用一个低内存宿主。批量下单、迟到的竞争保存、落盘失败、重试、丢回执、冷开、分档成交和原档撤回。对比整包摘要及每个阶段的账户、批次、契约。采样只报写入次数和 Node 堆用量 |

## 交接约定

1. 调度器在工作区起点固定完整可信视图。该视图只读，切换世界、权限、人物、时间、历史或修订时整轮失效。`current()` 覆盖这些来源。各面板只传业务凭据引用，不能自行填写价款、账户、审批结果或排队顺序。
2. 单次申请以业务事件标识去重，窗口换名仍指向同一事件。订单号须是该历史中唯一、可展示的业务编号。一次真实签收只能核发一个业务事件号。不同凭据的真实分次签收必须保留。
3. 宿主在实际写入边界再检查 `valid()`，用原 `commitDatabase` 的版本控制一次提交。存储尚未确认时保留原始请求。对同一份已提交请求只取已有回执。已经进入新历史时，从当地契约续做，不重放原聊天事务。
4. `approved`、`unfilled`、`parcel` 和 `change` 仅给可信调用者。未提交前均属预览。`metadata.trade` 和交接关联摘要在试验内供核对，不得直接送入模型或诊断。正式接线前还要验证私有导出与权限过滤。

统一检查沿用 [数据诊断](../atlas/diagnostics.mjs)，只返回 `TRADE_EMPTY`、`TRADE_CHECKED` 或 `TRADE_ERROR` 和检查、失败次数。覆盖无数据、不可用、超时、异常消息、过期回调、切页和序列化脱敏。检查本身不重新报价、扣款或打开存储。

## 2026-12-31 核对

产品 `f3469974`。手册旧组 280 项、货物 41 项及宿主 1 项、交易 26 项及宿主 1 项，共 349 项。产品基础对照 20 份文件 265 项，手机商店、手机宿主与旅程邮件 3 份文件 34 项，合计 299 项。各组无跳过。统一构建检查、38 组与 664 个脚本归属检查通过。

其中一项只验契约计算。四份药可以任意分次签收，每次签收的整包均可退一次，未收的余量可以一次拒收或到期释放。枚举这组规则下的 751 条有效操作前缀，含只下单的起点。逐个检查剩余份数、实际持有的签收凭据、累计签收、退回、解冻数量与原价总额。物理交接和实际存储由另外的用例核对。

有一条对照直接调用产品 `carriedItemChanges` 生成尚未绑定实物编号的邮件持有行。修正前，拒收余量也会抛 `TRADE_INVALID`。修正后，同一次读取只建立一次 `workspaceFacts`，物品清单按需构建，受阻的实物交付不再妨碍独立解冻。测试确认邮件行完全不变。涉及预留和交接的试验仍要求可核清全部库存。

本轮复核把同名订单的可读编号、卖家账户异常时的解冻、篡改过的签收编号和另约转售都保留为回归。本次交易回放 12 个存储写入采样点的堆用量为 179 至 1074 MiB，含聊天锚点和分支操作。瞬时读数不代表峰值，也不能外推至移动端。

本试验遍历完整工作区重建临时视图。正式接入前需改为随原表提交增量更新必要索引，核验长档占用和多窗口授权。未跑全库发布检查，未验证真实酒馆、模型、联机或 Android。
