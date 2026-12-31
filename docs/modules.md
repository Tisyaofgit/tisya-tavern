# 缇斯亚模块一览

按职责追到设计取舍、当前行为、源码和回归入口。运行时统一从 [index.js](../index.js) 装载。修改源模块后重建 [runtime.js](../runtime.js) 和 [workspace-worker.js](../workspace-worker.js)。生成物只作发布核验。

共 38 组，覆盖 708 个应用脚本。每个脚本只列一个维护归属。排除第三方、试验页、取证、工具和测试目录。脚本归属不表示该脚本在每次请求中都会加载，也不作为设备或模型验收结论。

[按文件反查](module-files.md) · [工程入口](engineering/README.md) · [运行入口](../manifest.json) · [构建与测试命令](../package.json)

| 模块 | 设计原则 | 已有行为及限制 | 入口 |
| --- | --- | --- | --- |
| [BASE · 宿主与生命周期](module-files.md#base) | 宿主保有原生聊天，插件只接管已登记的任务 | 扩展入口组织激活、切档、生成和释放。运行包由源模块构建 | [index.js](../index.js) |
| [STORE · 工作区与事务](module-files.md#store) | 每份业务事实只有一个写入者，失败时旧版本仍可读 | Runtime、工作区分区、快照与日志协作。手工编辑先按原长度回放，再扩展可选字段 | [engine/runtime.mjs](../engine/runtime.mjs) |
| [ID · 世界、原点与稳定身份](module-files.md#id) | 可共享底稿，人物在不同故事里的成长彼此独立 | 基点资料、开局、世界分支和角色在场通过稳定身份衔接 | [engine/identity.mjs](../engine/identity.mjs) |
| [USER · 主控与原生身份](module-files.md#user) | 当前选择、原生身份和归档来源分别核实 | 编辑和保存身份、选择应用范围，按聊天恢复。主控成长界面另列待办 | [user-identity-service.js](../user-identity-service.js) |
| [CAST · 人物目录与角色卡](module-files.md#cast) | 人物展示名不作唯一主键 | 共享目录、角色卡、分组与新开聊天保留各自绑定，删除时区分聊天和卡 | [engine/shared-character-directory.mjs](../engine/shared-character-directory.mjs) |
| [WORLD · 世界面板与整合包](module-files.md#world) | 来源和版本先固定，缺资源不能猜测补全。同一画室支持角色分层换装、建筑、物件、地块和随身图标 | [对象导出与跨世界载入](../engine/atlas-transfer.mjs)支持图鉴 YAML、Markdown 和选栏适配，使用读者可见资料。[七栏导航](../engine/world-navigation.mjs)分为总览、图鉴、章节、扩展、状态栏、工坊和管理，[总览](../engine/world-overview.mjs)显示最新章与本档状态，[图鉴](../engine/world-atlas.mjs)按[读者可见档案](../engine/world-atlas-data.mjs)分八类，媒体只负责配图。[工坊](../engine/world-workshop.mjs)按需打开像素地图、人物初始化、旅人手札、经营和世界规则。[行动账本](../engine/world-mechanics.mjs)按本局规则消耗资源、抽取结果、开放后续，资料预览只读已结算内容。声画只保留说明。管理页按故事与身份、素材与绑定、声音与演出分组。身份页折叠心愿，资源库可按类型和范围筛选，扩展一次挂载一个编辑器。[面板位置](../engine/world-drawer.mjs)按内置种类、注册面板和正文扩展去重，保留已选位置。整合包仍校验清单、Git 来源、注册表与世界书映射 | [engine/worldline-package.mjs](../engine/worldline-package.mjs) |
| [BOOK · 世界书管理](module-files.md#book) | 装配内置原表、扩展表与原子字段、配色、依赖与回合进度，按书隔离触发与抽取 | 原生管理、条件、排序与批量删除共用保存边界。宿主仍可能要求整书写入 | [worldbook-store.js](../worldbook-store.js) |
| [CREATE · 创世与来源采用](module-files.md#create) | 草稿经核对才成为世界或人物资料 | 创世工作台、模板填表、来源与初始化按旧档和新开局分流 | [engine/creation-task.mjs](../engine/creation-task.mjs) |
| [FORM · 统一表单与量纲](module-files.md#form) | 共用表定义、词表和单位，保留零、未知、清空的差别 | 同一编译、接收与应用链负责新增和修订。可追溯到栏号、对象和段号 | [tables/foundation/engine.js](../tables/foundation/engine.js) |
| [MIG · 格式转换与迁移](module-files.md#mig) | 旧格式转换由用户主动执行，保留原件 | 按格式预览变化和歧义，共用当前校验器。常规读取路径的残留探测需持续检查 | [engine/form-format-migration.mjs](../engine/form-format-migration.mjs) |
| [RULE · 条件与计量](module-files.md#rule) | 事件、标签和世界书应共用一套真假与未知判断 | 世界时间、工坊工单、回合先手共用时序服务。数值账本与资料槽共用条件和优先度。装备由角色库存统一结算，穿戴、每日次数、战斗和像素外观共用一份记录。世界注册角色技能、状态、属性和资源，按个人记录读取有效值。条件引擎及编辑器、状态公式和规则注册已分层，跨入口一致性仍有待办 | [tables/condition-service.js](../tables/condition-service.js) |
| [TAG · 标签与工坊](module-files.md#tag) | 贡献以声明、依赖和授权接入 | 标签表、规则、贡献包与主题已有登记服务。任意新表单控件的扩展能力仍待补齐 | [engine/workshop-pack.mjs](../engine/workshop-pack.mjs) |
| [PREF · 偏好、提案与审阅](module-files.md#pref) | 用户反馈与模型推测分开，候选未经采纳不改正式数据 | 核验默认进总览。归档单独确认，偏好页审查提案和候选、查看来源、试算四极召回。全局采用与禁词闭环待核 | [engine/main-proposals.mjs](../engine/main-proposals.mjs) |
| [PRESET · 预设与身份槽](module-files.md#preset) | 动态装配需要能追到源槽位和最终落点 | 预设编译、原生层、内置预设安装与用户设置由各自入口管理 | [engine/config.mjs](../engine/config.mjs) |
| [MATERIAL · 资料权限与提示词](module-files.md#material) | 模型可读资料、可写表单与角色知情各有边界 | 按受众和来源选择材料，编译模板、请求层与叙事资料。计划底稿不直接交给角色 | [engine/materials.mjs](../engine/materials.mjs) |
| [DELIVER · 生成、传输与分区](module-files.md#deliver) | 一份请求只认当前会话和一次交付 | 生成操作、预览和正式回合隔离。分区模式与传输异常分开记录 | [engine/generation.mjs](../engine/generation.mjs) |
| [CHECK · 回稿、核对与恢复](module-files.md#check) | 先保留原稿，业务写入按块核实 | 回稿边界、字段归属、段号校验、草稿修改、确认与失败恢复共用一份选中来源 | [engine/reply.mjs](../engine/reply.mjs) |
| [PROOF · 叙事来源核验](module-files.md#proof) | 结算、正文内容完整、正式归档是三种不同证据 | 普通场外规划、设计、伏笔池及扩展复用来源校验。规划摘录与全池共读一遍正式回执。受众授权保留在各自消费者 | [engine/narrative-evidence.mjs](../engine/narrative-evidence.mjs) |
| [MEM · 记忆、档案书与图鉴](module-files.md#mem) | 保存原文出处，按字段追溯版本 | 存档库按契约者查找本地故事，分栏查看对象、表单和历史。人物通过图鉴预览载入，显式存档核最新版本 | [engine/archive-lifecycle.mjs](../engine/archive-lifecycle.mjs) |
| [HISTORY · 历史与正文接续](module-files.md#history) | 原文、候选版本和已确认事实可分别验证 | 先查分支、可见性和正式回执。以本地词组向量、已知坐标和已确认标签偏好排列旧段落，最多引三段原文。紧相邻轮次的线索编号有可见性缺口 | [engine/history-backfill.mjs](../engine/history-backfill.mjs) |
| [MIND · 角色知情与关系](module-files.md#mind) | 同一事实允许不同人物保持不同认知 | 在场、传闻、误信、人物态度和年龄等按角色投影 | [engine/character-knowledge.mjs](../engine/character-knowledge.mjs) |
| [LIFE · 场外推进与时间](module-files.md#life) | 只依据故事时间推进，阈值变化不替玩家行动 | 角色待办、命途效果、可选生理时钟与状态增量已有接口，完整数值联动待定 | [engine/offstage-life.mjs](../engine/offstage-life.mjs) |
| [PLAN · 设计规划与长篇](module-files.md#plan) | 大纲控制未来，采纳的正文与事件决定实绩 | 时间锚、整卷、短纲、实施与反馈共同复盘。主支线共享事件，伏笔、意象和梗分别核销 | [engine/arc-design.mjs](../engine/arc-design.mjs) |
| [AUX · 论坛、弹幕和小剧场](module-files.md#aux) | 每组独立选择来源、题材、口味与许可 | [世界归属](../engine/extension-world.mjs)优先复用当前世界，空档可用角色书里的唯一世界或本档身份。来源可先保存，合批仍需获准材料。[回看](../extension-host.mjs)按采纳楼层核对来源和当前权限，[阅读入口](../floor-extensions.js)默认收入旅程，可改放在收篇心声下方 | [engine/extension-generation.mjs](../engine/extension-generation.mjs) |
| [MAIL · 旅途通讯](module-files.md#mail) | 信件投递、查看与领取分开 | [信箱开关](../engine/journey-mail-store.mjs)暂停新信、寄信和自动投递，仍可回看旧信。收件人、原楼版本和包裹领取独立核对 | [engine/journey-mail-receipt.mjs](../engine/journey-mail-receipt.mjs) |
| [PHONE · 手机工作区与联络](module-files.md#phone) | 手机沿用当前故事与角色，原生生活资料有独立显示边界 | 扩展设备侧放，会话屏内收发。归档页按身份读私信，纪要随正式归档生效。未读、换装和表情授权随工作区保存，原图留在本机。跨聊天返回要核来源 | [engine/phone-bootstrap.mjs](../engine/phone-bootstrap.mjs) |
| [APPS · 生活应用与社交](module-files.md#apps) | 同一操作只结算一次，旧页面不得覆盖新档 | 手机生活、媒体、社交与时间视图连接统一数据库和事务 | [social-communication.mjs](../social-communication.mjs) |
| [JOURNEY · 旅程与命途](module-files.md#journey) | 游玩页展示当前信息，设置入口承接配置 | [旅程挂坠](../message-ui.js)展开后用两排星坠切页，第一排固定此刻、主控、命途、关系和扩展。标题取本层公开世界和地点，缺世界时只读当前可见绑定。章节目录归入世界面板。[人物状态栏](../status/view.js)可设各怀心事和两卷八篇。「放学以后」选用现有恋爱字段。私密页的悄悄话只记在本世界，成人字段另开，未填年龄时可逐人确认成年。通用只带空表，设定、角色、知情及授权随世界保存。旅程命途保留档案与一篇一页。单篇拟稿单独预览，正文只取核准内容，章节随同轮表单按段写回。[心事与章况](../status/fate-guide.js)按本人的选择续记读数。每条当章线索只随所属组号给一次，结章须有结果。按需检查只显示组数、数值格数和线索归组等计数 | [engine/journey-orbs.mjs](../engine/journey-orbs.mjs) |
| [MEDIA · 素材、媒体与音频](module-files.md#media) | 稳定引用与文件字节分开，释放时不误删本地原件 | 媒体登记、缓存、表单条件和图鉴共用资源记录。[世界歌单](../engine/world-sound.mjs)按当前存档汇总曲目，字段、对象和地点共同选择配乐，手动点歌优先。[聊天顶部与音乐页](../engine/music-player.mjs)共用[播放控制器](../engine/audio-controller.mjs)和歌单，沿用界面设置持久化。[音源与歌词](../engine/music-sources.mjs)按操作查询，平台不提供公开音源时保留当前播放 | [engine/media-cache.mjs](../engine/media-cache.mjs) |
| [READ · 阅读、书签与区块](module-files.md#read) | 原稿与渲染结果分离，回跳需要精确来源 | [章节服务](../chapter-library.js)按已选回复编目，[章节架](../chapter-gallery.js)提供连读、逐帖互动、每层直播回放、剧目与信件分件阅读。新公开字段跟随类型筛选，行动只留在聊天。普通方头括号标题保留原字样，混排时逐段应用样式。复制正文保留列表内序号 | [reader-library.js](../reader-library.js) · [reader.js](../reader.js) · [书签](../engine/reading-bookmarks.mjs) |
| [NATIVE · 原生卡和侧栏](module-files.md#native) | 保持宿主原有格式及交互边界 | 原生区块解析、渲染、脚本与诊断独立，外部卡仍需原宿主复验 | [native-beauty.js](../native-beauty.js) |
| [HOME · 主页、主题与动效](module-files.md#home) | 视觉效果生命周期与业务状态分开 | 首页目录、水面、动效、外观、字体与触摸反馈按需挂载和释放 | [home-art.js](../home-art.js) |
| [SETTING · 导航与设置](module-files.md#setting) | 一个能力有一个配置归属，路由切换保留草稿 | 设置中心、导航、操作状态和通用面板提供入口，后续收敛重复页面壳 | [settings-app.js](../settings-app.js) |
| [CHAT · 消息、输入与行动](module-files.md#chat) | 消息绑定稳定楼层，编辑和重投需重核 | 列表、缓存、滚动、动作和交互事件按会话调度 | [engine/actions.mjs](../engine/actions.mjs) |
| [TRACE · 诊断与导出](module-files.md#trace) | 安全报告默认只含计数、状态和固定码 | 数据、显示与运行时检查分开，完整请求和私有错误另行导出 | [inspection-report.js](../inspection-report.js) |
| [SHEETS · 业务任务与表单面板](module-files.md#sheets) | 表单入口沿现行任务策略和统一写入 | 表单工作台、任务配置和运行视图连接底层服务 | [tables/app.js](../tables/app.js) |
| [PROTOCOL · 写作配置与历史协议边界](module-files.md#protocol) | 配置归当前任务，历史样本不能自动替代现行回复 | 写作风格、协议与格式辅助在适用入口编译。历史模块保留原用途，运行路径以实际依赖为准 | [config/authoring-mode.js](../config/authoring-mode.js) |
| [COMMON · 共用工具与构建](module-files.md#common) | 生成文件由属主维护，公共函数不另存状态 | 通用工具、样式挂载及宿主辅助被多个入口引用 | [engine/common.mjs](../engine/common.mjs) |

## 共同约束

- 存储变更沿 Matrix 事务、归档与回滚。派生视图可以重建，不另设业务数据库。
- 角色可见、作者可读、模型可写和玩家已采用分别检查。临时显示、来源去重和持久记忆分别核验。
- 主题、资源和世界包保留稳定 ID 与许可。生产加载使用安装包内的相对路径，素材归档以资源分支为准。
- 迁移入口由用户主动打开。原件保留，歧义交还用户，自动生成链只消费当前契约。

## 辅助入口

| 领域 | 可维护的源 |
| --- | --- |
| 预设与模板 | [主预设源](../presets/Tisya-Matrix.json) · [模板与世界书](../templates/) · [任务表单](../tables/form-task-wording.json) |
| 规则和世界 | [表定义](../engine/catalog.json) · [内置标签](../data/tag-system/builtin.json) · [世界包协议](../schemas/worldline-pack.schema.json) · [示例](../examples/) |
| 样式、工具与试验 | [宿主样式](../shell.css) · [工具目录](../tools/) · [回归](../tests/) · [独立样稿](../preview/) |
| 素材 | [素材分支](https://github.com/Tisyaofgit/tisya-tavern/tree/resources) · [随包资源](../assets/) · [字体许可](../font/FONT-LICENSE.txt) |
