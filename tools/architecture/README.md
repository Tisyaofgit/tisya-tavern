# 缇斯亚全库架构核对

这组工具属于 `refactor/tisya-assembly` 的只读盘点。产品基线为先行版 `6d0441b4436088c481f2cecabc0a562a69d163dd`。只读检出和合成内存数据，工具没有注册到运行时。现有需求归属见[工程待办](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/backlog.md)的 CORE-01 至 CORE-03、PERF-03 和 SOURCE-06。

## 设计入口

[架构公约评审稿](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/architecture-contract.md)是本分支的设计依据。按同一事实的维护方和有效范围复核人物采用、资源消耗和跨入口回执。工作项归工程手册 CORE-04。

当前为设计阶段。基线三份相邻回归共 82 项通过。下一步先核定稿选取、当地人物绑定和重试，保持正式运行时、素材、样式与存档不变。

## 复核

在干净检出中用仓库锁定的依赖运行。完整基线统计可在该提交上用这套工具复测。新增工具本身会增加 Git 文件总数，不计入应用脚本。

```sh
npm ci
node tools/check-module-index.mjs
node tools/architecture/audit.mjs > ../architecture.json
node tools/architecture/field-check.mjs
node tools/architecture/atlas-check.mjs
node tools/architecture/watchlist-check.mjs
```

- `audit.mjs` 复用 [模块归属](../../docs/module-files.md)，逐项核对已跟踪文件。esbuild 只解析依赖，不执行应用脚本。每对导入模块只记一次。主线程、工作线程和工坊构建产物不重扫。世界书、角色组的拼接脚本与两个状态页动态入口分别计入。入口可达集有交集。未匹配的动态路径、宿主事件、数据注册和反射调用需人工查证。signals 是排除已知生成物后的文本线索，不证明读写发生。对照时看基线 SHA、模块增删、反向依赖、跨组边和强连通分量。
- `field-check.mjs` 使用真实目录、可见性投影和最终档案合并。两个同名人物加重复关注，轮流担任主控或旁观。核对引用已转为显示值，完整档案按身份各留一份。三个组合通过。未向宿主或模型发请求。
- `atlas-check.mjs` 在 Runtime 和内存版宿主存储各做一次同批删除再重建。两次均提交成功，主表读回新值。增量图鉴缺行，全量重建有行。基线返回 `ATLAS_INDEX_DIVERGENCE`，退出 1。后续按表和编号汇总受影响的键，事务末态决定投影。验收时还应覆盖最终删除、回滚、重放与冷重开。
- `watchlist-check.mjs` 用 happy-dom 挂载世界总览，对照「完成」和「保存关注角色」后切换互动对象。前者在重绘时丢失未存勾选，返回 `WATCHLIST_DRAFT_DROPPED`，退出 1。后者已保存的关注仍在。修订时核对明确保存、放弃和留在原页，换聊时不能把上一份草稿写进新档。

两个复现脚本特意独立于常规测试命令，退出 1 表示不变量未满足。不能把复现成功算作回归通过。输出仅用合成样例。浏览器原生流程、外部模型与真机另验。

## 第一处可拆的边界

现有 [人物名单](../../engine/narrative-material.mjs) 已分开主控、关注和互动，[深度路由](../../engine/dossier-routing.mjs) 已能按档案查重。保留两者，复用 [读取投影](../../engine/material-render.mjs) 的权限、引用与量纲判断。

1. 读取层把本轮世界、分支、受众、角色和版本解析为稳定引用。名字不能作主键。关注名单保留主控，送档时只补缺的记录。互动对象不自动变成关注人物。
2. 模板只收到用途允许的字段。名字取可见的显示名称，年龄取数量显示值，种族用已核对的类别名。区分未知、明确无、已清空、不适用和数值零。记录里的花括号不触发第二轮宏。未经许可的字段不暴露原值、标识或错误细节。
3. 先从 [对象试排](../../engine/reading-book.mjs) 核对同一人物的抬头与摘要。只取模板点名的值，不能把未选字段作为剩余内容补回。主请求接入前另行核对实际旧文与候选完整消息。
4. 写入保留现有事务、修订比较、回执、分叉和回滚。工坊贡献声明与参数，工作区处理选择、草稿、预览和返回。每个功能分别持有自己的授权与业务校验。

## 待验证的降耦切口

唯一非平凡文件依赖环涉及十个模块。`reply.mjs` 的提案处理依赖 `main-proposals.mjs`，后者为重绘反向导入 `envelope`，又通过 `legacyTagPack` 带入工坊服务、偏好和身份。先让解析器与纯转换函数不依赖服务，再复核提案回执及权限。用新的图验证是否拆环，不为减少导入数量而搬动重导出。
