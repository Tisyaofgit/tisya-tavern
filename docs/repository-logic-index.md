# 缇斯亚仓库逻辑框架索引

更新日期：2026-11-27
主蓝图：`docs/user-preference-experience-blueprint.md`

本索引用于接续定位，不代表各层均已完成真实环境验收。

## 主请求与预设

- 预设源：`presets/Tisya-Matrix.json`
- 主预设生成物：`presets/Tisya.json`（只由 `npm run build:matrix-preset` 生成）
- 预设编译：`engine/config.mjs`
- 请求分层：`engine/prompt-layers.mjs`、`engine/request-layers.mjs`
- 输入路由：`engine/narrative-source-policy.mjs`
- 动态材料：`engine/materials.mjs`
- 生产宿主：`engine/host.mjs`、`index.js`
- 专用任务：`tables/prompts.js`、`tables/modes.js`、`tables/task-profiles.js`

当前有效预设的关键条目：

- `tisya_task_start`：输入分流、资料槽、认知权限。
- `tisya_creative_guide`：当前实际的创作判断／思维导引。
- `tisya_registry`：唯一输出骨架。
- `tisya_material_cell_prompts`：动态表单协议和字段模板。
- `tisya_flow_gate`／`tisya_think_commit`／`tisya_prepare_trigger`：交付门禁。

## 主回复与表单

- 块所有权：`engine/reply-form-ownership.mjs`
- 主回复接受：`engine/reply.mjs`
- 公共显示解析：`reader-core.js`、`reader.js`
- 表单编译：`tables/foundation/engine.js`
  - `prepareMatrixSheets()`
  - `acceptMatrixSheets()`
  - `applyMatrixChanges()`
- 提案审核：`engine/main-proposals.mjs`
- 运行时事务：`engine/runtime.mjs`
- 表格服务：`tables/service.js`、`tables/foundation-service.js`

三个机器记录块：

- `cells`：当前对象、实时状态、业务变化和新对象档案。
- `archive`：故事内历史、事实、认知、关系来历、线索和正文证据。
- `proposals`：偏好、标签、坐标、语料、技法、执行链等待确认候选；通用知识提案仍是待设计目标，不是现有能力。

## 偏好与标签

- 偏好编译：`engine/preferences.mjs`
- 偏好选项：`engine/preference-options.json`
- 编辑记录：`engine/preference-editor.mjs`
- 偏好页面：`engine/preferences-ui.mjs`、`engine/user-preferences-ui.mjs`
- 标签系统：`engine/tag-system.mjs`
- 标签目录：`engine/tag-catalog.mjs`、`engine/tags.mjs`
- 扩展包：`engine/preference-packages.mjs`
- 偏好专项重绘：既有 `preferenceAnalysis` 任务。

## 历史、对象与派生投影

- 历史分层：`engine/history-layers.mjs`
- 叙事召回：`engine/narrative-recall.mjs`
- 对象档案：`engine/object-archive.mjs`
- 归档路由：`ARCHIVE_ROUTES`、`ARCHIVE_TABLE_IDS`
- 新对象与当前状态：`CELLS_BOOTSTRAP_TABLE_IDS` 及 Matrix 当前状态表
- 最终投影缓存：`engine/final-projection-cache.mjs`

Matrix bundle 是唯一业务真相。历史、图鉴、时间轴、UI 显示和最终投影均为来源或派生职责，不得另建平行真相。

## UI 与组合根

- 唯一配置组合：`engine/ui.mjs`
  - `matrixConfigurationService()`
  - `mountMatrixConfiguration()`
- 生产装配：`index.js`
- 浏览器夹具：`tests/browser-preferences-ui.mjs`
- 偏好样式：`engine/preference-styles.mjs`

生产和测试必须复用同一组合函数，不得分别补服务造成假通过。

## 存储与事务

- 控制器：`engine/controller.mjs`
- IndexedDB 统一框架：`engine/idb-framework.mjs`
- 运行时：`engine/runtime.mjs`
- 宿主数据库适配：`config/host.js` 及既有持久化层

所有采用、修订和审核必须保留 CAS、上下文身份、所有权检查、写后回读和失败关闭。

## 验证与构建

- 主提案：`tests/matrix-main-proposals.test.js`
- 偏好编辑：`tests/matrix-preference-editor.test.js`
- 预设注入：`tests/onepass-injection.test.js`
- 主预设构建：`npm run build:matrix-preset`
- 扩展构建：`npm run build:extension`
- 全库回归：`skills/tisya-engineering-ops-r4/scripts/full_regression.py`；相关链路：`parallel_tests.py`
- 当前滚动目标：`docs/user-preference-experience-todo.md`

单元测试、合成 payload、Chromium、真实 SillyTavern、真实模型和 Android 分别报告，不能互相替代。
