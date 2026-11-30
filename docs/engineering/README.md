# 缇斯亚工程接续索引

每轮先读本索引、`AGENTS.md`、`current-status.md` 和 `backlog.md`，再读当前任务对应蓝图。不要从旧聊天记忆推断完成状态，以仓库源码、测试和记录为准。

## 固定工作流

1. 明确本轮范围，把用户提到但未完成的事项立即写入 `backlog.md`；完成项移到 `current-status.md` 的证据区，不在待办里留“已完成”。
2. 开工前检查工作树、依赖和正式生成物状态。环境恢复必须保留当前修改；禁止重新克隆覆盖、强制推送、覆盖远端新提交或丢弃未授权改动。
3. 每项能力复用唯一规范服务和既有组合根。Matrix bundle 是唯一业务真相；派生资料必须可重算、可失效、可重建。禁止第二数据库、第二写入链、平行投影或永久旧版兼容层。
4. 新功能先检索同能服务和全部调用方。迁移后删除重复实现，并用对抗回归证明旁路封闭、冲突仍失败关闭。
5. 表单编译统一经过 `prepareMatrixSheets()`、`acceptMatrixSheets()`、`applyMatrixChanges()`。资料装配统一经过 `materials()`、`renderBlocks()` 和既有宿主组合根。
6. 修改生成源后运行正式构建：`npm run build:extension`、`npm run build:matrix-preset` 或其他对应入口；再执行只读 `--check`。禁止手编 `runtime.js`、`presets/Tisya.json` 和其他生成物。
7. 先跑新增回归与直接相关小套件，再按改动范围跑相邻套件；发布门禁才执行从零全库回归。分别报告 tests、pass、fail、cancelled、skipped、todo，超时和未执行不算通过。
8. 真实 SillyTavern、真实模型、Chromium 合成预览和 Android 实机分别报告，互不替代。手机链路在用户重做接入前排除，不主动跑手机测试。
9. 不自行提交或推送。得到明确发布指令后才检查远端基线并普通推送；候选未经试用批准不合并 main。
10. 每轮结束更新 `current-status.md`：实际改动、执行过的检查、未执行验收、下一步可复现入口。记录用户新提到但本轮未做的所有事项。

## 安全边界

- 凭据只从授权秘密文件、环境或仓库外临时凭据助手读取；不得打印、复述、提交、写入源码或远端 URL。
- 私人角色卡、聊天、完整回复和截图仅用于复现与审计；回归使用合成名称和最小记录。
- 统一诊断只包含计数、布尔、阶段和固定错误码，不包含私人文本、名称、记录 ID、URL 或变量值。

## 蓝图与记录

- `form-material-field-blueprint.md`：已批准的新表单字段、公共格式、单位和资料投影改造蓝图。
- `../user-preference-experience-blueprint.md`：用户偏好、标签、提案、审核和 UI 的完整设计；历史状态需结合当前记录阅读。
- `module-catalog-condition-blueprint.md`：扩展包图鉴、标签条件、世界书使用对象与配置单次落位的现状审计和实施蓝图。
- `current-status.md`：当前实施与验证状态。
- `backlog.md`：唯一滚动待办，逐轮维护。
