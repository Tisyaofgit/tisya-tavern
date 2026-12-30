# 服务复用清单　38 个维护组

[当前工作区接口](workspace-operations.md)　BASE 在 `engine/host.mjs` 提供 `openQueries`、`openFields`、`openWork` 和 `openDurations`，查询与结算实现分别归 `engine/workspace-queries.mjs` 和 `engine/workspace-program.mjs`。STORE 沿用 Matrix 与原历史。当前 38 个维护组，667 个脚本。下表保留初盘时的版本边界。

[重构分支接入记录](workspace-restore.md)　BASE 管理打开、只读请求与绘制任务。STORE 保管事实和事务凭据。原装配器校验规则包，计算视图分别执行授权。下表保留盘点基线。

[工作区总调度](workspace-dispatch.md) · [底座契约](base-contract.md) · [分工与源码定位](rebuild-plan.md#groups) · [命名公约](architecture-contract.md#names) · [数据访问](architecture-a02.md) · [装配与生命周期](architecture-a03.md)

先找同一事实的负责人，再选最小入口。工坊、地图和叙事切换时沿用同一世界、人物引用和修订。这里按维护组列出可复用的实现与接入建议，**每个组可以只保留内部函数**。运行时声明跟随实现，本文不参与注册。组号可跳到一个代表性实现。

**现有**指产品 `f3469974` 中的函数或实例方法。**试验**指隔离样本中接通的接口。**提议**指尚待产品实现的能力。表内只列调用所需的主要参数与返回字段，调用方和权限列说明建议的接线边界。含 `state`、`bundle`、`scope` 的函数留在可信端，页面只能拿到获准的结果和操作。

## 1　底座 · 4 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [BASE](../../tools/engineering/base/base.mjs) | 试验 [`createDispatcher`](workspace-dispatch.md#api) 统一受理工作区查询和工具请求。[参数与调度](workspace-settlement.md#register)由 `d.action` 装配到原命令。`provide(definition,run)` → 实现单元，`compose({owners,slots,signal,allow})` → 装配实例，`describe(consumerId)` → 调用方获准的依赖声明 | 宿主装配图鉴菜单，停用时回收依赖窗口 | 页面不能枚举未获准能力、取得宿主或任意调用其他模块 |
| [STORE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1526) | 试验 [`createWorkspace`](store-workspace.md#api) 共享同轮读取，`bindFields({schema,resolve,grant,load})` → 私有 `read({refs,fields},guard)` → 修订、结果和位置。现有 `commitDatabase({contextKey,expectedRevision,operationId,changes})` → 提交后的视图 | CAST 绑定字段读取。宿主复用 Matrix 事务校验修订并落账 | 前端和扩展包不能传表路径、授权函数或全库回调。STORE 不决定谁可改名 |
| [COMMON](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/common.mjs#L12) | 现有 `stable(value)` → 稳定编码，`clone(value)` → 副本 | 事务对比输入，草稿与正式值隔离 | 通用函数不能保存当前世界、持有订阅或写业务数据 |
| [TRACE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/inspection-report.js#L37) | 现有 `pendingInspectionReport({version})` → 分阶段报告骨架 | 检查页展示收集进度，再填计数与固定错误码 | 普通报告不能带姓名、原文、密钥或记录标识，诊断不能修库 |

## 2　世界范围 · 2 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [ID](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/character-identity.mjs#L16) | 现有 `characterOrigin(state,entityId,read)` → 原点引用或空。提议 `world.identity.resolve` 统一当地实例解析。[登记与查询试验](terms.md)由 BASE 复用名称处理，各领域保管有效指向 | CAST 从人物实体追到档案，传入逐字段核权的读取函数 | ID 不能用同名代替断链，也不能替 USER 选择主控 |
| [HISTORY](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/message-identity.mjs#L8) | 现有 `acceptedMessageSource(bundle,entry,raw)` → 来源类别或空 | 回稿复核时区分原消息、经审阅文本和已有来源凭据 | 页面不能凭相同楼层号认定同一历史。来源匹配不能替代分支检查 |

## 3　共用能力 · 7 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [FORM](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/mechanical_runtime.mjs#L134) | 现有 `convertUnit(value,from,to,dimension,ratios,scope)` → 换算值或明确错误 | 人物卡和状态栏共用单位解释。缺换算依据时由调用方保留原值与原单位 | 表单不能把未知数补成零，也不能擅自将潮年换成岁 |
| [RULE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/condition-engine.mjs#L83) | 重构分支 [`openInfluences`](influence-projection.md) 已支持只读合成、按来源撤销和热换版。试验 [`createGraph`](field-updates.md#api) 按依赖和时点求值，[`compileDuration`](interaction.md) 提供持续状态查询与边界预览。现有 `decide(condition,ctx)` → `{value,reason}` | 任务解锁、事件资格共用条件求值，数值未知时保留未知 | 条件通过不能代替领域授权，求值函数不能扣款 |
| [LIFE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-clock.mjs#L3) | 试验 [按周年复查](field-updates.md#clock)，沿用同一时间线处理[状态边界](interaction.md)。现有 `worldClockConfiguration(state,recordId)` → 时钟位置与历法配置 | 日程读取所属世界的时钟，给时间条件提供依据 | 页面刷新不能推进时间，读钟本身不能认定人物年龄 |
| [PROOF](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/narrative-evidence.mjs#L6) | 现有 `settledSource(runtime,key,branch,world)` → 已结算来源或空，`verifiedBody(src)` → 布尔值 | 阅读回跳与任务核证分别核对来源和正文完整性 | 校验通过不能自行授予阅览权限或发奖 |
| [MATERIAL](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/prompt-boundary.mjs#L49) | 现有 `matrixRecordVisible(state,table,id,scope,index)`、`matrixFieldVisible(spec,row,scope,table,state,id)` → 各自是否可见 | 人物取材逐段检查实体、引用、档案、数量和单位，批内共用 `matrixRecordIndex(state)` | 模板不能自报作者身份。行可见不能代替字段、值状态及引用归属检查 |
| [TAG](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-pack.mjs#L80) | 现有 `parseWorkshopPack(value)` → 已校验的包副本 | 工坊安装预览读取版本、依赖和贡献项 | 包声明不能授予宿主执行权，解析不能直接启用或写库 |
| [MEDIA](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/media-atlas.js#L22) | 现有 `createAtlasMediaProjection(source).for(id)` → `{cover,images}` | 人物图鉴与地图卡片按同一授权素材引用找封面 | 视图不能删除其他窗口仍在使用的文件或把图片字节写入档案 |

## 4　世界与创作 · 7 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [CREATE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/creation.mjs#L18) | 现有 `acceptCreationSheets(context,snapshot,raw)` → 解析结果与变更提案。[跨世界采用](person-adoption.md)试验 `cast.person.adopt({intentRef})` 按原单确认人物来源、稳定引用和获准变化，随原工作区一次提交 | 写卡台核定稿与选定字段，向 ID、CAST 请求绑定和档案计划 | 采用不能凭同名覆盖当地人，重试不能再建一人 |
| [WORLD](../../tools/engineering/base/demo.mjs) | [稳定身份](stable-identity.md)试验 `world.identity.apply({intentRef})` 确认原单的新建、改名或来源采用。[世界专名](world-names.md)试验 `world.names.read({queries})` 返回已授权显示及位置，`world.names.apply({intentRef})` 只确认已预览的固定操作。试验 `world.roster.read({})` → `{revision,items,positions}`，菜单 `world.atlas.open({})` → `{ready,close}` | 工坊与地图共用名单查询，图鉴窗口订阅自身生命周期并读取 MEM 摘要 | WORLD 不复制人物档案，换入口不能另建世界 |
| [CAST](../../tools/engineering/base/fields.mjs) | [主控与关注名单](person-adoption.md)试验按位置验权、按本地实体复用。试验 `cast.person.read({people,fields})` → `{revision,items,positions}`。[授权窗口](atlas-histories.md)复用原点与列表别名。[称谓试验](address.md)按单一角色视角绑定 `cast.address.read({})`，只给本场选词或听者指认。提议 `cast.person.rename` 负责正式改名 | 名单要姓名、年龄，标题只要姓名。同人同权限只取一份，保留两个位置 | 调用方不能借关注身份读主控私有字段。改名不能改写历史原话或独立备注 |
| [USER](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/user-identity-service.js#L7) | 现有 `createIdentityService(依赖).read()` → 当前范围、活动人设与修订 | 身份面板显示场外参与者当前选择，再核主控绑定和扮演授权 | 切换关注不能改主控，持有人设不能自动获得代演权 |
| [MEM](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/matrix-atlas-index.mjs#L16) | 试验 `mem.atlas.read({})` → `{ready,revision,count}`，内部复用现有 `indexedAtlas(snapshot).catalog()` | 作者图鉴只显示可用性、修订和人物档案数。未准备时显示待准备。[改名换绑联测](atlas-dispatch.md)由 CAST 改源字段，图鉴按末态更新，旧索引另行预览 | 普通读取不能补建索引，也不能把作者目录交给角色或模型 |
| [MIND](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/character-knowledge.mjs#L143) | 现有 `characterCognitionProjection(state,scope,query)` → `{labels,selected}` | 角色回忆按主体与检索词选出可用认知 | 角色证词不能覆盖客观事件，角色甲不能继承乙的知情范围 |
| [PLAN](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/arc-design.mjs#L86) | 现有 `activeOutline(outline,closed)` → 仍有效的大纲 | 长篇规划器剔除已兑现或改道的方向 | 计划不能提前写成正史，撤销计划不能抹去已发生事件 |

## 5　生成与交付 · 5 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [PREF](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/preferences.mjs#L16) | 现有 `effectivePreferences(config)` → `{choices,parameters}` | 游玩设置和装配器合并默认值与当前故事选择 | 预览草稿不能直接覆盖已保存偏好 |
| [PRESET](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/config.mjs#L156) | 现有 `compilePromptText(text,config,slots)` → 文本 | 装配器把已授权字段放入选中模板 | 宏不能查库或提升权限。现实现还会替换注入内容中的 `{{user}}`，原话隔离待做 |
| [PROTOCOL](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/config/core.js#L48) | 现有 `resolveRoute(config,world,task)` → 连接、预设、参数与来源 | 发送前按现有任务登记选择有效路由 | 未登记任务不能自行声明路由，旧格式转换交 MIG |
| [DELIVER](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/config/text-transport.js#L41) | 现有 `prepareTextTransport(payload,mode)` → 载荷与审计结果，启用时附计划 | 发送器准备传输内容，外层核对本次请求和取消信号 | 传输成功不能自动采纳，切聊后的迟到结果不能进入新会话 |
| [CHECK](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/reply.mjs#L47) | 现有 `envelope(raw)` → 分块、属性与规范文本 | 回稿预览解析正文和附加块，变更提案交所属领域复核 | 解析器不能直接写正史、领奖或推进时钟 |

## 6　互动与玩法 · 5 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [JOURNEY](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/journey-status.mjs#L111) | 现有 `projectJourneyStatus(state,config)` → 分区与空态。提议 `journey.quest.claim` 单独核领取资格 | 旅程页和消息状态栏共用显示结果 | 展示达成不能代领，任务页不能直接改余额 |
| [MAIL](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/journey-mail-store.mjs#L163) | 现有 `createJourneyMailService(依赖).read()` → 收件、发件与可写状态 | 信箱打开时读取当前世界和收件人的信件视图 | 读信不能领附件，重复开窗不能再投递 |
| [PHONE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/phone-core.mjs#L225) | 现有 `searchPhone(state,query,{scope})` → 命中摘要与定位 | 手机搜索在已核实的参与者范围内检索 | 普通页面不能选择私人范围，命中摘要不能自动进入正文 |
| [APPS](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/social-core.mjs#L279) | 现有 `getMessage(state,floor)` → 社交消息视图或空 | 社交应用按楼层打开目标帖子 | 社交展示不能取得私有状态，订单不能绕过 RULE 和 STORE 改资产 |
| [AUX](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/extension-sources.mjs#L199) | 现有 `selectEvidence(source,rows,scope)` → 允许使用的证据列表 | 论坛、弹幕、剧场分别筛选已获授权的素材 | 栏目不能凭观众名称提升权限，关停一栏不能撤销其他栏 |

## 7　前端工作区 · 5 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [SHEETS](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/foundation/engine.js#L478) | 现有 `prepareMatrixSheets(snapshot,options)` → 表单上下文，`acceptMatrixSheets(context,snapshot,{blocks})` → 变更提案 | 写卡台和表单编辑器复用字段编号、类型与差异预览 | 编辑器不能把预览当提交，不能直接改正式记录 |
| [SETTING](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/settings-unsaved.js#L3) | 现有 `mountUnsavedPrompt(document,container)` → `{request,state,dispose}` | 地图和设置页复用离开提示，各自提供保存和放弃动作 | 导航不能代替业务保存，也不能清空另一个窗口的草稿 |
| [CHAT](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/message-ui.js#L225) | 现有 `mountMessageVisual(document,container,options)` → 刷新与释放句柄 | 消息窗口只重绘变化楼层，关窗释放监听 | 重绘不能触发生成或重新结算 |
| [READ](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/reader.js#L74) | 现有 `inspectMessage(source,options)` → 阅读分块与错误。试验 `read.title.read({})` → `{name}` | 阅读器解析原文，标题通过 CAST 单取姓名 | 书签不能跳过历史校验，标题不能顺带读取年龄或原文 |
| [HOME](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/appearance-settings.js#L11) | 现有 `appearanceValues(settings,owner)` → 合并后的显示配置 | 主页与主题预览按所属区块取外观 | 换肤不能改剧情、人物或资源归属 |

## 8　外部衔接 · 3 组

| 组 | 可复用入口与最小数据流 | 谁用来做什么 | 谁无权做什么 |
| --- | --- | --- | --- |
| [NATIVE](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/native-panels.js#L8) | 现有 `captureNativePanelSources(native,revision)` → 原生节点与来源映射 | 原生面板按修订保留可识别的源码，再交对应适配器 | 原卡、MVU 和状态栏不能因被识别而获得写库权 |
| [BOOK](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/books.js#L35) | 现有 `readMatrixDefinition(entry)` → 定义副本、空或校验错误 | 世界书导入预览核对所选条目 | 外部同步失败只能补同步，不能重做世界动作或覆盖未选条目 |
| [MIG](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/form-format-migration.mjs#L44) | 现有 `previewFormMigration(current,before,input)` → 变化、问题与签名 | 手工迁移页列出旧稿差异和未解析项 | 打开旧档不能触发转换，存在歧义不能猜填或覆盖原件 |

## 接入时先核三件事

1. **范围可证。** 试验只覆盖合成的作者场景。接入产品时按 A02、A03 核对真实受众、请求用途与时点，异步返回时重核修订、授权和绑定。不同可见范围分别投影，不能共享位置映射。
2. **查询零写入。** 现有表单服务的 `readAtlasSnapshot` 与 `prepareAtlasSnapshot` 都调用 `readPersistentMatrixAtlas`，缺基线时可能写库。试验把准备与查询分开。返回字段少也不能单独证明存储层只读取了这些字段，需另测实际读取范围。
3. **一笔意图一次生效。** 提议中的改名、采用、领取各自核资格。可信端将 `intentRef` 映射到稳定操作号，STORE 核期望修订，提交事实、必要索引与回执。超时重试先查原回执，外部同步单独补做。
