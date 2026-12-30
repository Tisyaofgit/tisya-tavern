# 重做计划　从服务盘点到第一批改造

[现状账目](rebuild-services.md) · [全库路线](architecture-roadmap.md) · [架构公约](architecture-contract.md#names) · [迁移顺序](architecture-a10.md) · [进度与待验](backlog.md#core-04)

**建议保留单个应用和 Matrix 存储。** 先把“能做什么”从“能拿到整个宿主”里分离。工坊、写卡台和叙事界面共享同一套领域查询与命令。界面资产、数据库格式、预设母版保持。本文是工程拆解，未标明落地的接口均属拟议，当前实现和合成验证另见[服务盘点](rebuild-services.md)。

## 底座最少需要什么

[重构分支首批实现](influence-projection.md)在原 RULE 与 BASE 内接入作用范围、影响合成与定义切换。沿用 Matrix 查询，默认不激活玩法。

[工作区总调度](workspace-dispatch.md)及[统一写入](workspace-settlement.md)由 BASE 装配，分别复用 STORE 并读、领域授权和事务回执。共用一次计算，按申请分别交付。工作区不增加事实库或新的维护组。

[字段自动更新](field-updates.md)由领域登记输入，LIFE 维护有效时点，RULE 与 FORM 求值。STORE 只在提交成功后通知有变化的订阅。保持现有归属与单一世界来源。

[STORE](store-workspace.md)让同一工作区的各模块共享开场版本证明。先利用面板现成的快照参数，再按冷读成本决定持久化哪些字段。提交时单独核原始版本标记。

[38 组服务清单](service-map.md)给出可直接复用的函数、隔离试验及提议。每组按调用者说明输入、输出与权限边界。[BASE 最小样本](base-contract.md)串起服务发现、人物按字段批取、窗口回收和底层读取计数。

| 责任 | 在现有代码上改 | 调用方得到什么 | 禁止带入 |
| --- | --- | --- | --- |
| BASE 装配与回收 | [入口](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L393)创建会话上下文。绑定时捕获原事件源，发放仅在本轮有效的操作入口 | 必要的查询和命令、当前性检查、取消与释放。页面离开只回收该页 | 页面取得整个宿主、自己管理全局事件池 |
| STORE 读取与提交 | [所属检查](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L876)、[当前视图](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1333)、[常规提交](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1526)、[Runtime](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/runtime.mjs)、[持久层](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/controller.mjs) | 指定时点的视图、提交修订、重放结果和后续同步状态。查询与准备分开 | 第二套数据库、页面直改表、读操作暗中建档、缓存成为正式来源 |
| COMMON 值与错误 | 复用[现有纯函数](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/common.mjs)，统一领域间传递的引用、版本、缺失状态、可报告错误 | 简单稳定的值和明确的失败类型 | 业务单例、动态执行模板、全局可写上下文 |
| TRACE 诊断 | 沿用[统一报告](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/inspection-report.js)，每步同时交付计数、失败码与回归 | 读写次数、重放、失效、拒绝、通知和释放结果 | 人名、正文、标识符、密钥、私聊与原始上下文 |

**另有两个必需的世界依据。** ID 给出在这个世界里到底是哪一个实例，HISTORY 判定哪个时点、分支和候选有效。业务不能只凭显示名、聊天号或当前页面决定身份。底座传递这些依据，领域仍负责具体操作授权，MATERIAL 负责取材时能向谁展示。换世界或撤权后，旧窗口即使持有旧对象也不能提交。

**只新增有实际使用者的接口。** 优先在现有模块内导出受限方法，拆第二个可独立测试的职责时再移动文件。保持当前英文命名公约。每个正式入口随实现声明一次版本、所属、输入输出、作用域、读写范围、权限、依赖、回执、释放和验收。服务清单从这些声明生成。当前盘点工具只读，不会注册为运行服务。

<a id="route"></a>
## 以“改一次名字”为最小闭环

1. 图鉴与人物编辑共用 `cast.person.read`。界面传人物引用、字段、用途和时点。可信入口提供上下文和观看者。CAST 与 ID 一次解析多个位置，返回授权字段、位置映射和修订。相同人担任主控与关注人物时保留两个位置，只取一次同权限档案。
2. 明确改名时发 `cast.person.rename`。同一意图复用操作号，附期望修订。CAST 决定哪些是本名、哪些是独立手填称呼。计划只列正式变更与受影响的引用。MATERIAL 或页面都没有第二份写入权。
3. STORE 在原事务内校验每步，MEM 按末态维护索引。提交失败时事实、索引和回执一起保持原状。重试命中原回执，读取最新视图。对外同步有自己的待办，不重复改名。
4. UI 收到一次有效提交的变化，按同一修订局部刷新。关窗后回调失效。书签、历史原话和已发布的卡稿不随当前名修改。
5. 新模块只需声明它使用的能力。例如手机联系人用同一人物查询加本地备注，图鉴正文用同一查询加授权用途。窗口不保存第二份本名。

**隔开语义不同的写入。** [六处宿主提交](rebuild-services.md#writes)共用修订与持久化检查。来信候选、撤销、手工编辑和已采纳正文各有独立校验。把所有写操作压成任意回调会丢掉这些规则。

<a id="groups"></a>
## 38 组的实施分工

八个阅读分区只表达职责，合计四个底座组、两个范围组、七个共用组、二十五个领域与界面组。数量按[固定基线](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/docs/module-files.md)排除 13 个生成物。每行给一个现有源码锚点，动作列给出目标。无需按分区改目录，也不代表要新增 38 个服务。部分工具目前由相邻组维护，先通过受限接口复用。

### 1　底座 · 4 组

四项公共职责，所有业务共用。装配入口看得到各模块，实现内部只拿声明过的依赖。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [BASE · 装配、作用域与释放](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/lifecycle.mjs) | 7 | 按宿主、会话、窗口、任务持有实例。切聊、换事件源、禁用和退出各有清理入口。 | 同一宿主重复就绪不重复挂载，退出后旧订阅归零。 |
| [STORE · 授权快照、事务和回执](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/runtime.mjs) | 8 | 沿用 Matrix、Runtime、修订检查和备份写入区。接收已获授权的变化，原子保存当前事实、必要索引、回执。 | 拒写原包不动，确认丢失可查，重放不再结算。 |
| [COMMON · 基础类型与纯函数](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/common.mjs) | 6 | 统一可复用的值拷贝、稳定编码和错误结构。业务字段、定时器和可变实例留在所属模块。 | 相同输入结果一致，无 DOM、宿主或存储依赖。 |
| [TRACE · 诊断与受控导出](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/inspection-report.js) | 6 | 聚合阶段、计数与固定错误码。私有上下文另开入口，关闭即失效。 | 迟到结果释放一次，普通报告不含原文和私人值。 |

### 2　世界范围 · 2 组

两项共同确定本次操作属于哪里。底座通过参数使用它们给出的依据。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [ID · 世界与对象引用](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/character-identity.mjs) | 8 | 解析世界、来源、当地实体和档案的稳定关联。角色同名或跨线仅作候选。 | 改名仍指同一人，同名异人不合并，断链不补猜。 |
| [HISTORY · 时点、分支和候选](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/message-identity.mjs) | 11 | 核对当前会话、楼层、有效候选与分支，提供查询时点和写入依据。 | 平行线回退不动源档，旧候选不能覆盖新楼层。 |

### 3　共用能力 · 7 组

七项可复用能力。只调用当前用例需要的部分，领域模块仍决定业务许可。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [FORM · 字段、单位、公式和读法](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/foundation/engine.js) | 16 | 从字段定义取类型、单位、选项和模板，按依赖计算，明确未知、清空、零与冲突。 | 同一生日按查询日期算龄，缺换算比例时保留潮年。 |
| [RULE · 条件与效果计算](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/condition-engine.mjs) | 41 | 同一语法处理筛选、匹配、解锁和召回，按同一快照合并一次行动的成本收益。 | 缺值不自动放行，同一消耗重送只扣一次。 |
| [LIFE · 世界时钟与日程](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-clock.mjs) | 9 | 按世界时间、阶段、资格安排事件。复用 RULE 的队列工具，推进前复核，页面刷新不推进时间。 | 快进和逐步推进等价，到达选择点即停。 |
| [PROOF · 证据与有效性](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/narrative-evidence.mjs) | 1 | 按历史核实来源、版本和已采纳记录。素材被选中不代表故事里已经发生。 | 重写候选不能凭旧证据领一次新奖励。 |
| [MATERIAL · 受众、选取与去重](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/materials.mjs) | 16 | 先按受众、用途、时点裁剪，合并同权限的等价读取，保留每处引用位置。 | 主控兼关注完整档一次，不因共用而暴露另一身份。 |
| [TAG · 包及贡献点](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-pack.mjs) | 6 | 登记依赖、版本、启停和约束差异。领域模块检查贡献内容，可信程序能力由宿主授权。 | 仅改必填也进入升级预览，重装不复制，停用数据仍可读。 |
| [MEDIA · 媒体与资源引用](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/media-database.mjs) | 26 | 复用资源定位、缓存和释放。世界只持有正式引用，各窗口按需要取文件。 | 关窗释放临时资源，不删除另一个页面仍使用的源文件。 |

### 4　世界与创作 · 7 组

七组拥有创作来源、世界事实与角色视角。写卡台、工坊和叙事地图使用同一组能力。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [CREATE · 创世、定稿与采用](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/creation.mjs) | 6 | 保留创作稿和定稿版本。用来源与当地绑定组织采用，交 ID 解析、CAST 计划人物变更。 | 同版再采用定位本人，明确另建才产生新实例。 |
| [WORLD · 世界配置、地点和地图](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-config.mjs) | 102 | 接管关注、互动、角色绑定与地图关系。提交前校验合并后的候选，入口迁移只换导航。 | 无效角色不能入库，旧错误可修正，工坊与地图读同一地点。 |
| [CAST · 人物档案](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/shared-character-directory.mjs) | 12 | 提供批量读取、改名、字段编辑计划。解析交 ID，故事里的绰号和历史原文独立保留。 | 改名后当前标题、图鉴与正文一致，手填称呼不变。 |
| [USER · 主控与扮演授权](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/user-identity-service.js) | 6 | 区分场外参与者、主控和互动对象。将主控与关注入口接到同一人物选择组件。 | 切换关注不改主控，半托管仍保留重大决定。 |
| [MEM · 图鉴、事件记忆与投影](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/matrix-atlas-index.mjs) | 21 | 定义索引内容，按最终存在的记录和受影响关联更新。把首次准备、纯查询、显式校正分开。 | 删后同键重建能查，改后删除无残行，普通读取零写入。 |
| [MIND · 角色知情与成长](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/character-knowledge.mjs) | 8 | 按人保留见闻、误解、关系和习惯依据，向选材和行动提供允许使用的线索。 | 同一事件可形成不同记忆，传闻不覆盖事实。 |
| [PLAN · 规划与长篇](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/arc-design.mjs) | 7 | 记录计划、愿望与未完成线索，按已确认事件调整规划。 | 计划取消不抹去经历，未来安排不提前写成正史。 |

### 5　生成与交付 · 5 组

五组从偏好到回稿。阶段各有自己的数据，提示词与协议沿用现行版本。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [PREF · 配置与偏好](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/preferences.mjs) | 16 | 分清全局默认、当前世界、会话覆盖和未确认草稿，按所属范围保存。 | 撤回草稿不改正式选择，换世界不串覆盖。 |
| [PRESET · 宏与槽位](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/config.mjs) | 14 | 将已授权的材料放入选定位置。模板和档案原话分开，按单一入口决定当前人格。 | 仅选中人格出现，宏内容不被二次展开。 |
| [PROTOCOL · 任务约定](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/config/core.js) | 29 | 复用现行格式和任务登记，约束输入、输出、错误与版本。转换另走 MIG。 | 当前主流程拒绝旧协议，显式迁移能预览。 |
| [DELIVER · 请求、取消和过期](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/config/text-transport.js) | 20 | 持有本次发送与取消依据，核对请求发生时的会话、历史和权限。 | 取消或切聊后，晚到回复不能被新聊天采用。 |
| [CHECK · 解析和采纳](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/reply.mjs) | 23 | 保留回稿解析与审核。候选变动交所属领域生成计划，每份采纳有可核对的回执。 | 未采纳不进正史，重发不重复落账。 |

### 6　互动与玩法 · 5 组

五组独立定义业务资格，复用世界里的同一份身份、资源与时间。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [JOURNEY · 旅程与任务](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/journey-status.mjs) | 24 | 核实达成、领取和撤销条件，将效果交 RULE，状态栏使用字段读法。 | 不同入口领同一任务只结一次，下一份任务独立。 |
| [MAIL · 投递与收件](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/journey-mail-store.mjs) | 10 | 分别登记投递、阅读、确认及附件领取。保留审核候选和回执。 | 重开不重投，读信不等于领附件。 |
| [PHONE · 私人通讯](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/phone-core.mjs) | 40 | 绑定当前聊天与参与者，复用人物引用。正文需要的消息按可见范围提供。 | 切聊旧消息不外流，独立预览不成为正式存档。 |
| [APPS · 生活应用与社交](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/social-core.mjs) | 5 | 应用掌握订单或社交意图，物品与余额变动交 RULE 和 STORE。 | 付款失联先查单，页面刷新不重复发货。 |
| [AUX · 论坛、弹幕、剧场](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/extension-sources.mjs) | 19 | 按来源和受众组装附加内容，分开各栏目规则与读取权限。 | 关闭一个栏目不取消其他栏目，不泄露私聊。 |

### 7　前端工作区 · 5 组

五组保留原页面与美化，共用选择、草稿、离开、状态和释放。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [SHEETS · 业务表单和编辑](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js) | 18 | 把组合服务缩到查询、预览、确认、订阅。提交结果驱动刷新，不再同时监听两路相同结果。 | 同一笔确认一次回调，重放或退订后零回调。 |
| [SETTING · 导航与未保存修改](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/settings-unsaved.js) | 13 | 将现有离开检查与草稿机制交给各工作区复用，依照窗口和历史隔离。 | 继续编辑不提交，双击只写一笔，失败能保留草稿。 |
| [CHAT · 消息与操作意图](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/message-ui.js) | 17 | 将发送、修订、跳转交专门入口，按发生变化的楼层更新。 | 重绘不触发生成或重复结算。 |
| [READ · 阅读、书签、回跳](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/reader.js) | 29 | 按有效楼层定位原文，保留版本和阅读位置，跳转时重核证据。 | 切历史后不跳到同号错段。 |
| [HOME · 外观与主题](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/appearance-settings.js) | 22 | 保留素材、主题和动效，在页内管理装载与回收。 | 切换皮肤只影响显示，不修改世界记录。 |

### 8　外部衔接 · 3 组

三组处理原生宿主、世界书与旧格式。外部失败不重做已经完成的世界动作。

| 归属与现有源码示例 | 源文件数 | 下一步维护什么 | 先验一件事 |
| --- | ---: | --- | --- |
| [NATIVE · 角色卡与原生面板](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/native-panels.js) | 11 | 接收原卡、MVU、状态栏等原生内容，按类型移交已授权用例，保持原宿主事件顺序。 | 未识别扩展保留原件，不获得写库权限。 |
| [BOOK · 世界书与同步](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/books.js) | 15 | 读取指定来源，记录需写回的范围、版本和结果，失败只补外部同步。 | 同步失败后重试不重建档案，不覆盖未选条目。 |
| [MIG · 手动格式迁移](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/form-format-migration.mjs) | 3 | 单独提供来源检查、预览、歧义清单与应用入口。复用现行校验和事务。 | 原件可恢复，重开不自动转换，歧义项不猜。 |

<a id="first"></a>
## 按可以退回的改动分批

| 批次 | 保留与改写 | 可以并行的边界 | 放行证据 |
| --- | --- | --- | --- |
| 0 · 盘点 | 固定服务面、依赖图与旧失败。沿用现有测试和插桩 | 文档和试验独立 | [复跑入口](../../tools/engineering/rebuild/README.md)在相同基线上能重现记录 |
| 1 · 图鉴一致 | 在 [host](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1610) 保留有序业务变化，另收集派生实体键。由 [索引](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/matrix-atlas-index.mjs#L6)按最终存在性更新。读、首次准备、旧档校正分开 | 先让旧错变成正向测试，再独立接入显式修复。先不做扫描优化 | [A10](architecture-a10.md)六批操作、授权、拒写与回滚通过。旧档只读预览，显式校正后重开相符 |
| 2 · 收口与释放 | 先直连原表单校验，再共用回稿外壳解析。单独收回原事件源订阅。在 [表单组合入口](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/service.js#L47)保留一个图鉴通知来源 | 依赖、生命周期、通知分开提交。保留独立提炼组件的回调 | [A03](architecture-a03.md)相同回归、换源退出零残留、单次通知、批处理与退订都可核 |
| 3 · 人物和工作区 | 先提供人物批量查询，再接主控、关注、工坊、图鉴。世界线保存验证待写状态，保护切换与离开草稿 | 先核实际写入路径，含普通配置服务以外的包和表单路径。配置校验可独立提前 | 同人多位置不重复注入，缺引用不落库，错误旧绑定能修，未保存草稿有去向 |
| 4 · 模板与行动 | 数量与单位、公用字段读法、采用映射和一笔高频消耗逐项接入 | 先测真实按钮和已授权读法。涉及请求内容的改动独立评审 | 同单位和零值，含义不明不倒推，新消费独立、同单只结一次 |
| 5 · 扩展和退役 | 验证一份现有包的安装、约束升级、禁用与恢复。将已完成的工坊能力转到地图入口 | 保留原素材、世界和存档，不给工坊复制一套数据 | 静态、动态、原生及外部调用均有去向，原件可恢复，并通过[发布前验收](architecture-a10.md) |

**第一批提交边界。** 先给 [matrix-atlas](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tests/matrix-atlas.test.js) 增加原版失败样本，再改两处生产逻辑并接统一诊断。新增维护入口单独审查。索引预览、用户确认、执行回执、恢复各有独立测试。读取不再调用初始化前，必须先给确实需要它的入口接好显式准备。原版不会在开档时自动纠正已有的错误行。

**暂不动。** 未有证据的未达文件不删除。手册里的分组不变成运行时第二份注册表。跨设备协同先保留修订、身份和权限边界。暂无需更换存储、重写所有可用服务、统一重排界面或同时迁移预设。
