# 服务盘点　哪些是现有代码，哪些要收窄

[重做计划和 38 组分工](rebuild-plan.md) · [A03 模块职责](architecture-a03.md) · [复现实验](../../tools/engineering/rebuild/README.md) · [进度](backlog.md#core-04)

以 [f3469974](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/docs/modules.md) 为固定输入。以下数字分层看，既有交集也有包含关系。实际活跃实例数随打开的会话、动作与窗口改变。不能把这些数字相加当服务总数。

## 1　有多少服务

| 统计对象 | 计数 | 含义 |
| --- | ---: | --- |
| 维护索引 | 38 组、664 份脚本 | 排除 13 份构建产物后，651 份源脚本逐份分析 |
| 现有依赖图 | 661 个节点、2,078 条去重边 | 审计图只去掉三个大型成品，保留另外十份生成依赖。跨维护组 1,334 条。七组入口未静态到达 28 份，仍需检查动态注册与外部载入 |
| 文件名含 service | 7 | [companion-service](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/companion-service.mjs#L28)的工厂名为 createCompanion。按文件名查会漏掉七个显式服务函数 |
| 公开名称以 Service 结尾 | 13 个，分属 11 组 | 12 个 create 开头的工厂和一个配置适配器。共 18 处相对路径具名导入后的直接调用点 |
| 主入口直接装配候选 | 68 个不同函数，分属 25 组 | [index.js](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js)直接调用的相对路径具名导入 create 大写开头函数及配置适配器，合计 70 个位置。含界面工厂、辅助对象以及上行的 11 个函数 |
| 全局对象 | 31 个顶层键 | [window.Tisya](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L2088)包括版本、函数和对象。按直接成员表达式，在 9 份源脚本看到 8 种键，不能据此判断其他键无人使用 |
| Matrix 宿主 | 90 个成员 | 88 个可调用成员和 config、controller 两个对象。组装代码直接转交整个宿主的消费者可接触更大范围 |
| 宿主内直接提交点 | 6 处 | 只数 engine/host.mjs 内的 storage.commit 调用位置。与一次用户操作的实际写入次数分开看 |

**先改谁。** 按导向其他维护组的数量看，入口 index.js 有 29 组，宿主 engine/host.mjs 有 25 组，诊断 inspection-report.js 有 17 组。装配与诊断天然接触许多模块。优先收窄能取得完整数据和写权限的地方，别按导入数量机械拆文件。

## 2　十三个显式服务逐个处理

| 定义 | 当前组 | 直接调用位置 | 重做时的职责 |
| --- | --- | --- | --- |
| [createInitializationService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/initialization-service.mjs#L24) | BASE | [index.js:837](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L837) | 编排一次开局，核角色、世界、物品与已有回执。开局奖励仍经同一事务。 |
| [createJourneyMailService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/journey-mail-store.mjs#L163) | MAIL | [index.js:393](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L393) · [index.js:498](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L498) · [journey-mail-turn.js:24](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/journey-mail-turn.js#L24) | 三处使用同一投递实现。按当前投递范围读写，保留审核和领附件两类动作。 |
| [matrixConfigurationService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/ui.mjs#L34) | SETTING | [index.js:525](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L525) · [index.js:1111](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L1111) | 配置适配器。用设置页需要的字段与动作替换整份宿主展开，核对提案审核的覆盖行为。 |
| [createWorkshopPackageService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-service.mjs#L109) | TAG | [index.js:424](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L424) | 复用包装配、依赖、版本和启停，增加约束差异预览，区分安装与世界采用。 |
| [createWorldFrameworkService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-framework.mjs#L49) | WORLD | [tables/service.js:44](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L44) | 世界记录和种子导入。读、预览和确认分开，只由世界模块定义改动。 |
| [createWorldlineConfigService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-config.mjs#L135) | WORLD | [index.js:462](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L462) | 保存待写配置前验证候选。修正旧关联，保留会话及修订检查。 |
| [createExtensionPresentationService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/extension-host.mjs#L194) | AUX | [index.js:691](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L691) | 保留附加栏目挂载和释放，只接收获准展示的材料和媒体。 |
| [createPhoneService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/phone-core.mjs#L468) | PHONE | [index.js:284](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L284) · [phone-app.mjs:124](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/phone-app.mjs#L124) | 按当前会话取实例。另一处是无宿主的独立预览，不作为嵌入时的备用数据库。 |
| [createConditionService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/condition-service.js#L10) | RULE | [index.js:461](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L461) · [tables/service.js:41](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L41) | 主入口已注入同一条件实例。表单只在缺少注入时构造，不重复建规则库。 |
| [createFoundationService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/foundation-service.js#L16) | FORM | [tables/service.js:42](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L42) | 提炼、预览、确认与分批历史。独立场景保留回调，组合场景避免双通知。 |
| [createTableService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L17) | SHEETS | [index.js:685](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L685) | 组合表单入口。逐页缩小方法集，分开图鉴准备和读取，停止转交整个宿主。 |
| [createIdentityService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/user-identity-service.js#L7) | USER | [index.js:836](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L836) | 保留原生身份切换和选择，世界内的档案读取移交人物服务。 |
| [createWorldSeedService](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/world-seed.js#L3) | WORLD | [index.js:843](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L843) | 创建或恢复空白游玩载体。与开局发放、创作稿采用分开。 |

**几处容易误判的重复。** [主入口](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L685)已注入条件服务，[表单](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L41)的备用构造不会在同一次组装中一起运行。[手机入口](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/phone-app.mjs#L124)区分宿主和独立预览。真正重复的是一次提交发两次通知，见第 5 节。

## 3　宿主可以怎样交给调用方

[createMatrixHost](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1657)目前在 [index.js](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L393) 创建。在该文件中，151 处 `matrixHost.成员` 表达式涉及 62 个不同名字，其中 123 处直接作为调用目标。包括属性读取与转交，不是运行次数。以下 13 个分区按用途手工划定，与上一节的 13 个显式服务没有一一对应关系。分区只作收窄接口的参照，**不要求造 13 个新对象**。

| 拟议用途 | 顶层成员 | 其中主入口直接提及 | 做法 |
| --- | ---: | ---: | --- |
| 宿主与会话 | 11 | 8 | 让装配入口持有 controller 对象，只交给页面访问有效性检查、订阅和释放。保留会话绑定与预设启用的差别，切聊使旧回调失效。 |
| 工作区读取 | 4 | 4 | 共用现行所属校验，按需要返回当前、预览或历史快照。需要建立绑定的调用显式走 ensureDatabase，普通查询不能顺带建档。 |
| 事务与受限写入 | 4 | 4 | 核对常规补丁、手工修改与专用桥接的提交条件。保留手工编辑的回放位置和生命周期、条件写入的限制，逐步将开放回调收窄为按用途授权的命令。 |
| 备份与显式迁移 | 6 | 2 | 分开存档书状态、核对同步、整档导入导出和编号迁移预览。读档不触发格式升级，迁移执行仍走相应的原提交入口。 |
| 投影与缓存维护 | 2 | 2 | 保持当前投影可丢弃，只让宿主拥有清理和刷写权。缓存失效和正式记录变更分别处理。 |
| 配置、目录与偏好 | 7 | 3 | config 是配置对象。按用途提供只读配置、编辑草稿、表目录和偏好提交。故事选择与全局偏好核对各自的范围、修订和回执。 |
| 世界与人物查询 | 8 | 8 | 世界概览、整合包、角色目录、媒体、旅程和手机各取所需视图。共享授权与时点相同的底层读取，分别裁剪返回字段。 |
| 行动与变量访问 | 3 | 0 | 按来源打开有期限的旅程、行动和变量访问。openActionEntries 与 openArchiveVariables 转发已有服务的 open。行动确认、变量读取与撤销分别检查权限。 |
| 请求装配与原生挂钩 | 12 | 10 | 同一次生成由一个宿主按原生顺序准备历史、预设、世界书、最终请求，结束时释放。拆分只调整调用范围，按最终载荷和事件先后验证。 |
| 消息、候选与修订 | 10 | 9 | 将消息检查点、修订和候选确认留给同一回合的拥有者。区分候选暂缓、接受与最终结算，防止重发或切聊后旧回调继续生效。 |
| 回合审核与历史 | 11 | 0 | 读候选、预览和正式确认分别授权。reviewAction 依动作拆出书签、编号迁移等受限入口，沿用现有复核和提交，保留撤销依据。 |
| 只读诊断 | 9 | 9 | 通过现有报告入口输出经筛选的计数、阶段与错误。行动、变量和上下文报告复用来源服务，禁把完整回包和私有快照并入常规诊断。 |
| 私有上下文 | 3 | 3 | 上下文检查页按授权读取预览、快照与私有回复。世界抽屉的阅读页按需取快照。切聊和关闭后停止接受旧结果，与常规诊断分离。 |

[90 个成员与分区逐项核对](../../tools/engineering/rebuild/host-groups.json)。盘点器比较源代码、模拟实例和分区三者的键，重复或遗漏即失败。包括六个直接转发的成员，原实现由行动、变量和上下文服务持有。

**优先缩小的三个出口。** [配置适配器](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/ui.mjs#L34)展开宿主再覆盖审核方法。[表单服务](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L44)把宿主原对象和读写桥一起传出。[全局对象](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L2088)直接挂载 matrix 及 tables 的读写入口。先给内部消费者限定用途，再查外部调用和包依赖。不能只看静态代码就删公开入口。

**四套登记各司其职。** [配置](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/config/core.js#L23)有 6 类，管模式、任务、资源、归档、执行器和主题。[世界工作区](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-workspace.mjs#L25)有 7 类，面板渲染器[单独装配](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L413)。[工坊包](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-pack.mjs#L9)有 10 个贡献点。[原生程序](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L404)有 6 个授权键。定义同一个来源，按实际使用处投影。注册一种内容不授予原生程序访问权。

<a id="writes"></a>
## 4　单一写入责任怎样落实

| 宿主内位置 | 当次写入的含义 | 不可丢失的校验 |
| --- | --- | --- |
| [settleLetter 内部 commit](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L787) | 保存待审核的旅程信件候选 | 绑定、候选键和当前会话，不提前领附件 |
| [mutate](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L852) | 手工修改与补丁 | 保留回放位置和授权，限制外部任意回调 |
| [saveTurnReview](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1063) | 回合确认或回退 | 原文、候选来源、修订及归档依据 |
| [reviewAction](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1095) | 审核工作区操作 | 按动作区分，避免普通书签获得整档修改能力 |
| [undoExecutionNow](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1510) | 撤销一次执行 | 末项证明、逆补丁、原单回执和凭据 |
| [commitDatabaseNow](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1637) | 普通业务变化和必要索引 | 期望修订、会话、字段和引用校验、操作号与失败回滚 |

优先复用同一个持久化边界。由所属领域确认**拟写入的结果**是否合理，在共享提交点复核当前性、原子写入和冲突。对于 JSON 内的业务引用，不能只靠通用外键校验。按目标表登记领域校验函数，让服务、包导入和直接补丁共用。受限的纯查询不接收 commit。

## 5　三件真实代码才看得出来的事

使用合成数据、生产宿主函数与模拟 IndexedDB。以下为固定基线的隔离试验，未动产品。详细脚本见[复跑说明](../../tools/engineering/rebuild/README.md)。

| 场合 | 原版观察 | 处理决定与已验边界 |
| --- | --- | --- |
| [图鉴读取](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/matrix-atlas-index.mjs#L17) | 无索引元数据时第一次读提交一次初始化，修订加一。拒绝时原包不变，成功后重开再读零提交 | 先给使用者接准备入口。纯读取缺基线时返回待准备，不在后台自行迁移旧档。此项尚未改写 |
| [确认一条档案](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L40) | 排除准备和预览后，正式写一次、事件加一，图鉴回调两次，分别来自宿主通知和本地 onCommitted | 内存对照仅去掉组合层第二路注册，变成一次。两版重放都零写零回调，退订后另一笔写一次零回调。没有证据说明原版重复扣款或必定重绘两次 |
| [世界线绑定](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-config.mjs#L140) | 保存时验证旧配置。缺失的互动对象被正式引用校验拦住，缺失的包角色藏在 JSON 内却能写入。重开投影报 WORLDLINE_ROLE_BINDING_MISSING，再改成有效人物也被旧值拦住 | 隔离改为验证拟提交的同一份内容，两种无效输入在调用宿主提交前被拒，已坏样本能改回并重开。绕过服务直接提交仍可写入错误 JSON。需补领域校验，保留 absent 角色允许无当地实体的例外 |

第三项通过服务和宿主入口构造，尚未证明界面能产生所有这类输入。提前验证会改变一处报错阶段和错误码，实施时需核对使用方。同一事务内新建并绑定的场合，最终校验必须看合并后的实体集合。
