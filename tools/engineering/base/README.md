# 复跑 BASE 与定向字段读取

[模块公约与数据](../../../docs/engineering/base-contract.md) · [复用清单](../../../docs/engineering/service-map.md) · [产品基线](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/AGENTS.md)

本目录保存在工程手册。只需一份干净的产品检出，在产品根目录临时取出试验脚本。使用 Node 24.24.0、产品锁定依赖和已获取的手册分支。下列步骤不切换分支。若已有对应依赖，可略过安装。

```bash
set -eu
test "$(git rev-parse HEAD)" = "f3469974a8bad4752d06ae69730092b85ed3e702"
test -z "$(git status --porcelain -uno)"
npm ci --ignore-scripts --no-audit --no-fund
tmp=$(mktemp -d)
git archive origin/docs/tisya-engineering-handbook tools/engineering/base | tar -x -C "$tmp"
d="$tmp/tools/engineering/base"
node --test "$d/base.test.mjs"
for task in person cells atlas panel demo
do
  node "$d/$task.mjs" "$PWD"
done
node "$d/demo.mjs" "$PWD" --catalog
```

`--catalog` 从同一组实现生成启用的五个声明，不写注册表。所有数据均为程序构造。没有产品检出时，仅 `node --test base.test.mjs` 可以单独在本目录运行。

| 入口 | 本轮结果与断言 |
| --- | --- |
| [base.mjs](base.mjs) · [fields.mjs](fields.mjs) · [base.test.mjs](base.test.mjs) | 16 项通过。含版本、写权限冲突、可选与传递依赖、旧句柄、撤权、失败清理、位置合并、越权和物品实例复用 |
| [person.mjs](person.mjs) | 产品表单编译器、Runtime、原点与可见性检查。姓名和带单位的零值正确，29 个拒绝用例。可信作者范围，不能扩推到其他受众 |
| [cells.mjs](cells.mjs) | 自有 fake-indexeddb 实例。只对带随机查询串的控制器副本用 Node 加载钩子插入候选写法。验证单字段、合取、旧写端、同修订替换、修改、撤权、冲突、最后一次写请求后中止与重开。统计本实例发出的请求，含未命中和随后中止的请求 |
| [atlas.mjs](atlas.mjs) | 另一个合成库。产品 Matrix 宿主显式准备两次成功提交，未绑定、未建索引、已建索引重开均无额外提交。内部仍读整份快照 |
| [panel.mjs](panel.mjs) | 真实工作区、注册表、面板运行时和合成 DOM。五次挂载全部释放，旧结果、无效值、同时开两窗、额外字段和中止通过 |
| [demo.mjs](demo.mjs) | 标题与名单分别读一项、两项，主包内容读取为零。按消费者检索工具可见字段。图鉴四次挂载与释放，五次有效发布，九次操作全部关闭，两个无效查询按预期拒绝，订阅和清理错误归零 |

**诊断边界。** `report()` 只给计数与结束状态。`BASE_SELECT` 拦下未开放的字段，`FIELD_UNAVAILABLE` 汇总不可取的值，`BASE_STALE` 拒绝失效操作。`CELL_UNAVAILABLE` 留在存储试验内。`--catalog` 和测试脚本输出供工程复核，不接入普通诊断。正式预览与接入另按产品统一报告要求验证。

同一基线另跑模块索引、构建检查和以下相邻测试，38 组 664 脚本，10 份文件 146 项通过、零跳过。未跑全库发布门禁、真实宿主、模型或手机真机。

```bash
node tools/check-module-index.mjs
npm run test:build
node --test --test-concurrency=2 tests/{worldline-panel-runtime,worldline-package-workspace,worldline-renderers-binding,native-plugin,workshop-pack,workshop-service,matrix-atlas,matrix-atlas-cache,shell-inspection,inspection-report}.test.js
```

产品接入前的缺口见 [CORE-04](../../../docs/engineering/backlog.md#core-04)。这里没有安装扩展、迁移用户档案或修改产品包。
