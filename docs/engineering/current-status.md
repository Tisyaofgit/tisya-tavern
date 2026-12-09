# 当前工程状态

更新时间：2026-12-02。

## 已确认设计

- 主回复使用 `cells／archive／proposals`，提案确认前不生效。
- 表单公共格式用 `@` 别名压缩；实际回答只写字段序号和值，不输出 `@`、字段名或内部机读键。
- 观察条件写 `是，P3`、`否，P3..P5` 或 `是，P3、P7`，不抄原文。
- 新格式拆分为 38 张根表、684 个可填字段；实际替换 20 个旧字段，净增 33 个字段。13 组是拆分主题口径，不是旧字段总数。
- 既有 `COMMON_UNITS` 含 139 个规范单位、11 个量纲分组；自定义单位仍归 `M_UNITS`，换算仍归 `M_UNIT_RATIOS`。
- 历史去重只改变模型资料投影，不删除权威事件，不削弱权限、审核、采用、CAS 或重放。

## 本轮已经落地

- 完成 `engine/catalog.json` 字段拆分及子表关系、字段坐标和派生来源更新；人物创建、公开档案、叙事投影、场景与图鉴时间读取均改用新字段。
- `tables/foundation/form-vocabulary.js` 与统一编译器前置完整枚举、单位、单位注册／换算及公共 `@格式`，删除默认米／岁诱导和字段间公共复读。
- 当前回复协议升级为 `tisya.reply-form-ownership/9`；`@OBS` 严格校验段号、写入结构化条件及来源元数据。`/8` 只用于已存回复重放，不是当前提示词旁路。
- 带显示名的历史字段行按真实字段名解析；已存拆分前计划保持原始字节与守卫，只在重放执行时映射到主字段。当前表单不能借旧坐标写入。
- 资料层去除事件 `impact` 重拼接；可见正文不再进入 `memory_excerpt`，可见事件无补充元数据时整条省略，有权限／采用等补充时只保留补充内容。装配证据与实际发送历史不一致会失败关闭。
- Matrix 主预设复用既有输入路由、创作判断、偏好分析、标签与紧凑资源槽；最终骨架新增 `<proposals>`，行动建议不再固定四象限。
- 已通过 `npm run build:matrix-preset`、`npm run build:extension` 及两者只读 `--check`；生成 `presets/Tisya.json` 与 `runtime.js`。
- 最终统一执行 25 个受影响测试文件：270 tests，270 pass，0 fail，0 cancelled，0 skipped，0 todo。该结果是受影响范围回归，不是全库验收。
- `git diff --check`、三份核心 JSON 解析检查通过；敏感凭据扫描未发现匹配内容。未提交、未推送。

## 游玩偏好前端生产实现

- `engine/preferences-ui.mjs` 已按用户批准方案改为单栏条目流与列表内联折叠：多个偏好组可同时展开，修改一项后可直接处理下一项，不关闭抽屉、不逐项保存，也不重建无关组或当前输入控件。
- 45 个界面可见规则组支持分类导航、可见文本／关键词／原文草稿搜索和“全部／只看已修改”筛选；单选改为整行 radio 选项卡，多选保留整行 checkbox。展开摘要显示真实组 ID、当前选择与“已修改”状态。
- 修改只进入既有草稿；底部“全部保存”继续复用 `mountMatrixConfiguration()` 的统一 `save()`，一次提交配置、全局／故事 Matrix 偏好、表单和资源草稿。保存前不写正式配置，保存后保留搜索、展开状态和滚动位置；没有新增第二保存链或偏好存储。
- 主回复提案仍只在采用后生效；既有长期用户偏好、标签、归属、证据、打回、拒绝和专项重绘入口未被本次规则组布局改造替换。
- `engine/preference-styles.mjs` 已加入分类横滑、内联展开组、修改标记和整行选项卡样式；`engine/ui.mjs` 仅在偏好页使用“全部保存／取消全部”，其他设置页仍为“保存／取消修改”。
- Chromium 合成宿主在 390px 窄屏连续修改 N02 与 S05：两次修改后底层 choices 仍为空，其他组节点和当前控件均保留、滚动位置不变；点击一次“全部保存”后两项同时落账。页面无横向溢出、无脚本错误。该证据不是实际 SillyTavern 或 Android 验收。
- 最终统一重跑 12 个直接及相邻测试文件：138 tests，138 pass，0 fail，0 cancelled，0 skipped，0 todo。该结果是受影响范围回归，不是全库验收。
- 已运行 `npm run build:extension` 与 `node tools/build-extension.mjs --check`：生成 `runtime.js`，382 localModules，5,770,297 bytes，只读检查通过。本轮未修改 Matrix 预设源，未重复构建预设。
- 已生成精简仓库索引技能包；本地技能挂载仍只读，未声称覆盖成功。

## 旧偏好迁移与条件媒体整合

- 新增 `engine/legacy-migration.mjs`，把旧版人称、代演、视角、推进、文风、篇幅、语言及自定义创作要求显式映射到现行 `playDefaults／story.play`；`APP_READY` 与 `CHAT_CHANGED` 幂等执行 `config.migrateLegacy()`。现行值优先，未登记字段和自定义原文冲突失败关闭并保留旧数据；只删除已迁移的旧 `游玩偏好`，不删除同配置中的世界或路由数据。
- `config/core.js` 已停止读取和保存旧全局偏好银行；旧 One-Pass 的单世界编译、重开、回滚和冲突能力保留，不保留旧全局偏好双轨。
- `media-atlas-ui.js` 已重写为与偏好页一致的内联折叠条目流：搜索、分类、待保存／条件状态筛选、连续上传、内联修改和两次点击待移除均先进入草稿，底部一次“全部保存”。部分失败保留未完成草稿并报告完成数，已成功项重试不重复写。
- 媒体仍只使用 `T_SYS_MEDIA_ASSETS`、统一 `tisya-media` 数据库和既有 `chatMedia` 组合根；上传、修改、删除以及新条件都通过规范服务。旧 HTTP(S) 图片按稳定资源 ID 幂等迁入统一绑定，并保留真实 ID 的 `@rendering{ID}` 消费；音频、视频和内置 emotion 仍走原规范类型。
- 条件编辑复用 `condition-service.js`、正式条件表与字段引用。年龄等 INTEGER／NUMBER 字段使用原生数值比较；关系阶段等有序 ENUM 的 `<／<=／>／>=` 按登记顺序展开为等价 `any + eq`，无序文本和不能无损展开的混合组失败关闭。自定义名称只是可读标签，字段始终使用稳定引用，不执行用户或模型代码。条件媒体只允许本聊天所有权，未知、跨作用域、无权限或未通过条件不命中。
- Chromium 实测补出并修复四个规范链路问题：新条件的 `X_RECORD_META` 稳定 ID、Runtime 字段 `known` 状态、媒体对 `T_SYS_SOURCE_ROUTES → activation_condition` 的解析，以及多行条件组在机械投影中只保留首行的问题。条件组锚点现在导出同一 `group_key` 的全部行，普通 CHILD_REF 的显式选择行为不变。
- Chromium 390px 合成宿主已验证：两条图片加入待保存后权威媒体行为零；年龄 `17 < 18` 与关系阶段 `熟识 < 亲密` 均实际通过；底部一次保存同时落账两条媒体和三条条件节点；内联改名和待移除保存前不改权威数据，保存后删除目标且重开保留另一条；390px 与 360px 均无横向溢出、无页面或控制台脚本错误。该证据不是实际 SillyTavern、真实模型或 Android 验收。
- 最终相邻套件为 204 tests，204 pass，0 fail，0 cancelled，0 skipped，0 todo；其中覆盖迁移、偏好持久化／路由、媒体 UI／数据库、条件编辑／求值和普通子表选择。另已完整运行 `matrix-condition-service.test.js` 与 `matrix-minimal-forms.test.js` 共 39 项作为定位回归，不与 204 项重复累计。
- 行动选项保留用户明确要求的 `<actions min="4" max="6">`；选项方向仍依契约者习惯与当前局面，不套固定四象限。已运行 `npm run build:matrix-preset`、`npm run build:extension` 及两者只读 `--check`：生成 `presets/Tisya.json` 与 `runtime.js`，384 localModules，5,792,585 bytes。
- 浏览器回归入口为 `tools/check-preferences-browser.mjs`，使用 `tests/browser-preferences-ui.html` 的生产配置页和合成数据；没有复制上传参考档案的角色内容。
- 全库收尾同步了旧提示词措辞、4–6 条行动范围、配置页标题等过时测试预期；壳层夹具补齐 `matrixConfigurationService` 接线，并等待真实绘制后挂载。基础表单预览由正式 `preview/foundation-sheet/build.mjs` 重建，未手编生成物。
- 最终非手机分片回归：277 文件，4372 tests，2497 pass，0 fail，0 cancelled，1875 skipped，0 todo；满足 TAP 恒等式。1875 个 skipped 是 `shell.test.js` 名称分片的未选中项，不计入通过。30 个 `*phone*.test.js` 文件按用户要求排除，不冒称手机或全 307 文件验收。

## 设置中心与统一扩展平台设计

- 用户否定以静态资料卡和重复入口为中心的方案。当前设置中心修订为五个一级入口：游玩体验、资源管理器、输出与生成、外观工坊、数据与系统。原创意工坊并入资源管理器：知识、世界书、多媒体、声明式内容包和本地程序插件统一作为资源管理，各业务功能页仍是实际使用入口。
- 新需求已写入 `backlog.md`；统一包格式、扩展点描述符、生命周期、通用目录工具及实施阶段见 `module-catalog-condition-blueprint.md`。扩展采用双轨：`tisya.workshop-pack/1` 声明式内容包只组合已有点且不含代码；`tisya.native-plugin/1` 本地程序包可含代码，导入后默认停用，展示发布者、代码摘要、宿主范围、依赖和逐项权限，明确启用后才能注册新扩展点、控件、渲染器、媒体提供器、面板和工具。代码摘要或权限变化必须重新确认，不得静默提权。
- 启动、聊天切换和手动重扫规划共用 `scan → preflight → topological sort → register → project → unified draft / commit` 装配入口。重装配按稳定 ID 幂等撤销旧派生投影后重建，不累加重复选项、样式或绑定；内容包与本地代码插件不混用权限。
- 审计确认 `worldbook-conditions.js` 已把世界书外部条件接入 `condition-service.js`，带扫描副本、作用域、版本、激活和回执校验；不得再建第二求值器。`tag-system.mjs` 已有扩展包校验、注册表和标签投影，但坐标／归属触发尚未统一为 `M_CONDITIONS` 字段引用；这是后续生产改造，不是本轮已完成能力。
- 游玩体验中的行动条数改为与正文字数一致的最少／最多数值范围输入，保留 4–6 的默认约束；不再使用单一“4–6 条”下拉框。选项方向仍依契约者习惯与当前局面，不套固定四象限。
- 输出与生成页直接读取正式 `presets/Tisya.json` 的全部 71 个 prompt，其中 69 个启用、2 个停用；逐项展示名称、identifier、role 和启停状态。回复结构区明确只是装配关系图，不再用少量示例节点冒充完整预设。
- 顶栏保留持续可见的搜索框，页内只保留一层主要页签；通用目录工具提供类型／角色／表单与状态组合筛选、自定义标签及无结果状态。检索索引规划只读权威数据并可重建，不成为第二真相。
- 数据与系统不再保留稀疏状态卡：聊天写入经既有接受链进入 Matrix，存档书、档案书和前端图鉴按 `form_id + entity_key` 形成稳定条目。字段历史采用 `field_key@revision` 增量版本，只追加实际变化字段，默认逐字段读取最新有效值，旧值按字段版本或条目快照读取；回退和审计不得静默把旧值写成最新值。数据库视图提供表与记录定位、连接和诊断，不另建任意 SQL 写入旁路。上述归档、书籍、图鉴和数据库页面目前均为 UI 设计，不是已落地的生产数据链。
- 用户指出上一版把“图鉴”误做成了字段记录卡，随后要求重做不够好看的排布。第三版已改为阅读优先的游戏百科：桌面采用窄编号索引与大幅主词条舞台，人物名、称号、摘要与主图形成完整构图；属性合并为连续概况带，正文使用衬线长读排版，关联词条独立成栏。筛选与自定义标签收进支持 Esc 关闭的轻量弹出层；字段版本与来源回执默认收进次级追溯区，存档书／档案书继续承担原始归档审阅。移动端先展示主词条与正文，再展示其他词条索引。
- 图鉴交互已实际接通：分类定位、前后循环切换、已收录关联词条真实跳转、未收录关联名称明确提示、搜索与组合筛选、自定义标签、历史展开／收起。页面作用域使用独立 `data-ui-page／data-ui-tab`，避免与导航 `data-page／data-tab` 选择器混用造成父级二次重绘；该问题已通过全入口连续点击回归封住。
- 第三版 Chromium 合成页面已遍历 22 个页面状态；覆盖完整 71 项预设、文本搜索、组合筛选、自定义标签、行动范围、图鉴全部上述交互、数据库定位、资源导入预检和统一保存。1440、390、360px 共执行 66 次宽度检查，并断言窄屏词条正文位于索引之前；无横向溢出、页面异常或控制台脚本错误。该证据只针对示意图，不是生产扩展运行时、真实 SillyTavern 或真实模型验收。
- 桌面和 390px 移动竖版各导出八张 JPG：一张总览、五张一级页面、一张存档书／档案书详情和一张 Matrix 数据库详情；移动图按 390 CSS px、2 倍像素导出为 780px 宽。已实看桌面与移动总览、图鉴关键长图、历史追溯区和移动筛选弹层。两个 ZIP 均含八个条目，`testzip()` 与逐文件 SHA-256 核对通过；桌面 SHA-256 为 `96cfe62da94a7c0f042f98ada5ff07d95bde259601b135e8be276e200747484c`，移动为 `40ba70f74fc97b0f6fc7cef393ebeba6df737d4c396085f9dbf6e50e6c43d360`。图鉴主图使用原创合成素材，不包含用户私人角色卡内容。移动图只是响应式布局预览，不涉及当前手机接入、Android 或实机验收。网站版本已保存为 `7c6bce3`，不等于发布或生产验收。
- 全站第四版已完成：范围不是图鉴单页，而是五个一级入口及全部内部页签。共享层使用深绿导航、暖灰白工作区、无衬线控件与衬线标题／正文，统一搜索、页头、页签、筛选、表单、目录、详情和底部保存栏；游玩采用目录／编辑／生效摘要三栏，资源采用清单与深绿检查器，输出提供完整 71 项预设和结构预览，外观提供真实合成场景与字体字样，数据页补齐归档流程、书籍、数据库和图鉴阅读舞台。
- 第四版最终回归覆盖 22 个测试状态及 1440／390／360px 共 66 次宽度检查，结果为 `ok=true`、`errors=[]`；另实际遍历并逐页实看 23 个内部状态的桌面与竖版截图，包括“扩展点与能力”。最终桌面 ZIP 为 `tisya-settings-v2-desktop.zip`，2,150,640 bytes，SHA-256 `cb9b9bbcc1ee410e4308df3ece51168692994d38dec16c0cfe9f51fe70a944af`；最终 390px／2x 竖版 ZIP 为 `tisya-settings-v2-mobile-portrait.zip`，6,168,761 bytes，SHA-256 `67795cd589cc5aa4968bb65eb26642d77782e4ac0b72bcb252da734ae3124210`。两套各八张 JPG，均通过 ZIP 完整性和逐文件 SHA-256 核对。上述数值取代第三版旧导出哈希。
- 第五版已按用户实看截图修正外壳：点击入口打开独立弹窗，删除嵌套网站顶栏、品牌大区、面包屑、返回会话、旧架构图入口和所有重复大页头；保留紧凑分类导航、搜索、页签与全部业务内容。底部为“回退／关闭／保存更改”，关闭与 Esc 有未保存保护，回退恢复上次保存状态。桌面为居中大窗口，窄屏为全屏窗口，正文在窗口内滚动，导出长图时底栏位于全部内容之后。
- 第五版最终回归仍为 22 个状态、66 次宽度检查、`errors=[]`，并新增弹窗内部滚动区宽度断言以及打开、关闭、重开、回退操作验证。最终桌面 ZIP 为 1,977,558 bytes，SHA-256 `c7b7542bf5dfe0e9b0f80307494ef232bce028657d79052249d2c1be8ed3cb96`；竖版 ZIP 为 5,696,025 bytes，SHA-256 `e7c3efe3fb3b4d2da4e32091a28e4030df3bdc8182b69f21005fd0f9ba242379`。两套各八张 JPG，ZIP 完整性与逐文件 SHA-256 核对通过；已实看桌面与竖版外观、资源详情，确认顶部重复结构消失且底栏位置正确。
- 第五版网站快照已保存为 `50b07ec`；全站第四版快照为 `981849d`，旧 `7c6bce3` 只代表图鉴第三版。本轮未修改生产功能、未跑手机测试、未提交、未推送。

## 第五版生产 UI 归并

- 已从当前源码生成 `ui-integration-baseline.json` 与 `ui-integration-baseline.md`：207 张表、2,957 个非别名字段、98 个别名字段、47 个偏好组、71 个 prompt（69 启用／2 停用）、46 个能力族及 906 个静态原生控件均纳入不可回退基线。纯提示词文本或注入配置差异单独排除；手机字段和实现保留，但本轮不测试。
- 生产唯一组合根仍是 `mountMatrixConfiguration()` 与 `openSettings()`。五个一级入口保留原有六类 Matrix 页面：游玩体验→游玩偏好；资源管理器→多媒体资源；输出与生成→回复格式、完整预设、生成设置；外观工坊调用原外观入口；数据与系统→表单与存档。没有“资源总览”页，也没有删除多媒体、世界书、扩展或资源能力。
- 新外壳使用既有 `.tisya-page` 宿主与 `role=dialog／aria-modal=true`；底部统一为“回退／关闭／保存更改”，关闭和 Esc 共用原草稿守卫。全局搜索可定位五入口、六类 Matrix 页面及已提供的外部入口。用户身份、回复风格、连接模型、高级格式、世界书、扩展、图鉴、请求检查、聊天缓存和系统设置继续调用原生产回调，未复制其业务实现。
- 夜间模式使用现有 `界面夜间模式` 字段与 `saveInterfaceSettings()`，校验只接受布尔值，保存失败不切换主题，不新增平行主题存储。日间／夜间使用同一组作用域变量，并保留焦点可见、减少动态效果和窄屏全屏布局。
- 直接相关回归：生成所有权 8 项及设置、偏好、提案、历史、基线等 54 项，合计 62 tests／62 pass／0 fail／0 cancelled／0 skipped／0 todo。`matrix-engine.test.js` 另按名称过滤执行 1 pass／26 skipped，未把跳过项计作通过。
- Chromium 生产组合根合成宿主已验证五入口、无资源总览、完整预设、底部三按钮、夜间持久化、全局搜索、图鉴回调及未保存关闭保护；1440／760／390／360px 无横向溢出，页面脚本错误为空。已实看修正后的桌面日间、桌面夜间与 390px 夜间截图。该结果不是实际 SillyTavern、真实模型或 Android 验收。
- 壳层全库回归额外发现并修复旧 `model／api` 设置入口未映射到新页签的问题，现均进入“输出与生成”；六条旧导航、身份、API 抽屉与未保存保护用例修正后全部通过。旧用例对正文输入的定位也已限定到真实字段，避免误选新增全局搜索框。
- 已用正式构建脚本生成 `runtime.js`：384 localModules、5,806,291 bytes、43 externalImports，`node tools/build-extension.mjs --check` 通过；其余非手机生成物只读检查通过。仓库原有 `character-form.json` 被 `build-builtin-books.mjs --check` 报告为陈旧，本轮未修改其源或覆盖该生成物。缺失的基础表单预览已由正式 `preview/foundation-sheet/build.mjs` 重建。
- 最终非手机全库由统一分片编排器从零执行：278 文件，4,378 tests，2,503 pass，0 fail，0 cancelled，1,875 skipped，0 todo；满足 TAP 恒等式。1,875 个 skipped 均为 `shell.test.js` 精确名称分片的未选中项，不计入通过。当前工作树没有 `.git`，因此不声称执行 Git 差异或状态检查。本轮未提交、未推送、未跑手机测试。

## 统一扩展平台生产实现

- 声明式内容包与本地程序包现共用 `workshop:<manifest.id>` Matrix 登记记录、稳定身份、来源摘要、依赖拓扑、预检、启停、更新、导出、卸载影响和重扫生命周期；没有新增第二数据库。内容包支持 `preference.option`、`preference.text`、`preference.user`、`corpus.item`、`theme.tokens`、`tag.pack` 六类扩展点，停用或卸载只撤销可重建派生投影，不删除剧情、聊天或普通业务数据。
- `engine/workshop-service.mjs` 把包变化和派生偏好编译为既有 Matrix changes。全局偏好与全局包合并为一次全局 CAS；故事偏好与故事包合并为当前聊天事务。全局已成功而故事失败时保留故事草稿，重试不重复全局写入；外部 CAS 冲突、包身份不一致、损坏 JSON 和本地另行编辑派生原文均失败关闭。
- 设置中心“资源管理器 → 内容包与程序包”已提供文件导入／更新、来源 SHA-256、发布者与版本、启停、导出、卸载影响、旧记录显式迁移、程序权限确认、工具调用和面板挂载。底部保存／回退／关闭继续复用 `mountMatrixConfiguration()` 的统一草稿工作流；启动、聊天切换和手动重扫共用同一重装配，不因后台重扫清空未保存草稿。
- 旧 `tisya.preferences/1` 按全局／故事分账迁移，保留自定义选项、内置原文覆盖和用户偏好并改写选择引用；旧 CustomExtensionPack 通过 `tag.pack` 完整保留 poles、axes、corpora、techniques、chains 与 tags。偏好页第二写入入口及独立 `preference-package-ui.mjs` 已删除；知识提案采用也登记统一包，既有旧记录只在用户显式迁移时改写。
- 派生外观只在既有 `getAppearance()` 读取时叠加，不回写手工外观设置；语料和完整标签包经 `tisya_workshop_tag_packs` 进入既有 `compileTagProjection()`。内部包源代码与声明源不会映射成普通用户偏好或提示词文本。
- `tisya.native-plugin/1` 默认停用，代码 SHA-256 或权限摘要变化会使旧授权失效。宿主只向已声明权限提供受控 facade，工具／面板重复 ID 失败关闭，停用时先释放注册项再执行 deactivate／dispose。程序仍在宿主页面 realm 执行，权限清单不等于安全沙箱。
- 新增并完善 `workshop-service.test.js` 与 `native-plugin.test.js`，更新声明包、偏好编辑器、历史窗口、知识提案、媒体图鉴和生产壳层回归；覆盖幂等重扫、双作用域、部分成功、本地修改／删除冲突、授权失效、依赖顺序、顶层受控注册、注册释放、完整旧包迁移与写后投影发布。
- 修复集中回归发现的通配宿主范围、严格 JSON 数组、原始程序记录重扫、完整用户偏好身份、故事工作区缺失、派生记录删除幂等、旧偏好配置选择／参数迁移、知识包继续修订及待提交投影提前发布问题。媒体图鉴与外观现在只在可消费投影实际变化时通知重绘，空包重扫不再与候选切换交叠并重格式化历史正文。
- 正式 `runtime.js` 已由 `npm run build:extension` 生成：387 localModules、5,849,495 bytes、43 externalImports；`node tools/build-extension.mjs --check` 与 `git diff --check` 通过。
- 最终非手机全库由统一分片编排器从零执行：281 文件，4,423 tests，2,533 pass，0 fail，0 cancelled，1,890 skipped，0 todo；满足 TAP 恒等式。1,890 个 skipped 均为 `shell.test.js` 精确名称分片的未选中项，不计入通过。原失败的 65–72 分片在全库中为 8 pass、118 skipped、0 fail。30 个 `*phone*.test.js` 文件按用户要求排除。
- 最终凭据内容扫描未发现仓库文件匹配；未提交、未推送、未跑手机测试。

## 2026-12-02 设置中心排版修复与 TauriTavern 2.5.1 实测

- 真实逐字竖排的根因是 `field()` 把 `<label>` 的文字作为匿名网格项，长选项文本被自动放进 20px 的 checkbox 列。现在文字显式包入 `span`，单选与多选均固定为 input／span 两列；设置页删除教程式操作说明，只保留字段、真实状态、必要错误与操作控件。
- 历史聊天条数、正文最少／最多字数、行动最少／最多数量直接平铺为数值输入。行动范围统一进入 `actions_min/actions_max`：旧 `缇斯亚叙事行动选项` 迁移到同一参数，最终输出编译同时清理旧 `min/max` 与新属性，只写回新属性并保留其他骨架属性；缺少真实 `<actions>` 骨架、负值、非整数及范围倒置均失败关闭。
- 使用官方 `TauriTavern-2.5.1-linux-x64-portable`、独立 portable 数据根、宿主自带 Seraphina 和合成用户名 LayoutTester 实测，没有复制私人角色卡或聊天。程序 SHA-256 为 `502ae164093c5187246618675ace618b923b289635f753fbb287e29e18b10a6e`。
- 首次当前聊天规范 `ensureBound()` 实测约 5.3 秒；完成接入后设置中心约 1.0 秒就绪。五入口为游玩体验、资源管理器、输出与生成、外观工坊、数据与系统，逐页打开无缇斯亚错误；外观工坊的主题、字体、背景音效和区块样式控件在 Shadow DOM 内正常存在。
- 日间桌面实测 229 个选项，最长选项高 64px，计算网格为 `20px 896.796875px`，文本横向书写；六个参数框直接可见，参数标签与选项文字均为深色，无匿名文本网格项和横向溢出。夜间模式真实点击后保存成功，输入、标签与选项颜色可读。
- 真实 X 点击保存历史 12 条、正文 1200–2400 字、行动 2–5 条，约 0.9 秒显示已保存；权威配置读回与 `historyLimit()` 一致，关闭重开后数值保持。回退恢复已保存值；未保存关闭出现保护，继续编辑保留草稿，放弃修改后关闭且权威配置不变。
- TauriTavern 2.5.1 GTK 窗口最小宽度为 800px。该真实最小窗口下最长选项高 84px、文本列 436px，六个参数框均可见且无横向溢出；这不是 390px 或 Android 实机证据，760px 以下响应式仍由合成回归覆盖。
- 正式 `runtime.js` 已由 `npm run build:extension` 生成：387 localModules、5,850,752 bytes、43 externalImports；`node tools/build-extension.mjs --check` 与 `git diff --check` 通过。首轮全库发现一条旧教程文案断言已同步为当前真实状态，并保留 ensureBound 行为核验；失败文件完整重跑为 14 tests／14 pass。
- 随后从零重跑最终非手机全库：281 文件，4,425 tests，2,535 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0；满足 `4425 = 2535 + 0 + 0 + 1890 + 0`。1,890 个 skipped 均为壳层精确名称分片的未选中项，不计入通过；30 个手机测试文件按用户要求排除。本次结果完全来自第二轮，不拼接首轮失败或其他局部结果。
- 当前 18 个修改文件的凭据扫描为零匹配；本轮未提交、未推送。真实模型、其他真实宿主功能、390px 实机与 Android 不在本轮已完成范围内。

### 旧配置退休导致预设停在旧版（候选实测修复）

- 候选实测发现旧偏好迁移删除 `游玩偏好` 后仍保留 `schema:3`，重开被旧校验误判为“配置版本或结构损坏”，扩展和内置预设更新随之中止。现在迁移会同步归一为 schema 2；校验器也接受已经落盘的 schema 3 退休状态，下一次保存再归一，不重初始化、不删除 worlds、路由、资源或其他旧配置。
- 新增迁移后旧配置再校验、`createStore()` 重开、退休状态下一次保存归一及缺字段仍失败关闭的对抗回归。旧配置、配置界面、预设及内置预设相关四个文件完整重跑：78 tests，78 pass，0 fail，0 cancelled，0 skipped，0 todo。
- `npm run build:matrix-preset` 与只读 `--check` 通过，正式预设仍为 71 条、69 条启用。`npm run build:extension` 与只读检查通过：387 localModules、5,850,761 bytes、43 externalImports。
- 在全新 TauriTavern 2.5.1 portable 数据根预先落盘合成 schema 3 退休配置，再安装并启用修复后的扩展：扩展成功加载，无配置损坏错误，旧配置仍在且 worlds 未被重建。内置预设回执为 `status=current／active=true`，修订 `f01a4bc5d71e95ce45b01dc9badafb2d87ab2f65b9eb7fb9667e5a959d19b09b` 与正式源一致。
- 真实宿主逐 identifier 比对正式 71 条预设，内容差异为 0；宿主额外 4 条原生条目保留。`cells`、`archive`、`proposals` 和创作引导／校准／提交／交付条目均存在。完成当前聊天首次规范接入后，设置中心约 0.97 秒就绪，五入口、229 个选项和六个参数框完整，无页面错误。
- 另一截图中的 GitHub 安全连接错误来自其他扩展的版本检查，不属于缇斯亚配置或预设更新结果。本轮真实模型、Android 和手机链路仍未验收。
- 首轮全库仅因环境重开缺失 foundation-sheet 正式生成物失败；正式 `preview/foundation-sheet/build.mjs` 恢复后，该文件完整重跑 11 tests／11 pass。随后从零重跑最终非手机全库：281 文件，4,426 tests，2,536 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0；满足 TAP 恒等式。该结果不拼接首轮或局部测试，30 个手机文件仍按用户要求排除。

### 持久化 TauriTavern 2.5.1 ready-host

- 持久环境位于 `/mnt/agents/work/tauritavern-2.5.1/ready-host`，包含官方 2.5.1、候选修复提交 `692adad` 对应缇斯亚、当前正式预设、酒馆助手、合成 LayoutTester／Seraphina、自动重进、扩展启用状态、Inspector／X11 工具及本地 Python 依赖；秘密条目为 0，没有私人材料。
- 启动入口为 `bash .../ready-host/tools/host.sh start`，停止为 `stop`，其余支持 `restart/status/sync/update`。正式 `runtime.js` 一致时启动不做全量源码复制；变化或显式 `update` 才同步扩展。运行使用 `/var/tmp/tisya-ready-host` 原生盘，停止回写并生成 `recovery/portable-data.tar.gz`。
- `tools/restore-workspace.sh` 在 `.git` 或 Node 依赖缺失时使用本地恢复归档，不重新克隆、不检出覆盖源码；基础预览缺失走正式构建。独立解包已验证 Git HEAD `692adaddf56a1420c969e18e20f5c3acbff2f04e` 和 happy-dom。
- 快照排除可重建的 `*.sqlite3-shm`，保留 SQLite 主库和 WAL。删除整个运行目录后冷恢复实测通过：自动重进 Seraphina，缇斯亚 active、预设 current、酒馆助手 `Agent ready / Waiting for a run`，语言为 en-US，未再出现 `invalid language tag: c` 或旧配置损坏错误。
- 最终环境为停止并回写后的一致状态，`environment.json` 记录程序 SHA-256、候选提交、预设修订与合成工作区。候选远端发布仍以实际 ls-remote 为准；本地环境存在不等于远端已更新。

## 2026-12-03 全程逐条定稿恢复

- 用户提供的完整会话共 11,696 行，已保存到持久审计目录，SHA-256 `b6ba29cc0d739f963ecce608c3126bdf74eabf65d6baca3c10002ac3e5bccfb8`。对照确认：旧仓库源文件确实保留大量定稿前文本，先前“宿主与仓库一致”不能证明“与聊天定稿一致”。
- 已恢复 26 个固定提示词条目、49 个配置组和 235 个选项。恢复范围包括 `[RULE.*]` 身份与权威、五人格、心愿、全部叙事／文风／情节／人物配置、KB 语料、世界校准、创作引导、输出骨架、紧凑多媒体、proposals 与交付链。用户最后删改优先于中间讨论稿。
- `presets/Tisya-Matrix.json` 与定稿映射逐条比对无差异；旧 `[LAYER.AUTHORITY]`、`[WITNESS]`、`[ATTEST]`、`[SCENE]`、`@POV.*` 和 `@rendering.resources` 结构已移除。最终预设仍为 71 条、69 条启用。
- 偏好编译改为容器宏注入：默认选项实际生效，同槽多组全部注入后统一清除宏；`Pref_Player`、`Pref_Format` 和 N11-A 译注各归其位。无默认组保持为空，开放 KB 语料保留，缺失预设源继续失败关闭，用户删除槽位不阻断编译。
- 多媒体改为 `tisya.mood` 和对象／用途 ID 目录，不向模型重复 type、meaning、slot 元数据。图鉴与前端继续负责真实资源解析和条件校验。
- 内置预设升级补齐恢复前与 candidate.29 官方文本摘要，并合并同 identifier 的历史摘要，修复“新修订号＋旧正文”。个人补充、角色、顺序、删除槽位、原生采样和连接设置保留。
- 相邻 15 文件回归共 133 tests／133 pass；内置升级两个文件共 22 tests／22 pass。正式 Matrix 与扩展构建及只读检查通过，当前 `runtime.js` 为 387 localModules、5,897,945 bytes、43 externalImports。
- ready-host 启动一致性检查现同时比较 `runtime.js` 与 `Tisya-Matrix.json`，避免同步中断后只更新运行文件、遗留旧预设源。真实宿主强制更新后，原生管理器与当前对象一致，71 条逐 identifier 内容差异为 0；`Pref_Narrative`、`Pref_Player`、`Pref_Format` 完整，媒体声明与闭合各一次，紧凑表情目录正确。证据见 `docs/validation/preset-approved-restore-20261203.md`。
- 最终非手机全库从零执行：281 文件，4,427 tests，2,537 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0，满足 TAP 恒等式。当前正式 `runtime.js` 为 387 localModules、5,899,448 bytes、43 externalImports。

## 2026-12-03 标签条件纵切

- 标签包新增 `trigger.condition_ref`，由 `evaluateTagConditions()` 统一调用既有 `conditionService.evaluateConditionEntries()`，当前 Matrix 状态、条件版本和权限不绕过。未命中、未知、异常或失效规则均不进入正式投影。
- `compileTagProjection()` 接收条件结果并在所有归属／偏好／坐标入口前门禁；`preferenceWishSlot()` 传递同一条件结果，不新建求值器。组合根通过延迟 getter 使用同一个条件服务，解决 Matrix 与条件服务的循环依赖。
- 新增 `tests/tag-conditions.test.js` 覆盖命中、未命中、未知、缺失规则和非法引用；标签、既有 Matrix 标签与受影响壳层用例通过。真实宿主更新后扩展和助手正常，旧绑定快照的 `ENGINE_STATE_MISSING` 未被人为绕过。
- 正式扩展构建与只读检查通过。最终非手机全库从零执行：282 文件，4,429 tests，2,539 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0，满足 TAP 恒等式。手机与真实模型继续排除，真实条件生成不冒称已验收。

## 2026-12-03 偏好名称与标签目录修正

- 依据完整会话修正 98 个旧名称或占位标签，并重排 S01 为小说、严肃文学、网络连载、官能、纪录片、自然口语的定稿顺序；组名同步为“体裁与句法密度”“主控亲密位置”“人物美学方向”“作者理解基调”“突发事件与扰动强度”等。
- `engine/tag-pack-ui.mjs` 从旧折叠文本列表升级为可搜索、可筛选的卡片目录：名称、ID、归属、范围、语义槽、触发与条件元数据完整，状态筛选与搜索实际可用。偏好标签库同步保留归属与条件信息，不改变条件求值或标签写入链。
- 新增偏好名称与标签目录回归，真实宿主确认 S01 新名称与顺序正确，无页面错误。最终非手机全库：284 文件，4,431 tests，2,541 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0。

### 阶段 A 历史验证

- 阶段 A 曾完成 72 项内核及相邻测试和 279 文件、4,404 tests 的非手机分片回归；这些数字只描述当时纯草稿纵切，不代表当前统一保存、迁移和程序包实现已验证。
- 本次续接曾发现 `.git` 缺失，已先备份完整工作树，再用无凭据远端和混合重置安全恢复元数据；未重新克隆覆盖或丢弃现有修改。本轮仍未提交、未推送、未跑手机测试。

## 2026-12-03 事件链连续身份与真实发送修复

- 连续业务记录改为稳定 ID／事件编号＋业务复合身份续接：任务、场外事务、生命线节点、倒计时、线索和约定不再把同名一律当新记录或歧义。主体／负责人／缔约方只用于消歧，事件锚点、进度、状态和下一步不参与建档；多个有效候选仍失败关闭，终止历史不被普通补丁复活。
- 独立流言和角色认知允许同名留档；定义类对象继续消歧。当前协议以 `eventChainIdentity` 能力位区分新语义，旧回复仍走原校验，存储层同时比较业务身份与 record ID。新增 `tests/event-chain-identity.test.js` 8 组对抗。
- 合法迁出偏好的世界模式允许缺少 `mode.narrative`，不再因读取「缇斯亚叙事语言」而在发送前抛 `undefined`；显式损坏结构及非法语言值仍失败关闭，不重置用户选择。新增发送前迁移回归。
- 原生最终归位保存本轮最后确认的 `lastManager`：无归属消息但仍有待归位资料时也完成最终分层。克隆消息可经角色、identifier、正文精确签名补充归属，同签名多候选仍失败关闭。最终计数按通过原生数组、轮次与边界核验的完成次数计算。
- 真实 TauriTavern 2.5.1＋本地回放实测：端点收到 `completions = 1`、`last_message_count = 34`，GENERATION_STARTED 与 ENDED 到达，assistant 落盘、输入清空、页面无错误、`online = Valid`。旧聊天 `ENGINE_STATE_MISSING` 未绕过，验证使用干净合成会话。测试后恢复原连接、停止端点、删除合成聊天与生成书籍并刷新快照。该证据不是外部真实模型验收。
- 正式扩展构建和只读检查通过；最终非手机全库从零执行为 285 文件、4,443 tests、2,553 pass、0 fail、0 cancelled、1,890 skipped、0 todo，退出码 0。证据见 `docs/validation/event-chain-identity-and-send-20261203.md`。

## 2026-12-04 偏好提案与事件链可视化

- 新增统一提案显示模型：类型、归属、作用域、对象、强度、来源、候选规则和证据优先，内部 ID、hash、原快照及扩展字段默认折叠。偏好页改为搜索式提案列表＋详情审核，采用、拒绝、两步打回和专项重绘继续复用 Matrix 审核事务。
- 归档编辑器改为事件卡：记录名与变化数量前置，当前值可编辑，旧值缩行显示，段号证据和字段说明默认折叠；错误定位自动展开对应事件卡。未新增偏好库、归档库或第二写入链。
- 真实 TauriTavern 2.5.1 实看桌面双栏、800px 单栏和日夜间，无横向溢出；宿主虚拟化错误关闭后已重新验收。
- 修复迁移后 `summary`／`actions` 合法缺省被误判为「模式输出开关损坏」：字段存在时才检查布尔类型，显式非法值仍失败关闭。`narrative` 与输出开关同一回归覆盖。
- 完整审核工作流 95 项、配置与输出开关 78 项通过；正式扩展构建和只读检查通过。最终非手机全库为 287 文件、4,446 tests、2,556 pass、0 fail、0 cancelled、1,890 skipped、0 todo，退出码 0。证据见 `docs/validation/preference-archive-visual-ui-20261204.md`。

## 2026-12-04 无归属层内容最终化与发送恢复

- 修复无归属消息已含 `<rule>`、`<tisya>` 或 `<DreamMaterial>` 时可能跳过 `finalizeMessages()`，导致模板捕获前报「尚未装配梦境资料」的问题。实际层内容必须最终化，纯无资料完成保持原文；未归位边界和预设未最终化检查继续失败关闭。
- 新增真实 `ChatCompletion` 源层回归 1 项，直接套件为 32 tests／32 pass。正式扩展构建及只读检查通过：388 localModules、5,920,801 bytes、43 externalImports。
- 宿主传输排查分别定位 GTK 自定义端点授权框和测试连接旧 `custom_api_format=openai` 两个独立卡点；只授权本机受控回放端点，并按 TauriTavern 2.5.1 要求改为 `openai_compat`，未在生产代码绕过授权或放宽校验。
- 最新候选与隔离宿主 `runtime.js` SHA-256 均为 `111c858890dd8ec0e9456e882ee72f8e4ff9db3c954e2c9c8b9d7969b026d073`。重新加载后通过页面实际可见发送按钮，聊天由 6 条增至 8 条，回放 completion 增加 1，assistant 合法 `<reply>` 已写入权威 JSONL，输入清空、生成锁释放、引擎空闲。该证据是真实 Linux 宿主＋合成回放，不是外部真实模型验收。
- 最终非手机全库从零执行：287 文件、4,447 tests、2,557 pass、0 fail、0 cancelled、1,890 skipped、0 todo，退出码 0，满足 TAP 恒等式。首轮执行环境中断且无退出码，不计入；本地恢复元数据与依赖后完整重跑，未拼接结果。证据见 `docs/validation/native-owner-less-finalization-send-20261204.md`。

## 2026-12-04 首轮配置与五轮提示词盲测修复

- 首轮生成不再在初始化前缓存 `nativeGenerationMatrix=false`。`defaultActivation.state()` 显式区分未开始、pending 与已稳定；Matrix 首轮等待同一接入边界，已稳定的手动其他预设即使当前聊天停用 Matrix 也继续原生直通。连续两轮真实原生装配均使用保存后的第二人称。
- 人称以显式游玩偏好为唯一优先所有者；输出记录仅在没有显式选择时回退。旧 `POV.PERSON` 不再与现行 `PERSON` 同时追加。正文偏好中的 `MIN／MAX` 从最终正式 `<body>` 骨架读取已校验数字，不再把符号占位发给模型。
- 表单读取按聊天键、归属元数据、稳定消息 ID／角色／正文签名复核，不再把同内容的原生数组或元数据引用替换误报为 `CHAT_CHANGED`。真实正文变化仍失败关闭。冷恢复后的列表、字段展开和重复刷新共享同一 id＋revision＋消息签名的暖读结果；合成回归中完整权威读取由 3 次降为 1 次，相同通知不再重复展开字段或重建 DOM。
- `FORM_FORMAT_CONTRACT` 通过既有 `tisya_material_cell_prompts` 进入最终请求一次，明确 `@OBS` 的段号判断与 `@EFFECT／@RULE` 的“描述：原文”写法。`cells／archive／proposals` 仍由既有所有权服务分账，没有新增第二表单源。
- 真实 TauriTavern 2.5.1＋本机提示词驱动机械回复器完成独立主题 `paper-harbor` 连续 5/5：回复端只读当轮实际请求，不读源码、目录或预写正确表单。五轮均确认并读回对应权威 decision；事件数依次 1、2、3、4、5，世界法则、物品技能和持续状态各一条并完成修订；每轮第二人称、数字篇幅、无 MIN／MAX 残留及下一轮前值读取均通过。该证据是真实 Linux 宿主＋提示词机械盲测，不是外部真实模型、Android 或实机验收。
- 五轮演练结束后停止本机端点，恢复测试前连接与空密钥，删除合成角色、聊天和生成书。最终非手机全库从零执行并正常退出：287 文件，4491 tests，2586 pass，0 fail，0 cancelled，1905 skipped，0 todo，满足 TAP 恒等式；1905 个 skipped 均为壳层精确名称分片的未选中项。手机继续按既定范围等待后续重写，不纳入本次结果。

## 2026-12-04 规则引用归一与交付末尾锁定

- 实际上下文证明旧预设 `[LAYER.AUTHORITY]` 与旧 `@POV.PERSON` 引用可同当前第二人称动态偏好混发。根因是 `9ec12f0` 官方文本未登记摘要且同修订号启动提前返回；现登记该版 70 条官方摘要，同修订但命中已识别官方旧内容仍升级，个人补充原样保留。
- 新增唯一 `LEGACY_DIRECTIVE_KEYS` 注册表，偏好旧键和最终引用别名由同一来源派生。现行引用进入 `NARRATIVE／STYLE／PLOT／FORMAT／CHAR` 容器；定义行、反引号、代码块、示例和引文保持字面，最终配置残留旧引用以 `RULE_REFERENCE_LEGACY` 失败关闭。
- 动态呈现、媒体、手机／沟通方向、用户修订和三层历史统一在 `FLOW` 前插入；误落在交付规则后的已验证材料由同一服务迁回。普通、swipe、regenerate、continue 最终三条固定为 `COMMIT.READY → PREPARE_STEP → DELIVERY.NOW`，缺失、重复或乱序以 `DELIVERY_TAIL_ORDER` 阻断。
- 直接相关及相邻范围回归：151 tests，151 pass，0 fail，0 cancelled，0 skipped，0 todo。随后非手机全库完整执行为 288 文件、4499 tests，唯一失败是重投用例仍假设修订 JSON 位于末尾；生产代码未再变化，修正断言后该用例已按精确名单独重跑通过，并额外断言末尾三条顺序。按用户明确指示不重复执行全库，最终有效口径为 2594 pass、0 fail、0 cancelled、1905 skipped、0 todo。手机继续排除。

## 2026-12-05 宿主顶层提示与全文重复落位审计

- `SESSION.BEGIN` 的来源是预设顶层 `new_chat_prompt`，由酒馆新聊天系统记录注入，不是角色卡。现行宿主模板字段 `send_if_empty／impersonation_prompt／new_chat_prompt／new_group_chat_prompt／new_example_chat_prompt／continue_nudge_prompt／group_nudge_prompt／assistant_prefill／assistant_impersonation` 全部置空；`wi_format／scenario_format／personality_format` 宏格式与采样、连接参数保留。
- 同修订升级也会清空上述受管字段，并在原生刷新映射中显式应用，避免只清保存列表而当前载入残留。旧聊天中精确匹配的旧官方 `SESSION.BEGIN` 系统记录在资料投影中省略，原聊天文件不改，其他系统记录保留。
- `[Dream History]` 的已发生事实、候选与当前配置归属合并到开头一次，结尾只保留 `[/Dream History]`。旧结尾摘要已登记升级。
- 对实际上下文 34 条消息逐条审计：跨消息完全相同的信息行是 0；最大知识库、表单、输出合同和呈现消息内部也无成段复读。没有证据表明高 token 主要来自大量复制落位。已去除开局协议与历史声明两类语义重复；总合同＋字段局部提示、输出定义＋交付核验、媒体 ID＋调用规则＋记录呈现属于不同职责，未为减重强行删除。
- 工程 R4 真相源和回归脚本进入 `skills/tisya-engineering-ops-r4/`，本地技能改为仓库索引。全库后仅既有断言失配且生产逻辑不变时，只跑相关链路的口径写入 `docs/engineering/README.md`。
- 最新上下文已确认新版 `[RULE.STARTS]` 与第二人称实际加载，旧 `[LAYER.AUTHORITY]` 和 `SESSION.BEGIN` 消失。剩余自动第三人称风险来自行内反引号中的有效旧引用被误判为代码字面量，以及 `<task>` 叙事栏可自由另选人称。现仅跳过代码围栏、example／quote，行内规则引用统一；`@TASK.PREF` 与 `@CHECK.PERSON` 要求任务和正文继承同一 `@NARRATIVE.PERSON`，禁止默认第三人称。相关 63 项链路与返回稿 7 项回归通过。


## 2026-12-05 推理参数回归修复

- 旧内置预设随包值为 `reasoning_effort=auto`、`show_thoughts=true`；强制重装路径会用随包字段覆盖保存值，原生刷新又未管理这两个字段。代码中未新增 30 秒定时等待，真实供应商的思考时长仍需外部模型复测。
- 随包默认改为 `low/false`。同修订已安装的遗留 `auto/true` 也会升级；当前激活值优先，其次使用保存的显式值，未明确选择时才回退新默认。`minimal／medium／high` 等非 `auto` 档位与显式 `show_thoughts=false` 在普通及强制更新中保留。
- 保存与原生刷新统一使用 `REASONING_SETTING_FIELDS`，刷新后读回当前载入值；宿主未实际应用时以固定错误阻断，不把“磁盘已保存”冒称“当前会话已生效”。人称和提示词正确性规则未删除。
- 直接及相邻 6 文件共 101 tests，101 pass，0 fail，0 cancelled，0 skipped，0 todo。`npm run build:extension`、扩展与 Matrix 只读 `--check`、`git diff --check` 均通过；正式 `runtime.js` 为 391 localModules、5,937,686 bytes、43 externalImports。未运行手机测试，未冒称外部真实模型或 Android 验收。


## 2026-12-05 人称配置、直出链与全预设去重审计

- 按用户明确指定删除 `@TASK.PREF`、`@CHECK.PERSON` 及中间创作推演站 `@DESIGN`；BIND、人物滤镜、群戏和技法库不再引用 DESIGN。N02 四个选项在可见名称与实际 effect 中区分 user＝姓名／他／她／它、我、你及双锚称谓。
- 所有规则引用位置统一，代码围栏、行内反引号、example、quote 不再例外；定义行不按引用替换。`<rule>`、`<tisya>` 不再输出，七个 `<Pref_*>` 外壳删除并复用已有 `@NARRATIVE/@STYLE/@PLOT/@CHAR/@PLAYER/@FORMAT/@LEXICAL`。资料 DreamMaterial 边界不变。
- 表单新提示统一 `序号：值`，字段模板、枚举表和单位表均无花括号；辅助创世、提取、配置助手同步。空世界实际表单左右花括号各 1777→0，o200k_base 25,553→24,343 tokens，净省 1,210。新冒号回复已实际接收落账，旧花括号回复仍可重放。
- 全预设审计覆盖 30 个实际启用条目、49 组配置、235 个选项及 2,059 行表单。非表单完全重复句为 0；23 组完全重复表单行全部属于不同记录模板。19 对非表单近义候选逐项判定，主要优化点是 REGISTRY 对 PROPOSALS／ASIDES 的复述、交付谓词与 `@FORMAT` 等符号碰撞。报告给出三档建议，未把建议自动改成新提示词。
- 最终相关 24 文件共 336 tests，336 pass，0 fail，0 cancelled，0 skipped，0 todo。扩展、Matrix、内置书籍正式构建与只读检查通过，基础表单预览由正式入口重建。未跑从零全库、真实外部模型或 Android；通用表单文件中两个 phone 名称合成用例因过滤表达式失效额外执行，不计入上述 336 项，也不作为手机接入或设备验收。


## 2026-12-05 批准版单点定义、偏好表单投影与 R12 实验

- 按用户拍板实施 R01–R11：PROPOSALS、ASIDES、FORM.OWN 各保留唯一定义；交付末尾三区块保留但内部状态条件不再复读；RR 的 LATENT 只剩 FOLLOW 子句；CALIBRATE 共用 GATE；N11-A 继承 KEEP；KB_DISPATCH 压缩；FORMAT_STATUS、RESPONSE.MODE、DELIVER_ONCE 消除符号碰撞。
- R07 未新建平行偏好表。现有 T_PREF_SCOPES、T_PREF_SCOPE_TARGETS、T_PREF_CONTENT_SCALES 持有权威值，FIELD_HINTS 持有字段语义；新增只读 preferenceFormValues 投影把作用域、双尺、喜恶、频率、新鲜度和边界送入 USER.PREFERENCES。CREATIVE.GUIDE 只保留读取已生效偏好与候选进入 PROPOSALS，不再携带整套分析链。投影不回写 compiled_directive，也不输出证据原话。
- R12 最小实验只别名化非必填的所属世界与所属主体，完整空世界表单分别出现 27、26 次；实际回答仍写序号：实际名称，@F.* 泄漏以 FORM_ALIAS_LEAK 失败关闭并整批回滚。相对同一未别名版本实测再省 326 tokens。
- 独立合成主题完成连续 5/5：回复端只读当轮任务、表单、别名字典和引用名称，不读源码、catalog 或预写答案；每轮真实 acceptReply 落账并在下一轮 references 中读回。另有别名泄漏对抗，确认零业务写入。该结果是合成机械盲测，不是外部真实模型或手机验收。
- 批准项链路 323 tests，323 pass；投影字段最小化后新增及相邻 23 tests，23 pass；R12 与表单相邻链 122 tests，122 pass。三组按各自最终有效源码范围分别报告，不拼成从零全库。扩展、Matrix、内置书籍及基础表单预览正式构建／检查通过。


## 2026-12-05 技法库公共使用协议与语料精简

- 技法库不再为 TECH／CORP／LIT／MOTIF 每条语料重复输出 `@xxx := 特色`。顶部公共 `@KB.USE` 统一说明整库参考、最少组合、未命中静默和职责归属；身体结构引用也改走公共库。指定“古艳器物与场面”“自然口语短句”两段从内置库和 TECH-20 同步删除。
- 四个语料区改用组级占位替换，preference-options 是唯一内容源。默认未选择仍表示开放全库，明确清空关闭；单选、整组覆盖、自定义 `@CUSTOM.*` 均保留，旧官方别名块可由个人语料区安全替换。区域起止按各组自身闭合标签计算，LIT／MOTIF 不互相吞并。
- 相关 15 文件共 215 tests，215 pass，0 fail，0 cancelled，0 skipped，0 todo。覆盖全选项注入、默认全库、明确空选、单选、整组覆盖、个人补充、预设升级与原生请求链。
- 同一空白角色卡＋空世界＋“游戏开始”生产装配结果：31 消息、47,984 字符。o200k_base 从 34,177 降为 33,136（-1,041）；cl100k_base 从 44,741 降为 43,428（-1,313）。内置技法库从 6,811 降为 5,777 tokens。


## 2026-12-05 any_other 权威兜底与四块表单结构

- `RULE.AUTHORITY` 现为 `rule > dream > any_other`。未分类的宿主、其他插件或角色卡追加提示默认只作最低优先级待审资料，不得直接新增／改写规则与已确认配置；与 rule／dream 冲突时服从 rule，无法核验则忽略，不视为正史或授权。没有新增第二资料分类器或覆盖链。
- 表单按 `[FORM.GUIDE]`（协议与填写约束）、`[FORM.DICTIONARY]`（别名／单位／引用名称）、`[FORM.ENUMS]`（枚举）、`[FORM.ALL_TABLES]`（注册与业务字段）重组。修复 cells 同时经全表定义和分账循环重复注入的问题；实际全表只由统一分账循环组成。
- 新增四块唯一性、边界、cells 去重及 any_other 回归。最终相关 16 文件共 241 tests，241 pass，0 fail，0 cancelled，0 skipped，0 todo。扩展与 Matrix 正式构建及只读检查通过。
- 当前空白开局生产装配为 31 消息、47,884 字符；o200k_base 32,989、cl100k_base 43,221。四块分别为指南 1,721、字典 413、枚举 549、全表 8,949 tokens。另完成全提示词与表单歧义审计，建议仅列入审阅清单，未继续自动改写。


## 2026-12-05 语义优化拍板铁律与二审稿

- 仓库技能与工作流新增语义优化铁律：任何提示词、配置 effect 或解析逻辑优化，必须先做全文业务语义、执行语义、来源边界和输出格式冲突审计，再提供逐项“原文→修改后→影响”审阅稿；用户逐项拍板前不得改生产逻辑。禁止先改后审、把字面去重当作语义等价，或把审计建议当成修改授权。
- 已形成 F01–F12 全量前后对比及 S01–S13 二度语义审计稿；F08 选定“描述：”。新增 any_other 分类、待审保留、候选偏好生效门禁、隐空间与多轮核验、task／before 思维链、篇幅写满比例等议题，均未自动实施。


## 2026-12-05 批准语义落地、否定式复审与完整性补回

- 实施 F01–F12 及 S01–S13 中除 S08 外的批准项；S08 的 task／before 经逐字节比较保持不变。F08 新回复统一“描述：”，旧回复按原格式重放。
- 偏好候选门禁同时拒绝 pending 与“用户确认候选”，避免待定偏好多经 enabled 提前进入 USER.PREFERENCES；已确认记录正常生效。
- 否定式审计覆盖实际 69 行限制语：删除 1 处“由引擎补齐／不要求模型填写”的重复否定，去除 narrativeFormContract 重复一次；必要禁止统一为明确禁止语气，未削弱安全、权限、身份、数据、未知值或来源约束。
- 六步指南补齐重名标题格式、关系态度／证据／生效时间、当前状态的表现／当前值／有效性／时效、唯一同名场景按修订处理，避免压缩造成语义缺失。JSON 空数组、枚举消歧后缀、Pn 来源和派生必填同步明确。
- 相关 22 文件共 348 tests，348 pass，0 fail，0 cancelled，0 skipped，0 todo。扩展、Matrix、内置书籍和基础表单预览正式构建／检查通过；无关 character-form 基线漂移已恢复。
- 最终空白开局为 31 消息、48,098 字符：o200k_base 33,055、cl100k_base 43,323。相较四块结构版增加 66／102 tokens，用于补回语义细节；较更早 34,177／44,741 仍减少 1,122／1,418。


## 2026-12-05 完整闭合块截断修复

- 对照 main 恢复 PREPARE 的“一次性完整输出@DRAFT”，DELIVERY.NOW 新增直白约束：立即提交完整格式化回复，reply视为一个完整闭合代码块，不可分割，一次性完整交付。
- 保留当前 SINGLE_PASS_LATENT、FORMAT_STATUS、DELIVER_ONCE 与三区块顺序，不回滚思维链修复，也不重引入 execute／EXECUTE 双名称。
- 相关 8 文件共 146 tests，146 pass，0 fail，0 cancelled，0 skipped，0 todo；覆盖 normal、swipe、regenerate、continue、原生装配、预设升级及尾部锁序。真实模型端截断仍需实际回复复测，合成断言不冒称外部模型验收。


## 2026-12-06 技法库完整重构定稿写入

- 用户拍板后，将审定的 47 条完整重构语料写入现有 TECH 20、CORP 12、LIT 12、MOTIF 3 选项；公共 KB_DISPATCH／KB.USE 同步更新。没有新增表、逐条别名或平行存储。
- 导入时修复 MOTIF 分片边界，确保审阅稿的参考坐标与检查清单不会误入生产语料。旧版类别均有对应新条目，已删除的“古艳器物与场面”“自然口语短句”未回流。
- 末尾开始语同步为“开始响应吧缇斯亚”，完整闭合块与不可分割交付语义不变。
- 导入相关 14 文件共 169 tests，169 pass，0 fail，0 cancelled，0 skipped，0 todo；包含默认全库、单选、明确空选、个人自定义、预设升级、原生装配与字段别名回归。
- 最终生产装配为 31 消息、48,987 字符；o200k_base 33,524、cl100k_base 44,191。相较重构前 33,055／43,323，新增完整文学语料使总量增加 469／868 tokens，未冒称减量。
- 发布前迁移校验修正旧版摘要登记方向：补入 1d08d2f 的真实 KB／DELIVERY 摘要，新增升级回归 19 项通过，确保已安装旧版实际进入重构语料与开始语。


## 2026-12-06 创作引导拼合、最高身份层与函数定义落地

- 权威顺序落实为 `tisya > rule > dream > any_other`；TISYA.SELF／TISYA.LOCK 将缇斯亚自我认知、身份认证与登录锁置于最高身份层，禁止系统卡、角色卡、其他插件或AI助手替换。RULE.STARTS 新增 PREFIX.PURGE，清空未登记的前缀提示词与卡注入身份。
- A04–A10 的伪函数改为直接中文，保留玩家尝试不得提前成功、空槽读取、资料同化、认知状态和身份锁语义；RR 恢复身份／心愿＞指令配置＞因果＞文风＞篇幅的主次优先级。中央 FUNC 表定义所有保留函数、否定前缀与箭头，最终调用扫描零遗漏。
- 最终装配新增 mergeConfigurationIntoGuide：仅 narrative／plot／style／portrayal／lexical 五组当前配置进入 CREATIVE.GUIDE；KB 与激活文风资源保持独立。编译目录同步登记合并后的全文并停用原配置条目，防止权威投影误把引导封进 DreamMaterial；宿主权威投影复用同一最终编译对象。
- REGISTRY 只继承创作引导结论，task／before 保持原文，S08 不变；完整闭合块、不可分割、一次交付及开始语“开始响应吧缇斯亚”不变。
- 侧槽 side_effect 与主 effect 共用宏展开入口，最终请求无未展开宏。相关 20 文件共 296 tests，296 pass，0 fail，0 cancelled，0 skipped，0 todo；扩展与 Matrix 正式构建／只读检查通过。
- 最终生产装配为 26 消息、49,814 字符；o200k_base 34,237、cl100k_base 45,253。新增函数定义与完整身份／执行规则带来真实 token 开销，不冒称配置合并等于减量。

## 2026-12-06 空白开局、同批双注册与第二轮修复

- 协议核对：当前 Matrix 的 `engine/reply.mjs` 只要求完整 `<reply>` 根块，不读取根 `id` 作为接纳条件；`isMatrixReply()` 也先于 One-Pass 路由。`id="tisya-onepass-1"` 仍是现行输出模板和旧 One-Pass 识别／回放的兼容坐标。旧 One-Pass 解析器强制该 ID 序列，并用 `format="pipes"` 解码 status／vars／archive／memory；当前 Matrix 的 task／title 保留 pipes 作为输出形态提示，实际表单解码使用 cells／archive／proposals 的 `format="form"`。
- 真实 TauriTavern 2.5.1 空白卡、空聊天首轮曾复现 `PROMPT_MATCH`：`main` 已被原生人格配置编译，但空聊天克隆消息没有 owner，且当前预设已移除 `<rule>／<tisya>` 包装，旧判断漏掉最终化，随后用原文再次匹配已编译内容。现在 ownerless 且 `presetProjections>0` 也经过同一最终化入口；纯无资料完成和未归位门禁不变。
- 截图中的关联名称错误已用合成记录精确复现：需要表与实际表均为对象与实例注册。根因是同一回复同时创建人物档案与显式对象时，档案只查旧主体、未查同批主体，造成两个同名候选。现复用同批唯一显式主体，两种分组顺序均只创建一个主体；多个候选仍失败关闭且零业务写入。
- 真实宿主＋本机受控回放：首轮请求 27 条消息，ACTIVE.CONFIG、人格、篇幅与创作引导均存在，无未展开缇斯亚宏。设置非默认全局第二人称与 2000–2400 字后，另一全新空白聊天首轮实际继承这两个值；因此上一故事的单聊天覆盖不会自动成为新聊天覆盖，不等于首轮未装配。
- 双注册回复在真实宿主中经 `checkTurnReview()` 返回 `valid／issues=[]`，`confirmTurn()` 后主体、人物档案、实时状态各 1 条且引用一致。立即发送第二轮后聊天由 2 条增至 4 条，第二次 completion 为 29 条消息，包含上轮用户、正文与本轮“继续”，assistant 落盘，输入与生成锁恢复，页面和引擎错误为空。测试后恢复全局配置与原连接，删除合成角色、聊天、生成书、备份和缩略图并停止回放。
- 最终相关 11 文件共 189 tests，189 pass，0 fail，0 cancelled，0 skipped，0 todo。随后仅把新增夹具中的复现名称替换为合成名称，生产逻辑不变，两个直接文件重跑为 42 tests／42 pass／0 fail。正式 `npm run build:extension` 与 `node tools/build-extension.mjs --check` 通过：391 localModules、5,914,054 bytes、43 externalImports。该证据不是外部真实模型、手机或 Android 验收。

## 2026-12-06 显式原点同批引用补修

- 用户补交原文证明，同批对象除人物档案与显式注册外，还预先填写了指向该档案的 `origin_record_ref`。上一候选把任何带原点的同批对象都排除在复用候选外，仍可制造第二个主体；已用“物品绑定所有者→人物档案→显式原点对象”的合成最小结构复现同一 `FORM_REFERENCE`。
- 现在仅当同批对象的原点为空，或原点文本精确对应当前档案的新分组标题、显示名称或已有完整标题时才复用；无关原点不取得合并权限。局部审核重编译不会把待建对象误当已存对象检查旧原点，未分类对象只在确需升级为人物时补类型。
- 真实 TauriTavern 2.5.1＋本机合成回放按该结构完成首轮：`checkTurnReview()` 为 `valid／issues=[]`，确认后主体、人物档案、技艺各一条，绑定所有者和原点链接均指向同一主体。测试角色、聊天、三本生成书与回放已清理，连接恢复。
- 最新身份与审核范围 8 文件共 135 tests，135 pass，0 fail，0 cancelled，0 skipped，0 todo；其中直接解析／审核 3 文件 48 项已先用于定位，不重复累计。正式扩展构建及只读检查通过：391 localModules、5,914,589 bytes、43 externalImports。未执行外部真实模型、手机或 Android 验收。
- 删除当前 Matrix 根 ID／pipes 只完成调用方审计和精确删除清单，尚未改提示词正文；旧 One-Pass 识别与历史回复回放必须保留。

## 2026-12-06 当前 Matrix 冗余协议标记删除

- 用户拍板后，当前 Matrix 与创世／辅助模板改为裸 `<reply>`、`<task>`、`<title>`；title 正文仍保持 `|` 分隔，cells／archive／proposals 的 `format="form"` 不变。`onepass/` 的识别、解析、旧回复 fixture 与协议未改。
- 创世骨架提取同时接受裸根块和旧带属性根块，并把旧骨架统一归一为当前裸 `<reply>`；专项回归证明旧 ID 不会经创世重新输出。模板书、`presets/Tisya.json` 与 `runtime.js` 均由正式入口生成，没有手编生成物；无关 `character-form.json` 身高／体重基线漂移未夹带入库。
- 实际生产装配为 26 消息、49,700 字符：旧根 ID 0 处、task pipes 0 处、title pipes 0 处，form 区块 7 处，末尾仍落在“开始响应吧缇斯亚”。相较上一版同口径 49,814 字符减少 114 字符，不折算为未实测 token 收益。
- 真实 TauriTavern 2.5.1＋本机回放中，裸 `<reply>`、`<task>`、`<title>` 回复进入审核并获 `valid／issues=[]`，随后确认保存；合成角色、聊天、三本生成书与回放已清理，连接恢复。
- 直接提示词与裸信封回归为 95 tests／95 pass；其余相邻模板、创建、预设与升级回归为 175 tests／175 pass，两组不重复累计。另三项既有失配已列入 `backlog.md` 单独审查，未为求绿改写或隐瞒：表单私有字段字面量、手机旧填写文案和创世 KB 宏。
- 正式 `build:builtin-books`、`build:matrix-preset`、`build:extension` 及对应只读检查均已在生成时通过；最终扩展为 391 localModules、5,914,295 bytes、43 externalImports。未执行外部真实模型、手机或 Android 验收。

## 2026-12-06 创世 KB 分组占位符修复

- `pairedPreset()` 不再只识别无冒号宏。当前 KB 槽存在 `{{tisya_kb_techniques:GROUP}}` 时，复用现有 `applyPreferences()` 和正式 baseline 输出回退，只编译该槽；默认 TECH／CORP／LIT／MOTIF 全部填入后清除占位符，不做全链重构，也不以删宏名义清空语料。
- 创世线材由四处未展开宏改为完整默认 KB 语料进入请求、宏残留为零；裸 `<reply>` 与旧 One-Pass 行为不变。新增断言同时检查语料存在和宏清零，防止简单删库通过测试。
- 直接消费及相关偏好回归共 5 文件、29 tests，29 pass，0 fail，0 cancelled，0 skipped，0 todo。`matrix-configuration-assistant.test.js` 的既有“填写说明被当字段值”问题与本次 KB 编译无关，已单列待办，未混入修改。
- 正式 `npm run build:extension` 与只读 `--check` 通过：391 localModules、5,914,560 bytes、43 externalImports。首次构建遇到文件系统瞬时读取失败，保留错误记录后重试成功；未执行外部真实模型、手机或 Android 验收。

## 2026-12-06 装饰原点与行动第一栏

- 同批原点解析现在先按已有完整标题精确匹配，只有零匹配时才接受 `人物原点档案／已有：名称〔n〕` 与 `人物原点档案／名称〔n〕`；不会把已有消歧标题再次合并成重名。`unclassified` 同批升级为人物直接修改待建行，避免生成字段冲突；错误原点、多个候选与真重名继续失败关闭。
- 用户纠正后，未保留误加到 `<body>` 的首段句。当前唯一新增显示约束位于 `<actions>`：“每条选项的第一栏控制在14字以内，只写行动名或短台词起手，不展开长句；具体动作与后果放入第二、三栏。”其他正文段落和篇幅配置未改。
- 补齐 `31fb231` 及紧邻两代官方注册表摘要，修复“修订号已最新、正文仍旧”的升级路径；个人补充仍走原保留逻辑。真实宿主热升级后，注册表含行动第一栏规则，错误正文句、旧根 ID 与 pipes 均为 0。
- 真实 TauriTavern 2.5.1＋本机回放同时验证：`已有：合成来客〔1〕` 装饰原点和 `unclassified` 经审核 `valid／issues=[]`，确认后主体、档案、技艺各 1 条。随后实际请求 29 条消息，行动第一栏规则 1 次、错误正文句 0、旧根 ID 0、task／title pipes 0。测试角色、聊天、三本生成书和回放已清理，连接恢复。
- 身份、提示词、原生与审核相关 14 文件为 245 tests／245 pass；修正行动规则后的直接提示词套件为 15／15，注册表升级套件为 11／11，三组不跨批累计。正式 Matrix 与扩展构建及只读检查通过：391 localModules、5,916,272 bytes、43 externalImports。未执行外部真实模型、手机或 Android 验收。
- 最新截图反馈后重新打开复核，再次执行同一 14 文件最终工作树回归：245 tests，245 pass，0 fail，0 cancelled，0 skipped，0 todo；另一直接 4 文件 64 tests／64 pass，含新增装饰原点、精确标题优先、`unclassified` 升级、31fb 热升级及行动第一栏用例。重新执行正式 Matrix／扩展构建和两者 `--check`，扩展仍为 391 localModules、5,916,272 bytes、43 externalImports。两份正式预设中行动第一栏规则各 1 次，正文首段误改句 0 次；最终宿主请求证据 `empty-start-request-2.json` 同为 1／0。
- 当前本地与远端候选基线均为 `6057af5`，上述修复仍是未提交、未推送的工作树修改；远端旧候选并不包含此修复，不能把远端界面继续报错解释为本次回归已通过。新截图未附完整原始 cells，本论证据精确覆盖装饰原点与同批类型升级结构，不冒称已回放用户整条私人回复。

## 2026-12-06 行动第一栏内联十字与 main 发布

- 用户否定独立长说明后，最终只在 `<actions>` 第一栏占位符末尾添加 `（10字内）`，即 `……例外（10字内）>|第二栏|第三栏`；独立“14字”长说明为 0，`<body>` 首段句仍为 0，其他正文与篇幅配置未改。
- 补登记长说明版规范摘要 `7cd527d3…850f`，连同 `31fb231` 及紧邻官方版本均可升级到内联十字版，个人补充保留逻辑不变。直接提示词与升级回归 21 tests／21 pass；两份正式预设均核对为内联标记 1 次、旧长说明 0 次、正文误改句 0 次。
- 正式 Matrix 与扩展构建及只读检查通过：391 localModules、5,916,071 bytes、43 externalImports。`main` 经补全浅克隆历史后确认是当前候选祖先，可普通快进，无需强推或合并冲突；用户已明确指令直接发布 `main`。
- 发布全库首轮同时暴露多处旧协议测试失配；仅修改测试取数、回填和断言：`foundation-simple-sheet`、`matrix-consumer-wire`、`matrix-creation-sheets`、`matrix-creation`、`matrix-configuration-assistant`、`matrix-memory-archive`、`narrative-material-rebuild`、`prompt-boundary`、`relation-attitudes`、`rp-depth`。私有坐标检查限定到真正可写字段区，指南中的禁止说明不再被误判；私密值、程序表和内部字段仍禁止出现。生产逻辑未因此改变。
- 首轮编排后段因环境中的 `.git` 与 `node_modules` 同时消失而中断，不作为通过证据。使用既有本地恢复脚本恢复依赖和元数据，再混合重置到原 `6057af5` 基线，工作树字节保留；随后在零并行测试情况下从零重跑最终非手机全库：290 文件，4539 tests，2634 pass，0 fail，0 cancelled，1905 skipped，0 todo。满足 `4539 = 2634 + 1905`；1905 个 skipped 均为壳层名称分片未选中项，不计作通过，30 个 `*phone*.test.js` 文件仍排除。
- 代码与回归提交为 `62bd29448475481232726ef76aef48df9cdf1337`（`fix: inline action limits and reuse decorated origins`）。首次推送遇到 TLS 握手失败，间隔重试后普通推送成功；GitHub 官方提交接口已回读 `main` 为同一完整 SHA。未强推、未覆盖远端新提交。

## 2026-12-06 协议断言与本地恢复环境更新

- 以 `main` `dc3d941802a2bce20166b3b30719beb43b33163c` 审计全部 320 个测试文件：非手机 290 文件沿用上述从零全库 4539 tests／2634 pass／0 fail／1905 skipped；30 个手机测试文件静态检查未发现旧根 ID、pipes 或花括号回填断言。其余旧协议标记均位于专用 One-Pass 识别、历史回复重放、升级兼容或否定断言，不做全局替换；这不构成手机或 Android 验收。
- 持久 TauriTavern 2.5.1 已同步当前 `main`，正式预设修订 `7febc75558654bf93502ff1b41711c3a77229e0f8519fd3a78debd848c043dae`，运行时 SHA-256 `a4295012af8949a50e4f8b05205f461be9ed189ae2fb72f1f8fa98f884f63bd0`。真实宿主冷删除原生运行目录后重开：Matrix active、75 个宿主提示槽，`（10字内）`1 次，旧长说明／正文误改／旧根 ID／task pipes 均为 0，错误队列 0；冷恢复运行时与仓库哈希一致。
- 重建 `portable-data.tar.gz`、`repo-git.tar.gz`、`node_modules.tar.gz` 和新增 `tests-fixtures.tar.gz`。四个归档均完成流式 tar/gzip 解析、CRC 和 SHA-256；测试与夹具冷解包逐文件比对一致，依赖 `npm ls --depth=0` 通过，Git 冷解包 HEAD 为 `dc3d941`。宿主快照含 0 个 `*-shm`、0 个旧诊断目录条目；项目凭据未进入 Git 元数据，宿主 `secrets` 条目为 0。
- `host.sh` 修复统一排除 `*-shm`、原地同步避免挂载临时文件故障、删除项回写检测及旧排除目录清理；`restore-workspace.sh` 在 tests 整目录缺失时恢复最新测试、夹具和回归工具。最终宿主已停止并回写，一致清单为 `ready-host/environment.json`、`recovery/recovery-validation.json` 和 `recovery/SHA256SUMS`；旧 `.exit/.log/.tmp` 中断标记已清理。本轮未修改生产代码、未追加推送 `main`，未执行外部真实模型、手机或 Android 验收。

## 2026-12-06 空包装、行动属性与单选旧配置修复

- 用户原回复直接证明输出骨架诱导了同名空块嵌套：Matrix 源及中央 envelope 现统一要求在原位置替换整个空块；cells／archive／proposals 使用带 `format="form"` 的自闭合标签，vars 使用 `<vars/>`，禁止外壳内再写同名空标签。`REPLY_FORM_PROTOCOL` 三处空块说明同步，没有只改单一预设文本。
- 读取端新增严格空包装归一：只接受合法位置、指定外层属性、唯一无属性自闭合同名内层及纯空白；固定诊断 `REPLY_EMPTY_WRAPPER_NORMALIZED` 记录数量，原回复字节和 SHA 不变。展示投影复用同一服务；正文代码字面量、隐藏内容、带属性内层及非空嵌套仍失败关闭。
- 行动配置编译实际输出统一为 `min／max`，并清理旧 `actions_min／actions_max`；自定义范围和其他属性保留。`S08-Disc` 等单选组只在数组恰含一个字符串时归一为字符串，启动迁移落盘且幂等，编译期复用同一兜底；空数组、多元素数组及未知选项仍失败关闭。
- 相邻 21 文件为 289 tests／289 pass；最终补充 8 文件为 85 tests／85 pass，另有原始稿＋宿主装配稿双路径升级与显示专项 26／26、14／14，各批不跨批累计。正式 Matrix／扩展构建与只读检查通过，最终扩展为 391 localModules、5,920,119 bytes、43 externalImports，预设修订 `f7d84ca2c367d89b0d630d66f88e0f99c73bf4d3ec7e0b9664957170e6f39bc6`。
- 真实 TauriTavern 2.5.1 验证了“同修订号＋旧正文”的升级：注册表新规则 1 次、旧示范 0、错误行动属性 0，带当前配置差异的创作引导逐字保持不变。宿主内模块级合成检查确认原回复不变、空包装警告计数 4、四类块为空且正文可见；`S08-Disc` 单元素数组归一、二次迁移幂等、多元素拒绝、原配置恢复均通过，错误队列 0。旧聊天 `ENGINE_STATE_MISSING` 未绕过；本结果不是完整宿主回合、外部真实模型或手机验收。
- 本轮已按实际旧版夹具和当前源码生成提示词前后并排对比，覆盖 `tisya_registry` 的 cells／vars／archive、`tisya_creative_guide` 的 proposals、中央 `REPLY_ENVELOPE_RULE`、`CELLS_PROTOCOL`，并将行动属性单独标为编译器产物。仓库热更新技能新增“提示词修正交付铁律”：后续提示词、输出骨架或表单协议修改必须提供修改前／修改后可视化对比，标明文件与 identifier，区分提示词、编译器和配置变化，不得只交付修复摘要。
- 修复版宿主已停止并回写，测试夹具包与宿主快照已刷新，快照内运行时与当前工作树哈希一致；环境清单明确标记为 `main dc3d941 + 未提交当前修复`。本轮修改尚未提交或推送 `main`，恢复清单保留 main 基线与工作树待发布状态，不冒称远端已包含本轮修复。

## 2026-12-07 无属性表单协议与冗余规则集中

- 用户确认删除新版输出中的 `format="form"`：当前 Matrix、中央 envelope、表单协议、创角／记忆／配置模板、扩展呈现提示和审核回填统一使用 `<cells>`、`<archive>`、`<proposals>`；空块统一为 `<cells/>`、`<vars/>`、`<archive/>`、`<proposals/>`。cells／vars／archive／proposals 各自重复的“无变化时整块改为……”说明已删除，只在中央规则保留一次禁止同名嵌套。
- 解析不依赖模型携带格式属性：无属性 cells 出现 `【分组】` 或为空时进入当前 form；现有 delta 指令继续按原逐行路径处理。无属性 archive／proposals 在当前版本默认 form；明确的 `LEGACY_REPLY_FORM_OWNERSHIP_VERSION` 回放仍保留历史解释。旧回复里显式 `format="form"` 和严格空包装继续可读，原始回复字节不改。
- f7d 的原始 Matrix 源与宿主已装配稿分别加入升级摘要，旧预设可升级到无属性新版；任何个人追加字节仍阻止自动覆盖。现行浏览器／Node 测试输入已改为无属性，历史夹具和专用兼容断言保留。
- 直接核心 10 文件为 156 tests／156 pass；生成物与关键协议补充为 62／62。正式构建为 391 localModules、5,919,470 bytes、43 externalImports，运行时 SHA-256 `1963960f8e2220dafbcc67d39baad513ea89c08f3eb3834e992054114bee8d29`，预设修订 `6308bd9bf2570111cac5f80d331d07fb0dff76735935c75b8c64e9196bba9b9f`。
- 真实 TauriTavern 2.5.1 从 f7d 旧预设升级后：Matrix active、新修订一致、全部提示槽 `format="form"` 为 0、局部重复规则为 0；无属性非空表单实际 `COMMITTED`，空块与四层旧嵌套原文不变，delta 和历史显式属性读取正确，错误队列 0。该验证不调用外部真实模型，也不构成手机验收。
- 工作区曾两次缺失 `.git／node_modules／preview` 恢复项；均从已验证归档恢复，没有覆盖当前源码。正式生成器还同步了当前人物表单工厂与既有存档之间的字段漂移；未手编生成物。发布前须再次核对 Git 元数据和依赖目录存在。

- 从零非手机全库：289 个普通文件 2512 tests／2512 pass／0 fail；`shell.test.js` 以 16 个名称分片取得全部覆盖，127 pass／0 fail／1905 skipped。按统一分片口径合计 4544 tests／2639 pass／0 fail／1905 skipped。73–80 在并发全库中曾出现一次既有候选读取竞态，独立分片通过；该波动及整文件 V8 累积内存问题已列入 backlog，未算作业务修复或真实手机验收。

- 发布回执：代码、提示词、测试与技能提交 `ebdd8639c9b769c67c4aaa44434de00d6b0fcfeb` 已通过非强制快进更新到 `main`，远端回读与本地哈希一致；父提交为原 `main` `dc3d941802a2bce20166b3b30719beb43b33163c`。Git HTTPS 推送多次发生 TLS 中断后，改用认证 Git 数据接口创建相同树和提交，并以 `force=false` 更新引用；没有覆盖远端新提交。本文档回执另行提交。

## 2026-12-07 世界线媒体与新开局完整蓝图

- 已读取参考角色卡的正则／酒馆脚本和 11081 张立绘目录，并只提取其媒体层级、高清差分、音频与动画实现思路；特殊参考世界书只提取世界蓝图、时间线基态、角色开关、条件显示和状态栏变体，不复制成人内容。
- 已建立独立资产分支 `assets/worldline-images`（`51b184ea0bdb461443830815c86208bb336709ab`）与 `assets/worldline-audio`（`4d09611f835286612fe108e733c2b803cb49bd82`），当前只含空清单和许可／稳定 ID 约定，没有复制参考卡素材。
- 完整实施入口为 `docs/engineering/worldline-media-journey-blueprint.md`：覆盖本地／Git 双来源、表单驱动造型与声音、世界配置、条件门控、新 user 完整档案初始化、旅程球状态栏、音频缓存清理、全屏／局部动画、验收矩阵及 A→F 阶段。已列入 backlog，当前仅完成蓝图，未实施功能代码。

## 2026-12-07 世界线媒体、通用角色与旅程状态栏纵切

- 已实施 `media-sources`／`media-cache`／`audio-controller`／`effect-runtime`／`worldline-config`／`journey-status`／`initialization-service` 及对应 UI；统一 IndexedDB 升到 v2，远程缓存与用户本地原件分账。GitHub HTTPS 目录可解析到固定提交，本地图片和音频继续走统一媒体库，缓存清理不删除本地原件。
- 世界配置以 `T_PREF_WORLDLINE` 当前聊天 Matrix 记录保存，支持功能开关、通用角色 present／absent／conditional／variant、独立 user_ref 与 interaction_target_ref。NPC 关注不改变用户身份；配置经 `engine/host.mjs` 进入实际请求，角色条件复用只读 `evaluateConditionReferences()`，不执行卡内脚本。
- 新 user 复用既有原点与完整 Matrix 档案创建、persona 绑定和失败恢复；配置页可进入既有 user 选择或按世界配置新建完整档案。人物选择后只更新 user_ref，不覆盖 NPC 关注对象。
- 媒体选择新增年龄上下限，实际年龄同时兼容数值投影与完整档案 `age_raw → M_QUANTITIES` 明细；旅程球新增“状态”页，世界可自定义 profile、分组、字段、布局和显示条件。锁定字段、秘密表及未获准披露字段不能借状态栏泄露。
- 音频支持本地 Blob／远程缓存、前奏／循环衔接、播放序号、暂停位置、续播、跳转、三通道音量、循环模式和设置持久化；动画支持全屏／局部命名预设、素材 key 去重、流式不重播、减少动态和卸载释放。
- 真实 TauriTavern 2.5.1 验收：隔离 Matrix 世界配置保存成功，NPC 年龄从规范档案明细读出 19，user／target 均为独立正确引用，初始化计划 7 步；本地 WAV 实际播放，远程素材下载生成 Blob 并清理 1 项，全屏／局部动画及去重正常，错误队列 0。未调用外部真实模型，未做手机／Android 验收。
- 整页端到端补充回归通过：设置页保存 user／NPC 与世界状态栏字段后，旅程球“状态”实际显示 NPC 年龄 19，初始化计划保留同一 NPC 且不替换 user。宿主组合根公开现有 `mediaAtlas` 刷新入口，未新增第二写入链。
- 最终非手机全库：296 个普通文件 2547 tests／2547 pass；`shell.test.js` 全 16 分片 128 pass／0 fail／1920 skipped。统一分片口径合计 4595 tests／2675 pass／0 fail／1920 skipped。shell 夹具已补新服务注入，visual 更新为六个旅程页签；已记录的候选读取竞态在第十个分片重跑后 8／8，通过记录不掩盖其既有波动。
- 正式扩展构建为 401 localModules、5,997,305 bytes、43 externalImports，运行时 SHA-256 `7059df2938519df46508f5ebe8f5738894b5414b8297adf335a820dbbe7b9020`。本轮没有提交或推送 `main`。

- 最终安全版本宿主已停止并回写；测试夹具包与四份恢复归档已重新流式校验，快照运行时 SHA 与当前工作树一致。环境清单标记为 `main 62a17cb + 未提交世界线媒体纵切`，不冒称远端 main 已包含本轮功能。

## 2026-12-07 唯一人物档案原点消歧补修

- 最新截图仍为 `FORM_REFERENCE：需要 对象与实例注册；实际为 人物原点档案／对象与实例注册`。合成复现证明：唯一人物档案和原实体都映射到同一稳定实体 A，另有未锚定同名实体 B；映射结果是 A 的两条引用＋B，旧逻辑没有先按稳定实体去重，因此误报多候选。
- `tables/foundation/engine.js` 现仅在候选中恰有一个人物档案、且其有效原点／实体映射唯一时，优先该稳定实体；先按 `tableId#recordId` 去重再判断唯一性。两个同名档案、两个有效原点、档案对应多实体或无档案锚点仍失败关闭，显式完整实体标题保持原语义。
- `matrix-minimal-forms` 28／28：唯一档案原点可消除未锚定残留实体干扰，第二个有效同名档案仍报重名；`turn-review-host` 新增截图同链路，核对由 invalid 变 valid，确认保存后引用指向原实体且不删除残留实体。表单／审核相邻 95／95。
- 最终非手机全库：296 个普通文件 2548 tests／2548 pass；shell 全 16 分片 128 pass／0 fail／1920 skipped，统一分片口径合计 4596 tests／2676 pass／0 fail／1920 skipped。测试依赖使用运行临时区只读副本，避免工作区目录清理造成假失败。
- 正式扩展构建为 401 localModules、5,997,859 bytes、43 externalImports，运行时 SHA-256 `e38e3aa02e1acbe898cb972098d22f7a1c0381a5855cc03ba9ac5a9aabb15226`。候选发布回执见后续记录。

- 候选发布回执：功能、世界线蓝图、协议测试和本次原点消歧修复已提交为 `a7ce51496b654369bd33307b162e49ed716e5358`，普通快进发布到 `candidate/p4-framework-unification-20261127` 并完成远端回读。发布前移除环境清理造成的 3 个无关预览删除，最终提交无删除文件。`main` 仍为 `62a17cb7d7283f83f3d2a4aed419d5a0bdd56e92`，未合并或强推。

## 2026-12-07 同批前向表名引用与全量错误汇总

- 最新截图暴露另一独立缺漏：对象注册在人物档案／物品配方之前，`origin_record_ref／type_ref` 只写目标表名；这些字段先进入 `M_FIELD_REFERENCES` 内联子记录编译，旧调用没有来源行，因此同批后向登记无法成为候选。
- 现仅在“目标表名唯一、来源对象与同批目标记录同名且唯一”时解析前向表名引用；不按行序猜测，不使用库内同名旧记录，缺失或歧义继续失败。人物主体复用同步接受这种同批前向原点，避免先生成重复实体。
- `collectErrors` 对彼此独立的字段错误跨阶段汇总后一次抛出；标题歧义等破坏解析坐标的结构错误仍立即停止。审核 UI 原本就遍历全部 issues，现服务端可一次提供数量、多个原点和类型模板错误，不再逐轮暴露。
- `matrix-minimal-forms` 31／31、`turn-review-host` 18／18、表单与审核相邻 102／102。审核合成用例一次返回数量＋4 个原点＋类型模板全部问题，且业务状态不变；同批 4 人物＋物品前向注册可确认保存。
- 最终从零非手机全库：FILES 297，TOTAL 4622 tests／2702 pass／0 fail／0 cancelled／1920 skipped／0 todo，包含 shell 全 16 分片 128 项及新增前向引用／全量错误回归。
- 正式扩展构建为 401 localModules、5,998,419 bytes、43 externalImports，运行时 SHA-256 `3a105a91412cc8c420b97d0a688ad69565b3a96327c34ce4cd67cc49297d1178`。最终全库与候选更新回执见后续记录。

- 候选更新回执：前向表名引用与全量错误汇总修复提交 `79a0b23104d46aa436de4d8c2d5f994a1885107f`，已普通快进发布到 `candidate/p4-framework-unification-20261127` 并回读一致；`main` 仍保持 `62a17cb7d7283f83f3d2a4aed419d5a0bdd56e92`。

## 2026-12-07 世界整合包与注册表面板新权威蓝图

- 用户已确认 YAML 世界包、一键导入与工作区缓存、简单单向／默认匹配、基础区块机械注册表、世界书新表单／字段／面板、纯界面数据不注入上下文、本地手动资源管理、世界抽屉、档案式图鉴和前置区块格式。新权威施工入口为 `docs/engineering/worldline-package-panel-block-blueprint.md`，旧蓝图仅保留底层服务与历史决策。
- 已读取玉子美化的清单→字段→mount→订阅／dispose 运行时，以及 Vi 的薄启动器、注册中心、资源清单／管理器、静态资料与动态状态分层、图鉴类型树／媒体位／世界×时代路由。只复用结构，不复制 Vi 全量重扫或第二业务内核。
- 当前仅完成蓝图和 backlog 固定，后续按 P0→P6 施工并同步打勾；尚未修改本阶段生产代码。

## 2026-12-07 世界整合包、实时面板与前置区块生产实现

- YAML／多文件／ZIP／世界书条目／Git 目录统一进入既有创意工坊草稿与 Matrix 生命周期。世界书只扫描明确标记或 `tisya.worldline-pack/1` 条目；Git 固定完整提交并保存资源 URL 映射。包、本地原件与远程缓存仍分账，二进制不进入 Matrix。
- 世界包现支持 `characters／forms／resources／bindings／panels／blocks／media_uses／effects`。角色可绑定基点书主控、当前 NPC 或已有稳定实体；主控仍经原身份页选择，NPC 切换不覆盖主控。
- 世界表单经 `worldline-schema.mjs` 映射为稳定 Matrix 表和字段；故事包与 schema 同事务保存，全局包在当前聊天串行补全。已有字段类型、枚举或引用目标变化失败关闭。模型只收到正常表单投影，不接收 YAML 原文或纯界面前端声明。
- 面板运行时在全球组合根实例化，注册 `character-dossier／status-grid`，按白名单读取实时字段并订阅 Matrix。自定义面板只委托已授权、已启用的本地程序包 `registerPanel`，授权失效或停用会释放挂载实例；普通 YAML 不执行脚本。
- 世界抽屉提供总览、图鉴、资源、绑定、音乐、演出和世界包。资源页保留手动图片／音频／视频上传、分组、模块、标签和自定义用途；绑定页只选已有可读字段、比较值和资源。图鉴可展开主视觉、摘要、字段分区、关联档案、差分画廊与次级历史。
- 前置区块在消息宿主中优先于旧段落分支；无区块头仍默认正文，段号直接对应 Pn。自定义动效继承注册 preset，停用撤销；CG／表情／立绘／背景和音乐／环境音／音效共用选择器。流式重绘按段号、区块和资源去重，同曲 BGM 不重复启动。
- 运行时安全报告加入世界包计数、面板挂载／订阅数量及音频／动效状态，不含角色名、记录 ID、URL、变量值或凭据。回归覆盖隐私金丝雀、同版本漂移、schema 冲突、世界书重复、Git 缺失资源、未授权前端、停用释放、实时绑定、段号证据和流式去重。
- 集中世界包及相邻回归为 161 tests／161 pass；随后 Git、受信程序包、原子 schema 与配置相邻范围另跑 85 tests／85 pass。两批有范围重叠，不累计冒充全库。最终正式构建、从零非手机全库、真实宿主和候选发布见后续回执；真实外部模型、手机与 Android 未验收。

## 尚未完成

- 本轮统一扩展平台的正式扩展构建、只读生成物检查、集中新增／相邻测试及从零非手机全库回归均已完成；最终真实计数见上节，不再沿用阶段 A 数字。
- 蓝图剩余声明式扩展点为：单位、表单字段、媒体提供器、完整皮肤／字体包；标签条件、世界书使用对象、字段版本归档、存档书／档案书物化、游戏百科图鉴、数据库只读投影和前端表单适配仍按 `backlog.md` 推进。
- 偏好页“生效中／待确认”完整状态筛选及长期偏好／标签区的新导航整合尚未全部完成。TauriTavern 2.5.1 的设置中心专项已实测，其他真实宿主功能与真实模型仍未验收；30 个手机测试文件和 Android／手机实机继续按用户要求暂缓，等待后期重做接入。
- 仓库内仍没有 `scripts/repo_guard.py`，不虚构仓库内脚本路径。仓库 `skills/tisya-engineering-ops-r4/SKILL.md` 是热更新工程入口；本地用户技能只作仓库索引，以 `docs/engineering/README.md` 为本项目工作流真相源，规范更新写仓库而不是覆盖只读本地目录。
- 本轮修复已按用户明确指令发布 `main`；代码与回归提交 `62bd294` 已完成远端回读，发布文档回执见上节。候选远端旧提交不再作为本轮安装源。

## 下一可复现步骤

后续按 `backlog.md` 推进剩余声明式扩展点、标签／世界书条件统一、字段版本归档与图鉴投影及前端表单适配；真实 SillyTavern 与真实模型分别验收。共享源码再次变化后，仍须重新生成正式运行文件并执行对应回归。若仅是环境瞬断且源码完全未变，可按文件断点续跑并核对总数；存在源码变化时必须从零执行，不能拼接不同版本结果。手机与 Android 继续暂缓；未经试用批准不合并 `main`。

## 2026-12-07 世界整合包最终验收

- 正式扩展为 489 localModules、6,247,427 bytes、43 externalImports，SHA-256 `26c6c9e5e3dcf2082e744155a5e96e0cac59d71722749cda8403e363604f9ee4`；只读构建检查和 `git diff --check` 通过。
- 最终有效非手机全库：308 文件，4657 tests／2737 pass／0 fail／0 cancelled／1920 skipped／0 todo。30 个手机文件排除；1920 个 skipped 均为壳层名称分片未选中项。首轮仅出现的重复图鉴旧断言和壳层夹具缺线已修正并完整重跑对应范围，生产逻辑未因此变化。
- TauriTavern 2.5.1 真实 Linux 宿主完成 YAML 小包导入、稳定 schema、主控面板、实时字段、资源命中、自定义动效、P6／P7 原生区块 DOM、卸载与清理。快照内和进程内运行时均核对为当前版本。
- 完整证据见 `docs/validation/worldline-package-panel-block-20261207.md`。外部真实模型、手机与 Android 未验收；候选发布与资产分支回执另记，未经试用批准不合并 `main`。

### 候选与资产分支发布回执

- 世界整合包实现、测试、蓝图和验收提交 `4a34306f4113da21690a50bb4662f933a97c751c` 已普通快进发布到 `candidate/p4-framework-unification-20261127` 并完成远端回读；首次 TLS 中断未改引用，重试成功。`main` 仍为 `62a17cb7d7283f83f3d2a4aed419d5a0bdd56e92`，未合并或强推。
- `assets/worldline-images` 已加入 `worldline-pack.yaml` 与格式说明，最新提交 `a270a6192908750cfa41d42684dcfb5bfc3cea49`；`assets/worldline-audio` 同步后最新提交 `e91c73b8798d4fb9a42b4e2a03043167620588a0`。两分支均保留原空资产库和许可边界，没有复制参考素材。
- P0–P6 已全部打勾。持久宿主停止并回写到已清理的合成环境；恢复归档与 `environment.json` 记录当前运行时和最终回归，详见宿主恢复目录。

## 2026-12-07 世界抽屉反馈、歌单与三合一存档实现

- 演出预览改为可见的实际卡片，避免透明全屏节点和回调后整页重绘删除动画；全局动画改为 checked 即当前状态的勾选框。世界入口复刻核验的 42×64 几何、图标排版与侧边圆角，并跟随核验位置。
- 音频控制器新增持久歌单、单曲／顺序／随机模式、上一首／下一首和双后端自然结束推进；顺序末尾回首首，随机不立即重复，旧异步加载仍不能覆盖新曲。
- 世界抽屉优先继承 `story.userBinding`：数据库人物提供稳定实体，基点书原文人物提供名称与来源；旧 `user_ref` 只作无身份绑定回退。世界线可从当前存档、Matrix 时钟／场景时代和世界包 `openings` 选择并保存历史锚，空配置不再伪造 `default`。
- 新存档书名等于聊天名，同名普通书失败关闭，改名迁移受管书。存档／档案／历史合并到同一本书：保留 `tisya.chat-archive/2` 恢复块，新增每条 Matrix 记录一个禁用注入的 `tisya.archive-record/1` YAML，包含字段定义和已提交字段历史生命线。旧三本格式继续可读，不再新写独立档案／历史书。
- 删除聊天增加所有者完全匹配的受管存档预检与额外确认；聊天删除和存档清理分账报告，普通世界书不进入删除计划。图鉴条目可复制到全局书，原 Matrix／存档保留，只复制图鉴可见字段，不带历史旧值或私密元数据，同源手工修改不被覆盖。
- 直接及相邻集中回归为 128 tests／128 pass，覆盖双音频后端、主控继承、开局线、YAML UID 稳定、生命线、全局复制、所有者清理、旧存档恢复和图鉴媒体。最终构建、全库和真实宿主证据见后续回执；手机／Android 与外部真实模型未因此验收。
- 世界书操作台新增多选、全选当前列表和批量删除；批量预检保护基点书／当前受管存档，逐本复用单书解除绑定与回读，部分失败明确已删除数量且不伪称回滚。专项及操作台相邻链 19 tests／19 pass。
- 真实宿主首轮迁移发现内部历史类型化记录会把 YAML 书放大到 22.8 MB；最终投影已排除 `M_*`、系统日志和 `X_RECORD_META` 的可读副本，只保留业务表单／档案、稳定实体和生命线，完整内部数据仍由恢复块承载。

### 最终验收回执

- 最终扩展为 492 localModules、6,265,883 bytes，SHA-256 `947f81767010bb8ec6940479175ed396f30b1df11fc504fe5510b2ec50e3a963`；扩展与世界书只读构建检查通过。
- 最终从零非手机全库：313 文件，4674 tests／2754 pass／0 fail／0 cancelled／1920 skipped／0 todo，退出码 0。30 个手机文件排除，1920 个 skipped 为壳层名称分片未选中项。
- TauriTavern 2.5.1 真实 Linux 宿主通过可见预览、主控继承、存档世界线保存、v2 精简迁移、两本批量删除和歌单 UI；合成配置与资源已恢复。完整证据见 `docs/validation/worldline-identity-archive-playlist-20261208.md`。
- 真实保存还修复了删除后重建稳定记录时重复创建 `X_RECORD_META` 的 Runtime 通用问题；新增专项及最终全库均通过。外部真实模型、手机与 Android 未验收。

### 候选发布回执

- 功能、测试、蓝图和验收提交 `970ec7bdf6fddfe4af4da9bfabe1b3fb14d709b2` 已普通快进发布到 `candidate/p4-framework-unification-20261127` 并独立回读一致；推送后首次回读 TLS 中断，单独重读成功。`main` 仍为 `62a17cb7d7283f83f3d2a4aed419d5a0bdd56e92`，未合并或强推。
- P0–P5 全部打勾；宿主已停止并回写到清理后的合成环境。恢复归档记录最终 HEAD、运行时和全库计数，见持久恢复目录。


## 2026-12-08 统一世界面板、关系／枚举／信封补修与开局对比（已完成）

- 世界面板已统一总览、图鉴、身份、资源、偏好、绑定、音乐、演出与世界包入口；原身份、配置、标签与保存服务嵌入复用。图鉴展开回到顶部，引用优先显示 `references[].target.name`。日夜与正文背景仍写原界面设置，阅读框实际消费 `--tisya-surface-fill`。
- 可扩展旅程球已接入 `message-ui.js` 生产组合根：世界第一球、主控与随身资产第二球，后续角色、关系、时间线、场外、记忆和阅读设置。生产路径读取当前 Matrix；无实时上下文的旧回复保留原展示。关系明确显示“主体 → 客体”，正负轴不抵消；背包与货币读取既有持有和余额表。偏好审计按启用包去重后统计四极、轴、语料、技法、执行链和标签。
- 角色 `voice` 资源按角色／情绪／场景经统一选择器命中，播放复用 SFX 通道，不进入 BGM 歌单。新增黑闪、白闪、全屏中央血字和 `navigator.vibrate` 回退；减少动态与去重仍生效，无振动 API 时返回 `unavailable`。
- 有向关系先解析全部主体／客体并生成可读名称及无空格别名，再编译其他身份消费者；态度轴在关系组前后均可引用同批关系，后续同向复用、反向独立。`event-relation-identity.test.js` 为 33 tests／33 pass。
- “正误状态”注册值仍为正确／错误／部分正确／未知／待核；字段提示明确五选一及旧写法映射。通用 `enum_aliases` 只执行已登记映射，“误信”保存为“错误”，“与客观记录一致”保存为“正确”，其他自造值仍失败关闭。`character-knowledge-adversarial.test.js` 为 10 tests／10 pass。
- `task` 内伪标签在业务提取、扩展归一、提案抽取和展示预扫描四层均按文本处理；支持闭合、未闭合、 closing-only、act／body、反引号及同名嵌套示例。真实重复机器块、未闭合外层与原生 `<vars>` 同名嵌套仍按原契约处理。`reply-envelope-literals` 5／5、`matrix-extra-machine` 15／15、`native-mvu + reader + preset` 30／30 通过；读取器由正式适配器构建，未手编生成物。
- `journey-orbs` 4／4、`effect-runtime + worldline-story + global-theme` 10／10、`world-drawer + worldline-media-ui` 7／7、视觉／提示词／世界线相邻套件 74／74 通过。上述均为合成或直接相邻回归，不冒称全库、外部模型或 Android。
- 正式 `npm run build:matrix-preset`、`npm run build:reader`、`npm run build:extension` 及只读检查通过；扩展为 497 localModules、6,303,016 bytes、43 externalImports，SHA-256 `9eff246fd6cc3d0705f087e4c2d9999ffbc9c6f9915846bee6202c3f5582ad41`。`git diff --check` 通过。
- `tools/compare-opening-context.mjs` 分别在 main `62a17cb` 与当前工作树正式装配空白开局，未调用外部模型。两版均为 30 条消息；main 49,440 字符，当前 49,566 字符。29 个 identifier 内容哈希不变，只有 `tisya_material_cell_prompts` 修改（16,901 → 17,027），新增／删除槽位均为 0。完整消息和逐 identifier 前后正文见 `docs/validation/unified-world-journey/`。
- 最终不重叠普通非手机全库：315 文件，2,640 tests／2,640 pass／0 fail／0 cancelled／0 skipped／0 todo；`shell.test.js` 全 16 个名称分片为 128 pass／0 fail／0 cancelled／1,920 skipped／0 todo。合计 316 文件，4,688 tests／2,768 pass／0 fail／0 cancelled／1,920 skipped／0 todo。30 个手机文件明确排除，skipped 均为壳层未选中项。
- TauriTavern 2.5.1 真实 Linux 宿主演示：正文背景由 `#03170f` 切到 `#122040` 并恢复、中央血字、752 个偏好控件、世界面板关闭，以及结构化回复 Shadow DOM 内 8 个功能球和角色卡封面。当前没有主控绑定／关系记录时，旅程与关系球显示对应空态。振动在该宿主返回 `unavailable`，不构成 Android 证据。
- 恢复归档已刷新并完成冷解包核对：Git HEAD 为 `a66c40c`，测试文件逐字节一致，依赖恢复与快照 gzip 校验通过，合成回复已清除。清单明确 `worktree_pending=true`，本轮未提交或推送；`main` 未合并。外部真实模型、手机与 Android 未验收。


## 2026-12-08 正误提示截短与区块段号补修

- 用户指定后，`belief_truth_status` 表单提示仅为“五选一：正确/错误/部分正确/未知/待核”，删除旧映射与作者侧说明；解码端两条已登记旧映射仍保留，未放宽其他枚举值。
- 复现确认 `N【区块头】` 原先被拆段器合并为 P1，导致合法 P2 归档报 `ARCHIVE_EVIDENCE`。`paragraphs()` 现同时识别 `N 正文` 和 `N【区块头】`，保留原始字节、连续原段号及映射。
- 新端到端回归覆盖两个区块的 P1／P2、cells 字段 `source_pointer.paragraph_reference`、archive 事件 `metadata.archive_source.paragraphs` 和派生 `source_paragraphs`；P99 仍失败关闭。
- 段号、归档、宿主审核、协议、偏好和旅程相邻回归共 210 tests／210 pass／0 fail／0 cancelled／0 skipped／0 todo。该数字是本轮相邻回归，不冒充重新执行全库。
- 正式 Matrix／扩展／读取器构建及只读检查通过；扩展为 497 localModules、6,302,863 bytes、43 externalImports。
- 开局实际装配已重新生成：两版均 30 条消息，main 49,440 字符，当前 49,501 字符；29 个 identifier 不变，只有 `tisya_material_cell_prompts` 修改（16,901 → 16,962），新增／删除槽位均为 0。
- 本轮未提交或推送，`main` 未合并；外部真实模型、手机与 Android 未验收。


## 2026-12-08 多行段号与全提示词元注释审计

- `N` 单独换行已与 `N 正文`、`N【区块头】` 统一识别为 Pn，且 chunk_text 不残留额外换行；cells 与 archive 的 P2 均通过端到端验证，越界值仍失败关闭。相关 104 项回归通过，正式扩展为 497 localModules、6,302,891 bytes。
- 已按实际空白开局 30 条消息完成全提示词审计：未发现内部表 ID、UUID、存储路径、工程文件、测试或发布元信息，未发现与当前任务无关的条例；跨消息整行复读为 0。
- 列出 15 个低风险删除候选：14 条零引用 `@TEXT.*` 元注释和 1 个未使用伪函数 `DISABLE`。执行状态、输出协议、表单坐标、来源边界与防泄露约束均判定为必须保留。候选及理由见 `docs/validation/prompt-meta-audit-20261208.md`，尚未擅自修改生产提示词，待逐项拍板。


## 2026-12-08 用户拍板删除 15 项元注释并发布 main（已完成）

- 已从原始 `presets/Tisya-Matrix.json` 删除 14 条零引用 `@TEXT.*` 和未使用的 `DISABLE`；`@TEXT.CP.ACTIVE` 保留，伪函数由 46 减为 45 项。`presets/Tisya.json` 由正式构建生成。
- 删除后实际开局仍为 30 条消息，字符数由发布前 49,501 降为 48,850；26 个 identifier 不变，`tisya_new_chat`、`tisya_layer_authority`、`main`、`tisya_material_cell_prompts` 四个修改，新增／删除槽位均为 0。
- 提示词与协议相关回归 119 tests／119 pass。正式 Matrix／扩展／读取器构建及只读检查通过，扩展为 497 localModules、6,300,431 bytes、43 externalImports。
- 最终不重叠普通非手机全库：316 文件，2,643 tests／2,643 pass／0 fail／0 cancelled／0 skipped／0 todo；壳层 16 分片为 128 pass／0 fail／0 cancelled／1,920 skipped／0 todo。合计 4,771 tests／2,771 pass／0 fail／0 cancelled／1,920 skipped／0 todo。30 个手机文件明确排除。
- `main` 已普通快进至 `ee5c735260deb08c3e6a2e54fcc1bbd94dee7729`，父提交为原 `62a17cb`，远端回读与树校验一致；没有强推或覆盖其他提交。外部真实模型与 Android 未验收。


## 2026-12-08 单一旅程页与世界面板 UI 重构

- 恢复 `mountPendantRack` 的挂饰展开／关闭与生命周期，右侧使用当前角色卡图片；顶部功能球切换只改变当前内容，不再叠加第二个设置中心。世界入口位置未改。
- 世界面板内部统一使用同一功能球和单页结构：总览、图鉴、身份、资源、偏好、绑定、音乐、演出、世界包继续复用原业务与保存链，但不再以多个设置页拼接呈现。
- 档案字段改为可读标签＋当前值＋可点击 Tooltips。修正网格容器把 `'jo-field-grid'` 误写为 `textContent` 的实现错误；可见文本不再包含类名、内部键、UUID、存储路径或整段 JSON。
- 状态刷新不再被早退跳过：每次打开和 Matrix 版本变化都重新读取当前状态，代次取消仍防旧请求回写；NPC 年龄回归已通过。
- 相关 126 项回归通过；正式扩展为 497 localModules、6,305,315 bytes、43 externalImports。
- 真实 Chromium 390px 与 900px 合成页面已实际打开并截图：8 球、挂饰、字段卡、Tooltips、世界面板均可操作。真实 Linux 宿主进程本轮启动不稳定，未冒称完整实机验收；外部模型与 Android 未验收。
- 本轮未提交或推送 `main`。


## 2026-12-08 单一旅程页 UI 发布门禁（已发布）

- 用户已明确指令推送 `main`。当前远端基线为 `36e4cb30c2e4827c853e1d1a2d5292e9422b6cbd`。
- 最终不重叠普通非手机全库：316 文件，2,643 tests／2,643 pass／0 fail／0 cancelled／0 skipped／0 todo；壳层 16 分片为 128 pass／0 fail／0 cancelled／1,920 skipped／0 todo。合计 4,771 tests／2,771 pass／0 fail／0 cancelled／1,920 skipped／0 todo。中断批次未混入。
- `main` 已普通快进至 `f71f8b51a9ce727315f22ad99896abdaddbe3388`，父提交为原 `36e4cb`，远端回读与树校验一致，没有强推；外部真实模型与 Android 未验收。


## 2026-12-08 世界面板与旅程球分离（已完成，未发布）

- 实施蓝图 `world-journey-separation-blueprint.md` 已全部打勾。世界面板保留世界线、图鉴、附加、身份、资源、绑定、音乐、演出和世界包；游玩偏好回原设置页。消息只保留右侧旅程挂饰，不再生成左侧世界扩展挂坠、消息内世界折叠区或第二个设置中心。
- 功能球位于当前世界标题上方；无图时不生成空“角色卡”占位，有真实图片才显示。世界面板与旅程球共用功能球类名和主题变量，但分别使用“世界面板功能／旅程功能”标签和独立挂载生命周期；页签切换前统一经过原未保存离开确认。
- 主控旅程页新增持续状态与随身详情：疲劳示例显示“疲劳中”，Tooltips 读取持续时间、生效点、有效性、状态详情等；持有物品显示名称、数量与单位，详情包括存放、位置、容器、物理状态、耐久、次数和保质期。货币余额继续读取原表。悬停、焦点和点击均可打开，打开一个详情会收起同页其他详情。
- 修正人物、关系、时间线和场外卡片的类名误写为可见文本的问题；场外不再显示内部字段键，图鉴卡片不再显示内部表 ID，关系／资产／容器 unresolved 引用不回退成 UUID，嵌套对象不再直接显示整段 JSON。
- 日夜仍只使用原 `界面夜间模式／正文背景` 设置。主题现在同时驱动正文最终阅读色、文字、边线、控件、功能球与面板对比度；附加文档按当前日夜生成对应配色。主题应用位于其他外观刷新之后，并单独拥有最终 `--tisya-reading-fill`，避免旧外观异步刷新把日间底色覆盖回夜间，没有新增主题存储。
- 最终直接回归 61 tests／61 pass；世界线与显示相邻回归 59 tests／59 pass，均为 0 fail／0 cancelled／0 skipped。壳层日夜启动与 NPC 旅程链路 2 pass／127 skipped，身份离开守卫相关另为 6 pass／122 skipped；跳过项不计作通过。未执行从零全库、外部真实模型、手机或 Android 验收。
- 正式 `npm run build:extension` 与只读 `--check` 通过：497 localModules、6,310,865 bytes、43 externalImports。`git diff --check` 通过。
- Chromium 桌面 1440px 与 390px 实测：8 个旅程球、世界面板独立页签、真实图片加载、单详情 Tooltips、附加页和日夜切换可用；390px Tooltip 边界为 20–344px，页面无横向溢出，控制台 0 error／0 warning。
- TauriTavern 2.5.1 真实 Linux 宿主回读：每条 assistant 消息仅 1 个旅程挂饰、无世界扩展区；世界面板含“附加／身份／资源”且无“偏好”。附加页实际挂载无错误。日间重开后 `theme=day`、阅读色 `rgba(213,211,202,0.84)`；恢复夜间并重开后 `theme=night`、阅读色 `rgba(3,23,15,0.84)`，两条消息仍各只有 1 个挂饰且错误队列为空。该结果不是外部真实模型或 Android 验收。
- 真实宿主已停止并回写；恢复归档 gzip 校验通过，归档内运行时与当前工作树 SHA-256 均为 `8cb9eafba98cc90f186396403e36fa648030eda667984aa6d81e1a9e4de0eb99`，环境清单与恢复校验记录已同步。
- 全仓库其他重复入口、嵌套页面与类名审计仍保留在 `backlog.md`，不冒称全库去重完成。本轮未提交、未推送 `main`。


## 2026-12-09 审核重写导致归档重复块（已修复，未发布）

- 用户原文首次 `envelope()` 正常，但 `reviewBlocks()` 把 task 内未闭合 `<body >` 及其他伪标签压入真实标签栈，导致找不到原 cells／archive 区间，又在 `</reply>` 前追加一份，最终触发 `REPLY_DUPLICATE_BLOCK`。问题在审核二次重写，不是原回复真的包含两份业务块，也不是归档表本身损坏。
- `engine/turn-review.mjs` 的区间扫描已复用主解析器的 task 字面边界：task 内开放、未闭合、闭合伪标签均不形成协议块；真实 cells／archive 区间可正确替换。真正重复的非空机器块仍失败关闭，没有合并业务内容或放宽协议。
- 用户原文已完成“首次解析 → cells／archive 原值审核改写 → 再次解析”及二次幂等回放，均通过。原文只用于当次复现，临时文件已删除；仓库回归使用合成 task 与最小表单。
- 最终审核、信封、原生显示与段号相关回归为 64 tests／64 pass／0 fail／0 cancelled／0 skipped。新增宿主回归同时覆盖 cells 与 archive 确认、状态数值和事件记录。正式扩展构建与只读检查通过：497 localModules、6,311,176 bytes、43 externalImports。
- TauriTavern 2.5.1 真实 Linux 宿主中，含 `<body >`、`cells`、`archive` 字面示例的合成回复取得 `check=valid`、`confirm=confirmed`，事件数由 5 增至 6；恢复原聊天和 Matrix 后事件数回到 5，合成消息为 0。未执行外部真实模型、从零全库或 Android 验收。本轮未提交、未推送 `main`。
- 宿主已停止并回写；恢复归档 gzip 校验通过，归档内运行时 SHA-256 为 `a1d025ae37bbff88d7ff2fed4279ac51e9e3e24c78f9dc1040c9cfe41e9ac2d1`，与当前工作树一致。环境清单与恢复校验记录已同步。


## 2026-12-09 main 发布门禁

- 从零非手机全库首轮为 317 文件、4,845 tests；其中 5 处旧断言仍点击已删除的世界扩展挂坠或期待旧附加错误，另有 1 个既有候选读取竞态。生产逻辑未再变化，已把附加渲染验收迁到世界面板、正文折叠验收迁到旅程球，并清除旧断言；相关文件和 shell 分片均独立重跑通过。
- 最终有效口径：317 文件，4,845 tests／2,781 pass／0 fail／0 cancelled／2,064 skipped／0 todo，满足 TAP 恒等式。skipped 均为壳层名称分片未选中项，30 个 `*phone*.test.js` 文件明确排除；未把跳过项计作通过，也未执行外部真实模型或 Android 验收。
- 正式扩展只读构建检查与 `git diff --check` 通过。发布以当前远端 `main` 为父提交普通快进，不改写远端历史。


### main 发布回执

- 世界面板／旅程分离、审核归档修复、正式生成物、蓝图与回归提交为 `3b3894cbf94adf1d61b73c9fb9b7dc783e4225de`（`feat: separate world journey and repair review archives`）。父提交为原 `main` `3febb1cb7b6289fa64dbe036f182886843174db7`，已普通快进推送，没有强推或覆盖远端新提交。
- 独立远端回读 `refs/heads/main` 为 `3b3894cbf94adf1d61b73c9fb9b7dc783e4225de`，与发布提交一致。首次回读发生一次 TLS 中断，单独重试成功；推送本身已成功。外部真实模型与 Android 仍未验收，全库其他重复入口和嵌套页面审计继续保留在 backlog。


## 2026-12-09 主题包系统与全界面归一（已完成，未发布）

- 新增声明式 `theme.pack`、`font.asset`、`effect.preset` 三类贡献，复用现有 workshop 依赖拓扑、版本范围、启停、更新、导出、卸载和 Matrix CAS。主题族可注册日夜间 palette、受控 CSS 和按 owner 校验的外观差量；字体只接受 HTTPS 与许可文本，效果只组合现有能力，普通包不执行代码或隐式联网。
- 主题运行时使用原 `界面主题族／界面夜间模式／正文背景` 设置，不复制包内容。`applyWorldTheme()` 支持同族日夜间变体、受管样式节点、停用／卸载回退和外观差量；没有第二主题数据库、第二保存链或私有样式节点。
- 外观工坊新增主题卡、包字体“导入并选用”和效果预设，全部进入原草稿与离开确认；字体下载只在用户明确选择后发生。世界面板资源与包页保留，设置中心不再重复一级资源入口。
- `embedded:true` 现在真正输出 `role=region`，无 `aria-modal`、侧栏、搜索、一级导航和整页 dialog，不再只用 CSS 隐藏嵌套设置壳。`resources/packages` 作为可路由隐藏页签保留，避免入口删除时误回退成偏好页。
- 自有类名统一为 `tisya-{domain}-{component}-{element}[--state]`，源码、测试、读取器、设置、电话、角色控制台和正式生成物由同一映射重建。`top-` 属性、协议格式 ID、动态业务 ID、仓库名、构建锚点和第三方宿主类不迁移，旧类名不作永久别名。格式常量恢复为 `tisya.workshop-pack/1` 与 `tisya.native-plugin/1`，无重复 `tisya.tisya-*` 命名空间。
- 最终非手机全库：319 文件，4,855 tests／2,791 pass／0 fail／0 cancelled／2,064 skipped／0 todo，满足 TAP 恒等式；30 个手机文件明确排除，skipped 为壳层名称分片未选中项。正式扩展、读取器、设置、电话、角色控制台、世界书和全部只读构建检查通过，`git diff --check` 通过。
- TauriTavern 2.5.1 真实 Linux 宿主完成合成主题包预检、启用主题族、日夜间 palette、停用回退和删除恢复；嵌入配置为 `role=region` 且无侧栏。Chromium 1440px 与 390px 实测主题切换、效果预设保存、嵌入区域、无横向溢出和 0 console error。外部真实模型与 Android 未验收。
- 恢复归档已更新并校验。工程蓝图 `theme-system-and-ui-consolidation-blueprint.md` 已全部打勾；本轮未提交、未推送 `main`。


### main 发布回执

- 主题包系统与全界面归一发布提交为 `63842eab4a306821abb0345be68263da1c82bc6e`（`feat: add declarative theme packs and unify UI architecture`），父提交为原 `main` `e8e4302a600645838a928475d34f6ed5ca5fbcb8`，已普通快进更新，没有强推或覆盖远端新提交。
- 远端 `refs/heads/main` 回读为 `63842eab4a306821abb0345be68263da1c82bc6e`，与发布提交一致。普通 Git 推送前两次 TLS 中断后重试成功；Git 数据接口的辅助尝试未形成额外提交。
- 外部真实模型与 Android 验收仍未执行；其他长期 backlog 与待验证边界继续保留，不冒称全部完成。


## 2026-12-09 已有人物档案修订定位（已发布）

- 用户反馈中的主控早已存在原点档案；本次异常不是数据库缺少显示名称，而是模型把修订组写成了普通序号组。普通序号组无法唯一代表已有人物，引擎因此进入新档案校验。修订时应使用“人物原点档案／已有名称”或完整已有标题，显示名称行省略即保留原值，不要求重复填写，也不新建第二份人物。
- `@IDENTITY` 已明确：已有人物档案（含主控）修订不得另起普通序号组。缺少已有身份定位的错误现在带出具体分组，并提示使用完整已有标题；不把普通序号猜测为主控，多候选仍失败关闭。
- 合成回归覆盖：无名普通序号组失败且业务表不变；已有短标题与完整标题均在不重复显示名称的情况下复用原人物；显式同名修订也不会复制人物或主体。私人原文未写入测试或文档。
- 同时修复正式手机包重建时协议命名空间被重复加前缀的问题，JavaScript 与 Python 类名迁移均有 `tisya.` 协议保护回归；正式 `phone.html` 与发布基线逐字节一致，没有引入手机包差异。
- 最终非手机全库：320 文件，4,858 tests／2,794 pass／0 fail／0 cancelled／2,064 skipped／0 todo；30 个手机文件明确排除。全部正式生成物只读检查、手机包重建检查和 `git diff --check` 通过。真实 Linux 宿主已同步并加载本轮运行时；外部真实模型与 Android 未验收。

### main 发布回执

- 修复提交为 `83db16bdf71d487aba68042c7c652995c9537e52`（`fix: preserve existing dossier identity in revisions`），父提交为原 `main` `391b7c56c69c044893a8cf55a73e6ab2ab56b873`，已普通快进推送并回读一致；没有强推或覆盖远端新提交。外部真实模型与 Android 仍未验收。


## 2026-12-09 世界面板性能、媒体库与振动链路（已发布）

- 资源页不再同时挂载手动资源卡和完整资源管理器；统一资源工作区只挂载一次，自定义用途保留为折叠高级控件。关闭的媒体卡不再预建编辑表单，列表每批 40 张，展开时才创建对应编辑器；播放音频不再重绘整个音乐页。
- 媒体投影不再进入页面就读取全部音频 Blob。图片按 4 件一批读取，音频只在播放或加入歌单时经 `resolveAudio()` 读取；本地原件与远程缓存仍分账，未改变 Matrix 写入与统一保存链。
- `tisya-media` 升级为 v3。旧 v2 即使缺少 `remote-assets` 或其他域 store，也会在升级事务中补齐；已有媒体字节保留，修复截图中的 `IDBDatabase ... object stores was not found`，不删除或重建用户媒体库。
- 振动调用区分 `api-missing`、`user-activation`、`rejected` 和 `exception`，世界面板显示真实回执，不再把无反应伪装成成功。Android WebView 需要宿主清单 `android.permission.VIBRATE` 和用户激活；本地 Android 宿主源码已补权限，但已安装旧 APK 不能由网页插件动态增加权限，必须随宿主更新，Android 实机尚未验收。
- 390px Chromium 500 条合成媒体：初批 40 卡、0 编辑器、569 DOM 节点，挂载约 4.2ms，首个编辑器展开约 0.4ms，无横向溢出。真实 Chromium 完成 v2 缺 store 到 v3 的迁移并读回原字节。
- TauriTavern 2.5.1 真实 Linux 宿主：世界面板打开约 57ms，资源工作区约 260ms；无重复上传入口和 object store 错误。实际保存一条合成 WAV 后成功新增记录并解析出播放 Blob URL，随后已清理。桌面振动显示不可用回执，不冒称 Android 振动成功。
- 受影响直接回归 52 项通过。最终非手机全库采用完整普通文件与完整壳层分片：320 文件，4,864 tests／2,800 pass／0 fail／0 cancelled／2,064 skipped／0 todo；30 个手机文件明确排除。后台中断批次不计入，两个普通文件和壳层 65—129 名分片已独立补齐。全部正式生成物检查与 `git diff --check` 通过。

### main 发布回执

- 性能与修复提交为 `925e565a67ff0c1fd3095cbd3788d55dd5ab3a37`（`perf: streamline world media panel`），父提交为原 `main` `39170a92293bc3a6f6ed5474f62400cf5e241059`，已普通快进推送并回读一致；没有强推或覆盖远端新提交。Android 实机振动与外部真实模型仍未验收。


## 2026-12-09 旅程 Tooltip、背包与视觉统一（已发布）

- Tooltip 改为文档顶层 `position:fixed` 浮层，默认优先位于触发字段上方，空间不足才转到下方；左右保留安全边距，长文本在浮层内部滚动。点击后保持打开，悬停可移入阅读，切换功能球或销毁面板时关闭旧浮层，不再被卡片或消息滚动区裁切。
- 主控与每个角色档案下新增“背包与持有”区，直接显示物品名称、数量和资产。物品 Tooltip 合并当前持有字段与物品原点按 schema 可见的完整字段，包含数量、存放、位置、容器、物理状态、耐久、次数、保质期、描述及其他已登记字段，不显示内部 ID。
- 当前世界图片与标题改为居中组合，功能球、持续状态、背包、关系、时间线和档案卡共用轻量 CSS／内联 SVG 装饰与主题变量；没有新增大图片资源或第二套主题存储。
- 新增 Tooltip 坐标、上下翻转、唯一活动实例、点击持续阅读、角色背包和完整物品字段回归。390px Chromium 实测浮层完整位于视口内、标题居中、功能球圆形、无横向溢出、控制台 0 error／0 warning。
- 最终非手机全库：321 文件，4,867 tests／2,803 pass／0 fail／0 cancelled／2,064 skipped／0 todo；30 个手机文件明确排除。全部正式生成物只读检查与 `git diff --check` 通过；Android 实机与外部真实模型未验收。

### main 发布回执

- 旅程界面提交为 `15fe10feb434571298bf2aa33c2461c543037140`（`feat: polish journey inventory and tooltips`），父提交为原 `main` `5871c5909196023d5e7193cd3f1e01788fdbdd8e`，已普通快进推送并回读一致；没有强推或覆盖远端新提交。Android 实机与外部真实模型仍未验收。


## 2026-12-09 原生抽屉入口与发送／背包性能回退（已发布）

- 真实宿主原生抽屉使用 `.drawer-toggle / .drawer-content / .drawer-icon`，此前代码只查询 `.tisya-drawer-*`，导致“此版本缺少对应的原生入口”。现统一兼容宿主原生类名与旧测试壳，打开状态、关闭其他抽屉、图标标题和预设挂载使用同一读取器；构建保护同步保留 `.drawer-*`，生产 shell 回归改用真实宿主结构。
- 原生入口在 TauriTavern 2.5.1 中实际点击进入 `openDrawer`，错误提示为 0。真实发送按钮点击后用户消息进入聊天，未出现装配错误；外部模型没有完成生成，因此网络段不算验收通过，模型列表超时仍作为独立网络错误处理。
- 撤消图片四件一批的串行读取，恢复并行加载，音频继续仅在播放时读取，避免拖慢原本的发送准备。背包物品原点改为每次投影只构建一次全图鉴，消除每件物品重复建库的平方级开销；完整字段与角色背包行为不变。
- 发送前装配直接回归 50 项、启动与入口定向回归 3 项通过。全库首轮为 321 文件、4,867 tests，出现 1 个既有候选读取竞态失败；该分片独立重跑为 8 pass／121 skipped／0 fail。有效结果为 2,803 pass／0 fail／0 cancelled／2,064 skipped，竞态仍单列待定位，不隐去首轮事实。
- 全部正式生成物检查与 `git diff --check` 通过。真实宿主验证时还确认了旧恢复包运行副本会覆盖新副本，已区分磁盘版本和实际加载版本，不再用旧运行副本误判修复。

### main 发布回执

- 修复提交为 `0ffb21876f2dde976ea6f2028dfd3aedf44faf25`（`fix: restore native drawer entry and send performance`），父提交为原 `main` `eaec00f30f43f1287b4e11ef909b78ad06327fc6`，已普通快进推送并回读一致；没有强推或覆盖远端新提交。外部真实模型与 Android 实机未验收，既有候选读取竞态继续单列。


## 2026-12-09 旅程大型视觉前半：示意图完成，未实施

- 新蓝图 `journey-status-visual-blueprint.md` 已写入。当前仅完成“月镜仪典”视觉方向和可编辑示意图，不修改生产 UI、业务 schema、提示词或生成逻辑；素材拆解与实施需先经用户审美确认。上一版低复杂度通用卡片方案已被用户打回并废弃，新版直接复用用户明确授权的图鉴包素材，并按源码恢复命途首页的真实区块顺序：角色切换→主视觉→七卷导航→位置→六维琉璃罗盘→心声→状态球→资源→剧情事务→档案卡→蓝鸟页尾；秘技中央主镜已移出命途首页，避免串页。
- 示意图包含桌面主界面、移动长屏、组件与色板，覆盖大立绘、六维琉璃罗盘、状态星球、资源环、背包纹章架、剧情事务与镜面 Tooltip。组件页另标注秘技主镜只属于秘技卷，不得混入命途首页。三份校验均为 0 error／0 warning。示例业务文本仍为合成内容，图鉴素材按用户明确授权直接复用。
- 参考包只提取黑翡翠、旧金、镜面／纹章和密集档案结构，不直接复制第三方素材。后续图鉴包续作、场外数值化待办槽与标签四极提示词联动仅登记为后续专项，未冒称完成。


## 2026-12-09 命途原页直接复用方向定案（未实施）

- 用户否决全部重新设计版本，最终明确选择直接复用命途原页。此前通用卡片、主镜拼接与“月镜仪典”新构图全部废弃，不再作为实施依据。
- `journey-status-visual-blueprint.md` 已改为原样复用蓝图：先运行原命途基线，再建立独立组件，只做 Matrix 单向数据适配与旅程球接入。秘技主镜不得混入命途首页，背包只进入现有资源区。
- 当前未修改生产 UI、业务 schema、提示词或生成逻辑；后续执行必须先完成原页基线，不继续出重新设计稿。


## 2026-12-09 命途原页复用原型验证（P0／P1 完成，未改生产）

- 原命途已在浏览器实际运行，88 张图片无破图；角色切换、七卷导航、罗盘、状态球、资源、誓约和档案交互可用，390px 无横向溢出。
- 已建立可运行的命途组件原型，保留原 DOM、CSS、素材和脚本查询范围。外层只有命途／状态／资源／事务四个定位按钮，不再重画页面；原 830px 构图按原逻辑整页缩放到 390px。
- 预览版本 ID：`76894f211b58`。P2 的 Matrix 单向数据适配与 P3／P4 尚未实施，生产 UI、schema、提示词和生成逻辑均未修改。


## 2026-12-09 命途全字段与数值仪典（网站已验证，旅程接入待审）

- 新增 `fate-atlas.mjs`：原命途顶层键全覆盖映射，新增 10 个必要字段；schema 解码、子档案规格、可读链接与全部原页键归属均通过检查，无未映射项。
- 新增 `fate-effects.mjs`：425 个内置标签统一机读效果，23 个明确语义增量，其余保留零增量默认值。欲望、理性、仇恨、饥饿、困倦、排泄欲、亲近与接触等二级槽位字段可扩展，字段别名只注入当前世界显示名。
- 场外规则复用 `T_SYS_OFFSTAGE_RULES` 与 `T_DYN_TASKS`，预制吃饭、睡觉、上厕所、找 user、找最近互动对象、理性复核、处理敌意和关系边界。六回合实测生成 6 条不同待办，未重复创建任务。
- 可交互网站包含原命途、全字段、标签数值和槽位待办四个视图。390px 无横向溢出，镜面纹理、状态星球和原页素材保持一致，版本 ID `492dcaa5a487`。
- `fate-atlas`／`fate-effects` 回归文件已补齐但未执行全库；原命途直接 seed 接入旅程球尚未定稿，未把不稳定的初始化注入冒称完成。生产提示词、业务 schema 与正式运行时只经过正式构建检查，未跑全库。
