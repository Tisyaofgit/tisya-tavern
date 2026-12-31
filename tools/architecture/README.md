# 缇斯亚全库架构核对

在 `refactor/tisya-assembly` 的干净检出中复跑。工具只读 Git 跟踪文件，验收用内存合成数据，不加载私人存档，也不注册到产品运行时。

[架构公约](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/architecture-contract.md) · [本轮复审、分工与下一次检查](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/foundation-review.md)

## 每轮如何查

```sh
npm ci
node tools/check-module-index.mjs
node tools/architecture/audit.mjs --check > ../architecture.json
node tools/architecture/field-check.mjs
node tools/architecture/atlas-check.mjs
node tools/architecture/watchlist-check.mjs
```

先看 JSON 的 `base` 和 `summary`。扫描前后都验证跟踪文件与 HEAD。输出放在检出目录外。普通模式即使发现依赖环也会写清单，`--check` 另在发现环或指定的基础服务失去正式入口时返回非零状态。新增入口或移动服务时同步核对脚本里的 `entries`、`services`、[职责](../../docs/modules.md) 和 [脚本归属](../../docs/module-files.md)。

| 要查的问题 | 从清单去哪里看 |
| --- | --- |
| 谁维护这个脚本 | `groups` 按维护组给出回归入口，`ownerReview` 给出入图、可达、直接引用服务和源码线索。三个生成包不重复入图。 |
| 谁直接依赖底座 | `serviceConsumers` 列出选定入口的直接导入者、归属与加载入口。经宿主注入的回调需继续看装配代码。 |
| 有没有循环 | `cycles` 是模块级强连通分量，含自引用。跨组互调只作线索。 |
| 能不能删除 | 对 `unplaced` 查 HTML、URL、工具、测试、工作线程和外部宿主。缺静态入口不足以支持删除。 |
| 哪里可能重复做事 | 用 `modules[].signals` 筛选取值、判断、事务、持久化、随机与刷新。沿 `imports` 和 `dependents` 查真实调用者，再做同一事件的计数或对照。 |

esbuild 只解析导入。独立入口可能共享文件，不能把各入口数量相加。文本命中可能来自定义、注释或界面代码，也可能漏掉动态键、别名和回调。不要把命中次数当作业务执行次数。

## 三个行为检查

- `field-check.mjs` 用两个同名人物轮换主控和旁观身份，核对按稳定引用选档、显示值与去重。
- `atlas-check.mjs` 在 Runtime 和内存模拟宿主中同批删除再重建，要求增量图鉴和全量重建一致。早期版本的 `ATLAS_INDEX_DIVERGENCE` 缺行现象在 `30e03d3a` 复跑时已经消失。
- `watchlist-check.mjs` 核对先保存和先点完成两条路径。切换互动对象本身只提交互动，未保存的勾选留在当前草稿，明确保存后两项都能读回。两个顺序各提交两次。失败时进程返回非零。

## 依赖环回归

`30e03d3a` 中，提案审核从回复模块取外壳解析，又从工坊服务取打包函数，把偏好、身份和创作带回回复。现在外壳解析归 `engine/tags.mjs`，打包函数归 `engine/tag-system.mjs`，原入口继续导出。复核时一起运行以下用例。

```sh
node --test --test-concurrency=2 tests/matrix-main-proposals.test.js tests/matrix-tags.test.js tests/tag-system.test.js tests/workshop-service.test.js
node --test --test-concurrency=2 tests/matrix-condition-service.test.js tests/media-atlas.test.js tests/tag-conditions.test.js tests/world-drawer.test.js tests/record-macro-delivery.test.js tests/inspection-report.test.js
```

工具复跑、合成浏览器、真实酒馆、外部模型和设备分别记录。
