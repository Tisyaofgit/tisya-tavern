# 作用范围、影响合成与热更新

**后续接入**　[工作区调度与定义持久化](workspace-restore.md)已提供自动采用路径。下文保留首批版本的手动换版接口与当时的验证边界。

[重构提交 20701048](https://github.com/Tisyaofgit/tisya-tavern/commit/2070104841301b6b84af23bae912a38d19b97799) · [总蓝图](blueprint.md) · [底座验收](foundation.md) · [规则分工](interaction.md) · [唯一待办](backlog.md#core-04)

首批代码在重构分支。宿主以只读方式开放，尚未指定任何玩法自动启用。工坊包的选择、保存与恢复仍由 Matrix 和原装配器负责。现阶段热更新的粒度是一个已打开的规则视图，装配方显式提交候选。没有全局自动监听器，也没有新增设置库。

## 要加一种新功能时

| 需求 | 实现入口 | 更新路径 |
| --- | --- | --- |
| 换对象、字段、单位、所属关系或可见者 | 原对象的授权映射 | 同一计算规则换绑定。事实修订由 Matrix 提供，观察者或权限代次变动时重开视图 |
| 改加乘顺序、加上限下限、加新阶段 | 已登记操作的有序定义 | 对当前视图换版。已经登记的操作可重复使用 |
| 缺少可复用的原子运算 | 宿主登记有明确参数和量纲的纯函数 | 注册表和使用它的规则一次试算并发布。包里只引用键与版本 |
| 新类型需要持久化、独立授权或对外产生副作用 | 先核对[原维护组](service-map.md)和[迁移路径](architecture-a08.md) | 单独评估事实所有者、权限、失败恢复与停用。禁止用运算回调绕过统一写入口 |

**可扩展的界限。** 当前数值扩展只收两个有限数值，返回一个有限数值。注册者是宿主代码，必须保证纯函数和同步返回。此入口没有脚本沙箱，不能加载来自包、模型或故事正文的代码。若需要新的原生能力，先以受信代码交付。已经可用的宿主函数可在当前工作区随定义切换。

## 从宿主读取一次

[宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/2070104841301b6b84af23bae912a38d19b97799/engine/host.mjs)复用 `readPanelFacts` 的已核对视图。[计算因子](https://github.com/Tisyaofgit/tisya-tavern/blob/2070104841301b6b84af23bae912a38d19b97799/engine/factor-registry.mjs)复用现有表达式计算器。归属 RULE，生命周期由 BASE 的[定义换版](https://github.com/Tisyaofgit/tisya-tavern/blob/2070104841301b6b84af23bae912a38d19b97799/engine/lifecycle.mjs)管理。

```js
const view = host.openInfluences({frame, project, permit})
const plus = {key:'bonus', op:'add', version:1}
const rate = {key:'rate', op:'multiply', version:1}
const cap = {key:'limit', op:'min', version:1}
const capacity = (...steps) => ({rules:[{key:'capacity', steps}]})

let active = await view.reload(capacity(plus, rate), 0)
const first = await view.read(['actor.load', 'room.output'])
active = await view.reload(capacity(rate, plus, cap), active.generation)
const second = await view.read(['actor.load', 'room.output'])
view.close()
```

- `frame()` 提供 `world_ref`、`session_ref`、`branch_ref`、`actor`、`purpose` 和 `epoch`，均为稳定非空字符串。切换候选、撤权或更换观察范围必须更新代次。一个视图固定一份范围。聊天切出、手动关闭或代次改变后，迟到的读取与换版均不能交付。
- `project(snapshot, fromRevision)` 是受信模块的同步选择器。它从已批准的数据中选取必要字段，负责核实目标、来源、关系、是否已生效和输入权限。不能把借用的原表送到调用方。没有完整变化清单时返回该视图的全部获准绑定。用 `permit(id, scope)` 在交付时另核一次具体可见性。
- 首次装配和换版时，`fromRevision` 为 `null`，提交全量 `{targets,sources}`。后续可返回 `{fromRevision,targets,sources,removedTargets,removedSources}`，其中两个移除列表可省略。必须覆盖从上次成功读取到当前修订间的全部关联变化。选择器不能仅按上一次通知自报完整。回退到更早修订时重开视图。
- `read` 只返回代次、修订和所申请且有权得到的 `{id, value, unit}`。并发读取在同一视图、同一代次共用一次已核验查询。未用的目标、来源与关系不会随结果传给调用方。

### 绑定数据形状

```js
const targets = [
  {id:'actor.load', rule:'capacity', unit:'kg', base:10, groups:['team']},
  {id:'room.output', rule:'capacity', unit:'items/h', base:10}
]
const sources = [
  {id:'a', rule:'capacity', step:'bonus', amount:5, unit:'kg', groups:['team']},
  {id:'b', rule:'capacity', step:'bonus', amount:5, unit:'items/h', targets:['room.output']},
  {id:'c', rule:'capacity', step:'rate', amount:2, unit:'1', targets:['actor.load','room.output']}
]
```

这里的目标编号指向稳定字段。来源编号对应一条具体贡献，复用原实例、代次和贡献项的身份。一个效果提供多项贡献时分别给出稳定编号。不同来源即使数值相同也同时保留。同一来源经多条关系命中同一目标只算一次。删除来源只撤它的影响，不会恢复过去的基础值。已发生的扣款和产出仍归原事务。

上面的两次读取分别得到 30 和 25。第二次允许引入 `limit`，尚无提供上限的来源时这个阶段不改变结果。后续让某个来源给出与目标同单位的上限即可生效。相同阶段按稳定来源键排序。倍率使用 `1`，加量与上下限要求同单位。换算由原有 FORM 入口完成。

### 热更新与恢复

`reload({rules}, expectedGeneration, operators?)` 在本视图原子替换完整定义。工作区内的代次用于防止过时提交，操作版本用于绑定确切实现，数据修订用于检测事实变化。三者独立。宿主显式传第三参数才会更换自定义操作集，传空数组表示撤下扩展，只剩内置操作。仍有依赖时拒绝撤下。

1. 核旧代次、作用域和声明，解析精确版本。内置操作不能被覆盖。数据定义内的可执行字段被拒绝。
2. 用当前核准的事实验证整个候选。引用缺失、来源冲突、量纲不符、溢出、运算失败或范围失效时不切换。成功后使用下一代。拒绝一份候选不授予重读旧数据的权利。
3. 普通增量读取只计算移入、移出、受原来源或新来源影响的目标。先在临时结果中完成运算，再更新可丢弃的反向索引。等值换源仍换掉依赖。加载完整绑定和热换版会重算整个视图。
4. 旧程序不保留为历史事实。要回退规则，重新提交已确认的旧定义与所需操作版本，使用当前代次校验。若已修改持久结构，走显式迁移。重新打开时由装配方从正式记录重新提供定义。只读视图不自行保存偏好、改写存档或重新发放奖励。

## 验证入口

2026-12-31 在同一提交运行专项 17 项、相邻 291 项，失败、取消、跳过与待办均为零。正式扩展构建、构建产物校验与 38 组 665 脚本归属检查通过。Matrix 采用 Node 合成存档。未跑整库、真实酒馆、外部模型和 Android。

[专项回归](https://github.com/Tisyaofgit/tisya-tavern/blob/2070104841301b6b84af23bae912a38d19b97799/tests/influence-projection.test.js)包含两类绑定、重叠范围、等值换源、失败后的原索引、热升级和撤下、同轮合读、迟到请求、隐私、180 步变化与全量结果对照、万字段局部重算及 Matrix 宿主合成存档回读。

```bash
npm ci --ignore-scripts --no-audit --no-fund
node --test tests/influence-projection.test.js
node --test --test-concurrency=2 tests/{archive-variables,condition-rules,conditions,inspection-report,matrix-condition-service,matrix-host-lifecycle,matrix-lifecycle,production,shell-inspection,state-domains,state-formulas,state-linkage,state-profiles,state-registry,state-topology,state-transitions,timeline}.test.js
node tools/check-module-index.mjs
npm run test:build
```

万字段试验测的是已获得可信增量后的重算数量，不能推断存储查询、浏览器或真机耗时。统一诊断仅输出阶段、固定错误码、代次与计数。未接入原生效果写入、自动安装、跨窗口广播或历史规则迁移。
## 增量复测

[测量脚本](../../tools/engineering/foundation/projection-bench.mjs)与[产品回归](https://github.com/Tisyaofgit/tisya-tavern/blob/2070104841301b6b84af23bae912a38d19b97799/tests/influence-projection.test.js)分开维护。用 Node 24.24.0 在 10,000 个字段上交替运行两种读取，并逐轮核对期望值。每轮都只取两个结果。下面是在同一工作区相邻测试运行期间的一次记录，只用于确认计算范围。样本较少，耗时随环境和负载变化，不设为验收阈值。

| 路径 | 样本数 | 每轮求值目标数 | 耗时中位数 |
| --- | ---: | ---: | ---: |
| 首次装配 | 2 | 10,000 | 640.825 ms |
| 未提供完整增量时全量读取 | 12 | 10,000 | 336.855 ms |
| 修改一个基础值 | 6 | 1 | 0.189 ms |
| 修改一项覆盖百个目标的影响 | 6 | 100 | 4.674 ms |
| 整份定义热更新 | 2 | 10,000 | 213.004 ms |

从已安装依赖的产品提交运行以下 Bash 命令。测试使用内存合成的输入，包含规则验证与计算，不含读盘、网络、页面渲染和数据库筛选成本。

```bash
export TISYA_PRODUCT="$PWD"
tmp=$(mktemp -d)
git archive origin/docs/tisya-engineering-handbook tools/engineering/{foundation/projection-bench.mjs,rebirth/product.mjs} | tar -x -C "$tmp"
node "$tmp/tools/engineering/foundation/projection-bench.mjs"
```
