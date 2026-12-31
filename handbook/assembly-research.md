# 让几本世界书在同一个世界里工作

[手册首页](README.md) · [工程公约](contract.md) · [服务与执行](services.md) · [概念与轨迹](design.md#从概念到一条人生轨迹) · [验证路线](blueprint.md#先让一个人走通两个入口)

2027-01-01 · 以 [d906b874](https://github.com/Tisyaofgit/tisya-tavern/commit/d906b8749978fc882d6a6197648171c450e4092d) 为调查起点。本页区分现场复现、本轮修补和后续建议。下文引用的外部项目均为设计参考，没有增加运行时依赖。

**工坊的基本交付物是一组可核验的定义和绑定。** 世界书给出定义，写卡台决定哪些对象采用它们，Matrix 保存各自的事实。工作区在自己的世界、分支和授权范围内装配。界面、公式、条件、归档和叙事取用同一来源。只需另装一份世界书就能提供的新玩法，优先走这条路。

## 先看三次换版

| 实验 | 原先发生了什么 | 当前边界 |
| --- | --- | --- |
| 灯塔的时长由另一册提供。库里是整数 4。把显示词从小时改为分钟 | 同版修改定义被拒绝。提供者升版后却能从「朝露，4小时」变成「朝露，4分钟」，库里仍为 4 | 新声明可以把单位写入数值原子的存储约束。已有表换单位、撤掉单位、给未标单位的旧表直接加单位都会被拒绝。旧书若一直只写自由文案，仍无法可靠判定文案是否改了含义 |
| 港况从开变为关，下一版删除整条状态机，再下一版加回 | 只核对新版本仍列出的机器，漏掉了消失的旧机器，重建后又变成开 | 同一版本化包升版时核对每个已保存状态。整条删除或改名会返回 `BOOK_EDITION`。保留旧机、增加新机可行。暂时不装这本书仍可保留进度 |
| 受信程序 1.0 在使用中。授权同名 1.1，新版激活失败 | 旧程序先释放服务，新程序激活失败，当前可用数变成零 | [失败替换测试](../tests/native-plugin.test.js)核对旧工具已释放、错误报告不带原文、重新指定已授权的旧程序才恢复。没有让任意脚本获得数据库回滚承诺 |

### 一个可复用的数值原子

下面是已有 `@tisya/1` 行语法内的定义片段。放进有版本的提供方即可让下游按依赖引用。「潮时」为示例世界的单位，本例不规定它等于多少分钟。

```text
@field 时长 {"key":"hours","type":"INTEGER","unit":"潮时","expression":"余下{x}{单位}"}
```

- `INTEGER` 和 `NUMBER` 可以声明 `unit`。声明后省略表达式默认使用 `{x}{单位}`。自定义简表可写 `余{x}{单位}`。当值为 4，原子、简表、数值宏分别读作「余下4潮时」「余4潮时」和数值 4。未知值不补零。
- [表定义与写入](../engine/worldbook-tables.mjs)沿用 [参数登记](../engine/parameter-registry.mjs) 的 `unit` 键。存储约束跟随原字段交给已有提交入口。展示模板通过[原有组合器](../engine/record-composition.mjs)读取单位。简单后缀冲突走 `BOOK_SCHEMA`，存档不兼容走 `BOOK_SCHEMA_CHANGE`。统一报告沿用固定代码与拒绝计数。
- 单位文字只说明这一栏的量尺。它无法自动检查任意自由句子，也没有给跨字段公式增加量纲推理。若要把「潮时」换算为另一单位，需另有该世界、历法版本及适用时段下的换算定义。在明确迁移前保留旧栏。旧名有两个可能含义时保留待核，不能把旧 ID 重新分配给其中一个。
- 对没有声明单位的旧书，先保留旧存档和原表达式。改措辞与改度量在旧资料里可能长得一样。建议下一步在升级预览里并排列出两版的字段定义、同一示例值的渲染和所影响的引用。预览尚未上线。

## 三种拼装入口分别保证什么

| 入口 | 仓库已有能力 | 仍需验证或补足 |
| --- | --- | --- |
| [世界书依赖](../engine/worldbook-registry.mjs)与[工作区挂载](../engine/worldbook-workspace.mjs) | 包身份、版本范围、显式依赖、重名和环检查。菱形依赖引用同一提供方。读写前对当前档预检 | 生成候选编译结果和成功发布所有视图是两个时点。预检失败可能清除皮肤。旧对象、输出和界面同时保持上一版尚无整体保证 |
| [工坊内容包](../engine/workshop-service.mjs) | 草稿、预检、来源复核、回执和上一版草稿恢复 | 换回旧定义不能把角色、已结算费用和故事时钟一并倒回。另选历史分支才涉及重玩 |
| [受信原生程序](../engine/native-plugin.mjs) | 源码与权限核验、服务登记、激活代次检查、资源释放 | 同一 JavaScript 环境中的授权程序仍然是受信代码。具名服务接口限制宿主提供的能力，不能充当任意脚本的安全沙箱。外部发送等不可逆操作另行确认与留痕 |

## 推荐的装配边界

下图是建议组合方式。虚线是只读的复验和比较。图中的预览、整批切换和递归推导还没有作为一项功能上线。

```mermaid
flowchart TD
  B["基础书与扩展书"] --> R["解析依赖和字段归属"]
  R --> P["候选定义与绑定"]
  S["当前存档与授权"] --> V["同版预演"]
  P --> V
  V --> D{"兼容性"}
  D -->|有歧义| Q["保留原档，列出差异"]
  D -->|需改值| M["单独预览迁移"]
  D -->|可共存| C["调度器复核后提交"]
  M -->|确认后重新核对| C
  C --> I["更新受影响的视图"]
  I --> A["图鉴、地图、手机"]
  I --> T["按视角取材与发送"]
  I -.-> F["对照同版完整重算"]
  S -.-> F
```

### 组合前要写明哪些东西

| 要确定的事 | 复用的入口 | 建议的检查 |
| --- | --- | --- |
| 谁定义，谁引用 | [包清单](../engine/workshop-pack.mjs)、[参数和工具索引](service-index.md) | 稳定 ID、来源、版本与所需服务分开。改显示名保持身份。两个提供方同名不静默覆盖。跨包使用同一键时先确定同一含义、单位、值域和维护者 |
| 怎样合并 | 原子定义、[对象装配](../engine/object-assemblies.mjs)、[模块声明](../engine/service-modules.mjs) | 纯约束取交集，空交集报冲突。集合按稳定键去重。带顺序的剧情段落保留作者排列。两次发生的事各有事件身份。相同金额没有合并事实的资格 |
| 可以走哪条边 | [服务调度](../engine/service-engine.mjs)、[访问入口](../engine/host.mjs) | 模块先声明所需输入、允许的写入、工具和输出。运行时还要检查本次身份、分支、用途和授予代次。跨模块的输出键存在并不保证量纲和含义相符 |
| 哪些环合法 | [世界书](../engine/worldbook-registry.mjs)、[状态](../engine/worldbook-state.mjs)、[证据](../engine/knowledge-evidence.mjs) | 模板展开和任务等待拒绝环。人物关系、状态转移可以有环。递归查询须能收敛，循环转述失去最后的原件时不能互相作证。否定只能使用完整且获准的范围 |
| 哪一步可见 | [候选定义](../engine/lifecycle.mjs)、[持久化](../engine/controller.mjs) | 调度器取得同版快照。预演走相同校验，在写入、抽签、发送、执行原生程序前停下。提交时重新核对来源、授权和修订号。有变化就使预演失效 |
| 怎样交给缇斯亚 | [回包核对](../engine/reply.mjs)、[对象取材](object-models.md) | 可入库的字段、来源、归属和时点做确定性核对。事实、所见和推论分开。审美留给作者。评价器不能给一次消费授权，也不能把含蓄写法判成剧情错误 |

### 升级按差异判定

| 变更 | 建议处理 |
| --- | --- |
| 纯文案、同义显示名、已有授权范围内的可选展示 | 比较对同一输入的结果，更新受影响视图。若包签名改变，仍遵守现有版本要求 |
| 新增可选字段 | 核查表中是否已有记录、旧消费者如何解释缺失。新字段缺失、明确未知、已确认零和停止上报分别保留 |
| 改名、拆并、换量尺、改公式含义 | 先出具旧值和新值示例、来源和不可逆的部分。无确定映射就保留旧栏。显式迁移独立于启动、加载、发送和重放 |
| 删除被引用定义、失去已存状态、扩大权限 | 拒绝本次不兼容候选或重新取得相应授权。撤权立即生效，不能为了留住旧版而继续泄露旧值 |
| 持久化结构升级 | 先区分 Matrix 的逻辑表和 IndexedDB 的实际存储结构。物理升级需要独占条件。单库事务只覆盖参加本次事务的写入，不包含网络、界面和任意程序副作用 |

### 什么时候值得重算

定义、事实、时点和读者变化分开登记。模板只编译一次，计算还要看输入。只有相同版本、同一授权范围和相同有效输入的纯计算可以共用结果。读数一样但依据改变时，更新反向关联。只关心数值的下游可以停止重算，展示依据或控制可见性的下游仍需刷新。

- [256 个时钟](../tests/evolution.test.js)各走 16 步。合成输入仅有 16 组，实际求值 16 次，复用 4,080 次。每个目标保有自己的游标与效果。另一组[16 层条件试验](../tests/record-trigger-templates.test.js)有 32 次判断。两个数字属于不同试验。
- [影响投影](../tests/influence-projection.test.js)已有新旧依赖查找、万项改单项、连续 180 步与全量结果比较。先沿用这套接口。多跳转交、替代依据和递归撤回才需要比较专用推导方案。
- [三节点试算](design.md#检查只传结论会丢掉什么)里，384 次编辑有 48 次只看真假会漏掉依据改变。比较值、依据、可见性时用各自的差异。规则和读权改了，即使某个对象没动，也可能需要重算。
- 模型每次看到当前场景可用的事实与必要的变化。只有双方有相同基线时才单传差异。冷启动、上下文裁剪、切档和撤权后按最新授权重新取材。曾经发出的内容不能靠一条撤回符号抹除。

## 哪些资料值得继续用

选取依据依次为能否重现现有问题、能否复用已有接口、能否在浏览器本地运行、撤回和失败能否核对。这里比较的是设计适配度。不同框架没有在同一台设备上跑过等价的负载，暂无性能排名。

### 优先采用的做法

| 对应问题 | 原始资料 | 取舍 |
| --- | --- | --- |
| 一项定义能否由小模板拼出 | [OTTR 框架论文 §3](https://drops.dagstuhl.de/entities/document/10.4230/TGDK.2.2.5) 与 [OTTR 示例](https://ottr.xyz/) | 借有类型的参数、无环展开、表格批量绑定。沿用现有 `@field`、`@table`、`each`。参数合法仍需校验引用对象和业务含义 |
| 多个包共同约束同一字段 | [CUE 的统一运算](https://cuelang.org/docs/tour/basics/unification/) 与 [SHACL 的验证结果](https://www.w3.org/TR/shacl/#results-validation-result) | 对纯定义求相容范围。冲突指向约束来源和字段路径。只在已授权编辑器展示明细，通用诊断仍限代码与计数 |
| 同名字段能否复用 | [QUDT](https://qudt.org/pages/QUDToverviewPage.html)、[Avro 规范](https://avro.apache.org/docs/1.12.0/specification/)、[Protocol Buffers 字段保留](https://protobuf.dev/best-practices/dos-donts/) | 量种、单位、数值和展示分开。比较写入方与读取方。别名需要可验证的映射，退休标识不转给新含义 |
| 多本书各自负责哪一部分 | [Server-Side Apply](https://kubernetes.io/docs/reference/using-api/server-side-apply/) 与 [Dry-run](https://kubernetes.io/docs/reference/using-api/api-concepts/#dry-run) | 借字段归属、列表合并粒度、真实授权下预演到提交前。一个持久字段仍只有一个写入归属。无需引入集群 |
| 规则或输入变了要重做多少 | [Build Systems à la Carte](https://www.microsoft.com/en-us/research/wp-content/uploads/2018/03/build-systems-a-la-carte.pdf)、[rustc 增量计算](https://rustc-dev-guide.rust-lang.org/queries/incremental-compilation-in-detail.html)、[LogicBlox 元规则](https://ora.ox.ac.uk/objects/uuid%3A7494dda3-a54c-4f28-a81c-f5509f4ade82) | 调度顺序和缓存有效性分别判定。规则定义本身也参与依赖。遇到条件短路要换掉旧依赖，避免值相等就沿用错误来源 |
| 怎样保留认知的来历 | [W3C PROV-DM](https://www.w3.org/TR/prov-dm/) 与 [Datalog 推导撤回](https://www.cs.ox.ac.uk/people/boris.motik/pubs/hmh18optimised-maintenance.pdf) | 区分原件、引用、修订、生成活动与责任主体。多条独立依据可替代，同一原件的十份复印件仍共用一份来源。是否真正独立由本地证据规则判定 |

### 在现有边界内借鉴

| 方向 | 对缇斯亚有用的部分 | 不宜假定的事 |
| --- | --- | --- |
| [ECS 原型](https://docs.unity.cn/Packages/com.unity.entities@1.0/manual/concepts-archetypes.html)、编译复用 | 用所需组件与字段集合安排批量读取。已编译程序和求值结果分别缓存 | 组件相同不能证明输入相同。编译一次也不会自动省掉重复求值。当前不迁移对象存储 |
| [WIT 接口](https://component-model.bytecodealliance.org/design/worlds.html) 与 [OSGi 声明式服务](https://docs.osgi.org/specification/osgi.cmpn/8.1.0/service.component.html) | 明确导入、导出、提供者数量、必选与可选。缺依赖的候选可以等待，不能作为已就绪版本使用 | 运行时权限要另验。当前缺依赖的世界书会在预检失败，没有新增永久等待队列 |
| [Cordis 更新设计讨论](https://github.com/cordiverse/cordis/issues/243) 与 [IndexedDB 事务](https://www.w3.org/TR/IndexedDB-3/#transaction-lifetime) | 区分装载失败、应用失败和已提交。先验候选再替换。可逆操作先完成，网络等副作用留到提交后 | Cordis 该讨论也区分应用阶段失败。事务只覆盖它管理的数据，不能自动补偿所有插件动作 |
| [会话类型](https://researcher.itu.dk/ws/files/83523575/a9_honda.pdf) 与 [能力撤回](https://papers.agoric.com/assets/pdf/papers/capability-myths-demolished.pdf) | 用协议检查「预演、提交、发布」的合法次序。可撤回服务经由宿主中介，动作前后检查访问资格 | 单一会话的进展性质不能保证多个队列无死锁。失效令牌不能取回已经交付的内容 |
| [Cedar 校验](https://docs.cedarpolicy.com/policies/validation.html) 与 [OPA 测试](https://www.openpolicyagent.org/docs/policy-testing) | 把声明校验、授权决策与反例测试分开。覆盖未知、显式拒绝、撤权、交叉依赖、删除使否定成立的情况 | 分层否定本身不能证明任意规则无矛盾。未见证据不能一律当成否定 |
| [时间概念分析](https://ceur-ws.org/Vol-42/paper7_wolff.pdf)、[序列模式](https://arxiv.org/abs/1504.02255)、[FCA 与描述逻辑](https://iccl.inf.tu-dresden.de/w/images/e/ec/BGSS-IJCAI07.pdf) | 用可见属性和观测窗口形成候选概念。用类型、关系、槽位安放资料。保留多维原始读数和来路 | 样本蕴含不直接升为世界公理。格的位置没有天然距离。向量、轨迹与可见性仍各有用处 |

### 留给有证据的瓶颈

- **增量 Datalog**。先对照[投影与替代依据](design.md#一张船票和一本名册)做只读试验。[候选库](https://github.com/halecraft/kyneta/blob/main/packages/datalog/README.md)的 `step` 处理事实差异，`changeRules` 会重新推导各层。不要把文档中单条事实的耗时拿来估算换书。需要窗口连接再看 [Temporal Vadalog](https://drops.dagstuhl.de/storage/00lipics/lipics-vol355-time2025/LIPIcs.TIME.2025.15/LIPIcs.TIME.2025.15.pdf)，需要持续维护大量查询再比较 [DBSP](https://mihaibudiu.github.io/work/budiu-vldb25.pdf)。
- **迁移工具**。可参考 [Project Cambria](https://www.inkandswitch.com/cambria/) 的可组合映射。只在显式迁移中使用，原件保持可回看。先验证多个旧版经不同映射路径能否得到同一新版，再谈通用翻译层。
- **模型与外部扩展**。[InterLat 表 8](https://borowiecki.dev/pdf/2612.07510#page=15)的酒店账单任务里，1.7B 模型换用字段抽取与工作区后，全轨迹答对从 16/48 变为 29/48。固定解析前端后，局部更新和完整重算均为 34/48。它支持分开测抽取、计算与更新耗时，不能证明创作改善。先验证缇斯亚对事实、误会和留白的区分。外部目录发现、全局插件总线、专门的概率裁判和新数据库留待出现具体需求。

## 如何复验

在仓库根目录执行。第一组检查升版、显式单位和受信程序替换。第二组检查依赖、证据与重复求值。均使用合成数据，网络发送使用测试替身。

```sh
node --max-old-space-size=3072 --test --test-concurrency=2 \
  tests/worldbook-registry.test.js tests/record-macro-delivery.test.js tests/native-plugin.test.js
node --test --test-concurrency=2 tests/influence-projection.test.js \
  tests/knowledge-evidence.test.js tests/evolution.test.js tests/service-modules.test.js
```

**下一次共同验收**　用一份可丢弃的存档。让船工携灯经过渡口。基础书定义时长，扩展书引用同一原子。先换纯措辞，再换单位、撤去名册读权、令另一处编辑在预演后提交，最后切到平行分支。每一步都比较图鉴、工作区、发送内容、时钟、证据和回执。失败不改变业务事实，成功只提交一次。真实酒馆、模型试读、移动设备与旧档迁移另行记录。
