# 框架结构

[手册首页](README.md) · [架构公约](contract.md) · [设计取舍](design.md) · [重构蓝图](blueprint.md)

**一只手铃从青铜改成黄铜，该改哪里？** 如果改的是本档这只手铃，写物品记录。如果想把所有物品的“材质为黄铜”改成“黄铜制”，改简表的表达式。如果下一次发送仍提到青铜，沿本页的工作区和发送路径查旧值从哪里进来。

## 定义、实例与视图

| 要回答的问题 | 维护位置 | 手铃的例子 |
| --- | --- | --- |
| 当初设计了什么 | [分类型母版](../masters/README.md)与[只读核对工具](../tools/architecture/README.md) | 从 `库.T_STATIC_ITEMS_SKILLS.material` 查原键、模板和产品证据。母版登记本身不开放读写 |
| 这一局装入了哪些能力 | [世界书登记](../engine/worldbook-registry.mjs)与[内置基础书](../engine/worldbook-foundation.mjs) | `tisya.workshop` 依赖 `tisya.assets`。后者的“物品技能外观”简表选择原表的 `material` 栏，声明 `材质为{x}` |
| 这一局里发生了什么 | [身份](../engine/identity.mjs)、[历史](../docs/module-files.md#history)与 [Matrix 存储](../docs/module-files.md#store) | 在选定世界、分支和时点，用表号和记录标识找到这只手铃。名称可改，同名物品可以并存 |
| 怎样把多种对象装配成可调用的宏 | [对象模板](object-models.md)与[世界书装配](../engine/worldbook-models.mjs) | 手铃和灯台都能发声。手铃只需绑定名称、声响等已有部件 |
| 从一个标签找设定、动作、审美线索与相近记忆 | [标签释义](../engine/tag-space.mjs)、[比较与检索](../engine/dimensions.mjs)、[条目关联](../engine/worldbook-runtime.mjs)和[流程样例](tag-directions.md) |
| 此处能看见什么 | [玩法表单](../engine/worldbook-tables.mjs)、[图鉴](../engine/world-atlas-data.mjs)与[资料读取](../engine/record-source.mjs) | 简表、图鉴和发给模型的材料各按用途取值。读者失去材质读取权后，按材质搜索也不能泄露这条记录 |

同一份玩法书装进另一个故事，带过去的是定义。本档手铃仍留在本档。停用书会撤掉相应的查询、编辑与呈现入口，原记录保留。[档案导出与人物载入](../engine/atlas-transfer.mjs)另有独立的范围和采用流程。

## 三个入口怎样共用世界

- **写卡台**　[创世表单](../engine/genesis-forms.mjs)负责把原表和装入的玩法字段交给手稿。[玩法书编辑器](../engine/atelier/genesis-books.js)通过[创作服务](../engine/creation-book.mjs)编写、预览和导出定义。写稿、装书、采用记录是三次不同的操作。只改手稿，既有实例保持原样。
- **工坊**　当前从[世界面板](../engine/world-navigation.mjs)进入[工坊](../engine/world-workshop.mjs)，按需打开地图、人物初始化、经营和世界规则等工具。编辑器可持有未提交草稿。正式值交给对应业务入口保存。
- **叙事**　[图鉴](../engine/world-atlas.mjs)、正文材料和地图按当前身份及历史取用世界。**重构目标**是让成熟的工坊功能进入“叙事 → 世界地图”，换入口仍使用原对象标识。当前导航及各工具的接入进度以[模块一览](../docs/modules.md)为准。

新增玩法先查[条目语法](../engine/worldbook-program.mjs)。原表已有字段，优先引用已开放的基础书简表。玩法自有数据可用 `@field` 和 `@table` 声明 `DLC_` 扩展表。由[装配与触发](../engine/worldbook-runtime.mjs)核对依赖、版本及本档结构，再按条件选择内容。引用某个字段不会自动安装另一包，也不会授予宏、模型或界面写权。[书内配色](../engine/worldbook-skin.mjs)只能选登记过的主题色项。

## 一次访问中的总调度

[扩展入口](../index.js)接宿主事件，[Matrix 宿主](../engine/host.mjs)连接各领域服务。[总调度器](../engine/lifecycle.mjs)的 `createWorkspaceDispatcher` 负责本次访问的任务、队列与刷新。业务模块判断操作是否成立，存储层决定哪个版本提交成功。

1. **打开**　[控制器](../engine/controller.mjs)核实聊天、消息和元数据归属。已就绪且未绑定的新空档可以建表、建分支。已绑定却找不到正式存档时，报 `ENGINE_STATE_MISSING`，禁止空档覆盖。并发打开共享已登记的恢复任务，失败可重试。[本地短快照](../engine/final-projection-cache.mjs)失效后从正式资料重建。
2. **读与计算**　宿主的 `openFields`、`openQueries` 分别承接字段订阅和[定向查询](../engine/workspace-queries.mjs)。同一微任务的受信选择器可借用一次核验后的只读视图，各自返回获准的结果。`registerServices` 建立可共用的定义目录。`openServices` 按[模块清单](services.md)展开批量任务和演化规则，与 `openWork`、`openDurations` 复用[调度程序](../engine/service-engine.mjs)。批间读回暂存结果，宿主最后统一提交。
3. **写与提交**　以“图鉴 → 玩法表单”为例，[前端](../engine/book-tables-ui.mjs)调用 [`bookTables.open/read/commit`](../engine/worldbook-workspace.mjs)。提交带上 `contextKey`、`stamp`、`expectedRevision`、`operationId` 和 `changes`。写前重读选书，复核表、行和列，释放读视图后排队。宿主通过 `commitDatabaseNow` 交给 [Runtime](../engine/runtime.mjs) 与存储核对修订，同笔更新原档和相关索引。重送同一操作可复用回执，冲突须重新读取。
4. **刷新**　提交后按受影响字段通知订阅方。同一帧同一区域合并变更，绘制期间再变化只补画一次。切档后旧绘制失效，已开始的写入仍受归属与版本保护。
5. **发送与回包**　宿主的 `before`、`entriesLoaded`、`payloadReady` 串起准备、世界书与[请求装配](../engine/request-layers.mjs)。等待在途的偏好和存档写入，复核预装配版本。正式回合若有自动宏结算，按回执重取材料。预览不消耗随机机会，已发送内容以传输层为准。回复与人工审核按各自的操作身份合并在途通知，获准变更再进写队列。

“一次”有不同范围。一次打开可含多次读取，一次发送可含多笔独立判定。后续取消网络请求不会撤销已经提交的判定。

如果预览和发送不一致，先核对[用户默认](../engine/global-preferences.mjs)与[故事偏好](../engine/preference-editor.mjs)的适用范围，再查[身份槽位](../engine/identity.mjs)、[当前预设编译](../engine/native-preset-layers.mjs)、[原生资料落点](../engine/native-source-layers.mjs)和[传输层](../docs/module-files.md#deliver)。检查时使用同一次生成的证据。

## 复查一条改动

在仓库根目录按[核对工具说明](../tools/architecture/README.md)准备母版来源，再运行以下命令。

```sh
node tools/architecture/master-forms.mjs --key '库.T_STATIC_ITEMS_SKILLS.material'
node tools/architecture/table-map.mjs --table T_STATIC_ITEMS_SKILLS
node --test --test-name-pattern='workshop foundations' tests/record-macro-delivery.test.js
```

前两项分别核对母版键和冷启动原表。第三项用[《铸铃街》合成回归](../tests/record-macro-delivery.test.js)检验越权混写整笔拒绝、重复提交、铜材变更、撤权、卸载重装与跨档隔离。它比较的是模拟传输收到的消息与上下文预览，真实宿主和模型效果需另验。

查其他业务时，从[按文件反查](../docs/module-files.md)定位维护组和最近的回归。改源模块后按[构建脚本](../package.json)重建扩展，生成的 `runtime.js` 和 `workspace-worker.js` 仅用于发布与核对。
