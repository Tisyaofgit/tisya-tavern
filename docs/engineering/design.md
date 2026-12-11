# 缇斯亚设计依据

本页保留已实现能力的设计目的、归属及回归要求。工作进度见[当前待办](backlog.md)，现行接线以产品分支源码为准。专项回执与原始证据按 Git 固定提交定位。

| 区域 | 为什么这样设计 | 已确立的约束与验证入口 |
| --- | --- | --- |
| Matrix 与稳定身份 | 创建、修订、冷重开、分支和重骰应指向同一个业务事实。模型提供变化，人和程序掌握归属与采用。 | 复用 `engine/runtime.mjs`、`engine/idb-framework.mjs` 和 `tables/foundation/engine.js` 的准备、接纳、应用链。稳定 ID、作用域和字段状态决定既有对象，CAS、回执与增量投影保证写入可恢复。测试覆盖同批前向引用、重放、已有档案修订和重骰。 |
| 基点、原点、世界线与在场 | 可复用人物与开局时刻的事实可以共享，同名角色和不同故事的在场、成长及记忆保持各自归属。 | `engine/identity.mjs`、`engine/worldline-openings.mjs`、`engine/worldline-story.mjs`。保留使用既有主控与新建可编辑档案两条入口，存在和出场分开定义，角色改名不改引用。打开世界配置、同批人物档案、重新绑定与当前请求联验。 |
| 提示词与动态来源 | 创作配置需要真正影响当轮生成，角色和世界书则提供可追溯事实。单次落位避免卡片、预设和历史在后段夺回已经确定的人称或作用域。 | `presets/Tisya-Matrix.json`、`engine/config.mjs`、`engine/native-preset-layers.mjs`、`engine/native-source-layers.mjs`、`engine/template-dream-sources.mjs`。保护原文与原生工具形态，核最终请求里的角色、顺序、来源、文字与作用域。兼容已发布预设迁移并保留用户编辑。 |
| 故事正文与三类机器记录 | 可读回复是创作交付，结构化变化用于核验和归档，偏好提议由用户确认。明确三者的归属可以保留失败正文并精准修复单个问题。 | `engine/reply.mjs`、`engine/reply-form-ownership.mjs`、`engine/turn-review.mjs`、`reader-core.js`。正文显示、`cells`、`archive`、`proposals` 和原生 MVU 对应实际消费者。Task 内字面标签原样保留，业务块重复或越权按现行协议处理。 |
| 长篇记忆和人物知情 | 历史、原文、当前事实、人物所知与展示索引各有用途，才能复现证据并让不同人物保留真实的信息差。 | `engine/history-layers.mjs`、`engine/narrative-recall.mjs`、`engine/archive.mjs`、`engine/character-knowledge.mjs`、`engine/chat-archive-book.mjs`。检查段号、直接原文、分支、权限和认知阶段。三合一 YAML 和对象版本复用同源读写链，索引可重建。字段级细化与图鉴读址见 ARC-01、ARC-02。 |
| 场外推进 | 故事时间推动场外角色，阈值形成待确认的行动或事务。这样能保留世界主动性和当前玩家的叙事自主权。 | `engine/offstage-life.mjs` 与 `engine/journey-status.mjs`。合法时窗、对象规则、在场与玩家排除、归档和回退共用状态源。基线验证场外推送和认知结算。命途标签增量接入的缺口仍列于 FATE-01。 |
| 单位与精简表单 | 模型填写业务字段和证据，程序解析表示、管理单位及验证引用。历法、叙事时间与客观换算分别表达，避免补造数值。 | `tables/foundation/`、`engine/materials.mjs` 和 `tests/common-unit-registration.test.js`。零、未知、叙事描述、定量、历法单位及可换算单位可区分。世界级同名单位可覆盖全局，历史记录保留原编解码。 |
| 偏好和标签 | 全局口味、故事覆盖、对象偏好和软硬边界服务不同决定。明确证据和确认状态可以避免模型的提议反写成用户意愿。 | `engine/preferences.mjs`、`engine/preference-editor.mjs`、`engine/main-proposals.mjs`、`engine/tag-system.mjs`。主回复首次提炼，主动打回才走专项重绘。现有条件求值器提供作用域与失效边界。偏好保存沿 Matrix，并保留草稿、搜索和未保存保护。 |
| 世界整合包、世界书与扩展 | 世界规则、媒体和面板可以作为具名包复用，安装、切换、停用和卸载可审查。显式注册保留作用域、依赖和来源。 | `engine/worldline-package.mjs`、`engine/worldline-registries.mjs`、`engine/worldline-worldbook.mjs`、`engine/workshop-pack.mjs`。预检、引用、授权、依赖顺序、启停与失败保持闭环。删包撤销派生贡献，剧情记录仍由其既有业务所有者掌管。 |
| 世界面板、设置、旅程 | 世界配置需要聚合入口，游玩者在消息附近需要可扫读的当前状态和详情。一个职责一个入口，比叠放多个完整设置壳便于操作与维护。 | `engine/worldline-ui.mjs`、`engine/ui.mjs`、`engine/journey-status.mjs`、`engine/journey-orbs.mjs`。世界面板处理附加、身份和资源，旅程处理状态、角色、持有、关系与时间线。原生抽屉用宿主结构，浮层置于顶层且只有一个活动实例，窄屏检查选中状态、长字段和卸载。 |
| 命途和秘技视觉 | 命途原页的层级和素材是用户确认的视觉来源，复用原互动及目录可让后续各卷保持一致。秘技碎镜负责技能视角，命途负责角色与状态。 | `assets/fate/index.html`、`engine/fate-atlas.mjs`、`engine/fate-effects.mjs`。已核原页和独立原型；固定角色切换、七卷、琉璃罗盘、状态、资源和档案顺序。保留碎镜技能条与成长关系的设计目的，正式数据与进度由 Matrix 供给。生产挂载、经验结算和临界槽位规则见 FATE 待办。 |
| 主题、声音、媒体和显示性能 | 长聊天和大图库应快速进入，展开、编辑、播放时才读取需要的资源。主题与世界内容有不同的作用域，资料生命周期清晰可回退。 | `engine/theme-pack.mjs`、`media-atlas.js`、`engine/worldline-workspace.mjs` 和 `message-cache.js`。声明式日夜色、字体和效果使用原保存链；媒体元数据与 Blob 分开，按需音频、分批卡片、库版本迁移和缓存失效单测。保留同身份媒体字节与完整物品详情。 |
| 原生宿主与失败可见 | 缓存、原生 WebView、模型连接和插件处于不同运行边界。首错、请求及回执可查，才能判断回复为何缺失并正确恢复。 | `index.js`、`engine/host.mjs`、`inspection-report.js`。记录具体失败阶段和影响，隔离私人原文与统一诊断。查实际已加载生成物、初次安装和重开各自状态；仅在明示任务范围内操作存档与用户数据。 |

## 历史来源与复验

- Git `139f599` 是全程逐项定稿恢复依据，`ee5c735` 汇合世界与旅程接线及预设元注释清理，`3b3894c` 包含世界／旅程分离与审核重复块修复，`63842ea` 是声明式主题归并，`83db16b` 核已有人物档案定位，`925e565` 对应媒体工作区，`15fe10f` 对应旅程显示，`0ffb218` 核原生抽屉和发送准备，`b1cd8d3` 与 `5dfceed` 记录命途字段、标签效果及原页入库。
- 逐项文档、代码证据和历史蓝图可从 `git show 5dfceed:<旧路径>` 或对应验证目录回读。功能边界以当时实际实现、用户最新裁定和测试证据合并判断。
- 本机后端 APK 按独立发行维护。保留服务、操作、文件与执行记录的原身份及来源，验证明确失败、取消和结果保留。旧 Tavo/TPG 运行方案已退役，七卷图鉴原件及获认可的素材继续供现行设计使用。

## 旧设计的归口与取舍

以下设计留在现行架构、开放待办或源码证据中。旧文本可从 [产品固定提交](https://github.com/Tisyaofgit/tisya-tavern/tree/5dfceeddcde6c4c1c723bef5117292462ed542b9) 和[归档分支](branches.md)追溯。

| 对照稿 | 现行去向 |
| --- | --- |
| 表单资料字段整理稿 | 字段、单位、枚举、通用 @ 格式、段号与引用以生产 catalog 和编译器为准。684 字段的历史迁移保留验证出处，前端适配与真实模型填写留 FORM-01、LIVE-01。 |
| 单一旅程、统一世界旅程、世界与旅程分离 | 后续定稿确定世界配置与旅程游玩两种职责。保留既定功能球、详情与兼容路由。早期把世界面板整体塞入旅程壳的方案已淘汰。 |
| 命途视觉稿 | 以认可的原七卷代替重排稿与拼镜稿。原页读取、适配、生产挂载和秘技成长按实际完成范围记录。 |
| 世界配置、媒体旅程、世界包与区块、歌单和存档 | 已有注册、包协议、身份、音频和回读链以源码为准。正式宿主、模型及手机的剩余边界进入 HOST-01、LIVE-01、DEVICE-01。 |
| 创意工坊、主题与界面归一 | 声明式与程序轨已接入，后续主题族、字体与效果已吸收旧阶段稿中的缺口。单位、通用字段、媒体提供器、条件与全库界面审计只保留剩余工作。 |
| 用户偏好、Task 与机器块 | 已定稿的输出、偏好提案与审核进入源码和回归。来源证据、归属采用、状态筛选、禁词和知识候选分别留 PREF-01～06。旧拟写提示词无生产授权。 |
| 早期创世、双阶段预设、旧快照与恢复版 | 已发布行为由现行 Matrix、单回合装配以及真实差异决定。历史候选保留原提交坐标。2026-11-06 的候选接续快照与旧定位表从 `5dfceed:diagnostics/continuation-20261106-resume/` 查阅，旧 TauriTavern 2.4.0 记录只作历史证据。遗留的配置最终请求、旧卡兼容、世界书绑定和完整操作联验按 HOST-01、LIVE-01 与 CAT-02 复验。 |

## 可替代过程截图的取证

- 正文贴合状态栏导致脚本漏出，由 `04788ae` 修复。真实格式化函数及合成 helper 的结构和交互回执在该提交的 `docs/validation/native-inline-20261117/`，同版初始输入保存及重绘的最小回归见 `tests/native-body-inline-boundary.test.js` 与 `tests/native-panel-formatting.test.js`。私人原始消息缺失和 Android 未验证的边界仍在原回执。

### 正文区块段号

总协议集中定义段号、角色、情绪、备注、特效及三类内容的填写指南。对白和心声偏好只指定采用对应区块，翻译仍受世界观、人物语言能力与本次交流需要约束。译文紧跟原文另起一段，两者合计一次发言。消息和阅读器复用现有对白框、署名心声和译注样式。旧冒号头和内联标记仍可读。备注可独立写作 `N【区块名称//备注】`，已登记特效在区块进入可视区后按顺序播放。以 [实现提交](https://github.com/Tisyaofgit/tisya-tavern/commit/2a8a79c0adfe60a449cbdff597ec0a3fb4289f97) 的 78 项定向检查及 TauriTavern 2.5.1 隔离回放为证据。

对白、心声与翻译的有效选择在 `tisya_registry` 组装为 `@BODY.BLOCK.ROUTE`，下接 `@BODY.BLOCK` 的公共字段和内容指南。选择关闭时省略该路由，主语言与保留术语规则仍由 `LANG` 承担。正式产物核验及 44 项定向通过，原生宿主最终请求中路由和定义各出现一次。 [实现提交](https://github.com/Tisyaofgit/tisya-tavern/commit/c7e80d559aef962833316221c41908b77033b4d8)
