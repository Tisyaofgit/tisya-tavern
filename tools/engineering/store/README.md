# 复跑 STORE 工作区试验

[结论与边界](../../../docs/engineering/store-workspace.md) · [BASE](../base/README.md) · [产品基线](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/AGENTS.md)

使用干净产品检出、Node 24.24.0 与产品锁定依赖。手册从已获取的远端分支取出。已有依赖时跳过安装。浏览器探针使用 Python Playwright 和已有 Chromium。命令在产品根目录执行。

```bash
set -eu
test "$(git rev-parse HEAD)" = "f3469974a8bad4752d06ae69730092b85ed3e702"
test -z "$(git status --porcelain -uno)"
npm ci --ignore-scripts --no-audit --no-fund
tmp=$(mktemp -d)
git archive origin/docs/tisya-engineering-handbook tools/engineering/{base,store} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test "$t"/{base/base,store/workspace}.test.mjs
for probe in base/cells base/demo store/read store/write store/panels
do
  node "$t/$probe.mjs" "$PWD"
done
python3 "$t/store/browser.py" "$PWD"
```

如果浏览器由系统另行提供，给最后一条命令设置 `CHROMIUM` 为该可执行文件绝对路径。探针拦截同源测试页面的全部请求，不需要连接真实网站。运行结束关闭独立上下文。

| 试验 | 主要断言 |
| --- | --- |
| [workspace.mjs](workspace.mjs) · [workspace.test.mjs](workspace.test.mjs) | 13 项含 64 个同批调用、在途复用、晚到字段、版本不一致、值副本、拒权、通知与释放。连同 BASE 16 项共 29 项通过 |
| [read.mjs](read.mjs) · [字段夹具](../base/cells.mjs) | 表单编译生成一个作者可见人物，三个调用者经 BASE → CAST → STORE 分别取 1、2、1 个字段。独立 10 次请求，合并 4 次，纯重绘 0 次。缺年龄时姓名可用，缺主包时整轮不可用。假库中的旧端替换、修复及删除均隔离 |
| [panels.mjs](panels.mjs) | 新建真实 Matrix 宿主对象，空消息、非省内存模式、两个合成人物和三个目标。原面板读法对比传入同轮私有快照。冷读 10 → 6，命中恢复投影 7 → 3，结果一致。另计后台派生写请求。无真实插件窗口 |
| [write.mjs](write.mjs) | 独立防旧写原型。原版同修订替换后接受下一修订的旧值。候选拒绝且不写，两个并发写者只有一个成功，缺主包和失效头不会误建。仅验证存储事务，尚未与读试验或业务回执接为同一条路径 |
| [browser.py](browser.py) | Chromium 158.0.8127.0，同源两个页面和真实 IndexedDB。合成保存后用 BroadcastChannel 通知，漏消息时旧值可见，合成恢复事件触发重读。缺格、删主包、关闭后异步返回和退订均有断言 |

**数据范围。** Node 存储试验使用独立 fake-indexeddb。字段与普通写入分别通过 Node 加载钩子给指定 URL 的控制器副本加验证，禁止改动产品源文件。面板试验直接用原控制器。测试结果只用于对照，不作为设备性能承诺。

**诊断。** `report()` 只输出请求、加载、去重、失效、拒绝、释放异常、在途和留存计数及关闭状态。`STORE_STALE` 表示本轮已失效，`STORE_UNAVAILABLE` 表示无法提供所需数据。底层证明失败令当前轮失效，已绑定的 BASE 操作会收到 `BASE_STALE`。缺单格时 CAST 不交付残缺记录，对外返回 `FIELD_UNAVAILABLE`。生产接入时按统一报告要求完成隐私、终态和回收检查。

### 相邻产品回归

```bash
node tools/check-module-index.mjs
npm run test:build
node --test --test-concurrency=2 tests/{reply-workspace-reuse,database-snapshot,projection-cache,final-projection-cache,worldline-package-workspace,worldline-panel-runtime,worldline-renderers-binding,matrix-message-identity-race,matrix-atlas-cache,shell-inspection,inspection-report}.test.js
node --test tests/matrix-lifecycle.test.js
```

同一基线，38 组 664 个脚本归属校验与构建通过。上述两次产品测试分别为 125 项和 20 项，零失败、零跳过。没有运行全库发布门禁，未接真实酒馆、模型、私人档案或手机。后续见 [CORE-04](../../../docs/engineering/backlog.md#core-04)。
