# 统一世界面板、旅程球与表单／信封修复验收

日期：2026-12-08。范围为当前候选工作树；未提交、未推送，`main` 未合并。

## 完成范围

- 世界面板统一总览、图鉴、身份、资源、偏好、绑定、音乐、演出和世界包；原身份、偏好、标签与统一草稿／CAS 保存复用。图鉴展开回顶，引用显示当前可读名称，媒体索引未刷新时也可按稳定表／记录打开。
- 可扩展旅程球进入真实消息组合根：世界第一球、主控与随身资产第二球，后续角色、关系、时间线、场外、记忆和阅读设置。只给结构化回复创建实时读取，按 Matrix 修订号刷新；普通文本走原轻量展示。
- 双向关系显示主体→客体及独立正负轴；背包、货币、时间线、场外、七情六欲五能读取既有 Matrix 投影。偏好审计按启用包去重统计四极、轴、语料、技法、执行链和标签。
- 角色 `voice` 资源经统一匹配后走 SFX 声道，不进入 BGM 歌单。黑闪、白闪、中央血字和振动回退注册到既有演出运行时。
- 有向关系先创建主体／客体并生成名称与无空格别名，再编译态度轴；同批前后顺序均可，已有同向复用、反向独立。`正误状态` 只登记“误信→错误”“与客观记录一致→正确”两条旧映射，其他自造枚举仍失败关闭。
- `task` 内闭合、未闭合、closing-only、反引号及 act／body 等伪标签全部保留为文本；最外层 reply、phase anchor、重复业务块、原生 vars 同名嵌套仍按真实标签名与直属层级校验。
- 世界面板关闭、Esc、标签切换和跨页跳转共用原 `requestLeave／confirmLeave`；保存失败可重试。过期的世界配置／schema 只读结果在候选切换时丢弃，不作为产品错误上报。

## 最终构建与全库

- 正式 `build:matrix-preset`、`build:reader`、`build:extension` 及只读检查通过。
- 扩展：497 localModules，6,303,016 bytes，43 externalImports；SHA-256 `9eff246fd6cc3d0705f087e4c2d9999ffbc9c6f9915846bee6202c3f5582ad41`。
- 不重叠普通非手机全库：315 文件，2,640 tests／2,640 pass／0 fail／0 cancelled／0 skipped／0 todo。
- `shell.test.js` 全 16 个名称分片：128 pass／0 fail／0 cancelled／1,920 skipped／0 todo；skipped 均为未选中项。
- 合计：316 文件，4,688 tests／2,768 pass／0 fail／0 cancelled／1,920 skipped／0 todo。30 个手机文件明确排除。
- 环境恢复、依赖缺失和中途退出日志不计入业务统计；只采用最终完整批次及完整分片。`git diff --check` 通过，凭据扫描零匹配。

## main 与当前候选实际开局

- `tools/compare-opening-context.mjs` 分别通过两版正式 `createMatrixHost` 装配，未调用外部模型。
- 两版均为 30 条消息：main 49,440 字符，当前 49,566 字符。
- 29 个 identifier 内容哈希不变；只有 `tisya_material_cell_prompts` 修改，16,901 → 17,027 字符；新增／删除槽位均为 0。
- 两份完整消息 JSON、逐 identifier／slot 对比和完整前后正文见 `docs/validation/unified-world-journey/`。

## TauriTavern 2.5.1 真实 Linux 宿主

- 正式运行文件与仓库一致。九个世界页签和偏好页实际打开，偏好页有 752 个控件，面板可正常关闭。
- 正文背景由 `#03170f` 切到 `#122040` 并恢复，证明保存完成后的最终主题值生效；中央血字实际显示。
- 最小结构化回复的 Shadow DOM 内存在 8 个功能球：`world／journey／characters／relations／timeline／offstage／memory／more`，角色卡封面真实加载。当前没有主控绑定／关系记录时，旅程与关系球显示对应空态。
- Linux 宿主振动返回 `unavailable`，不冒称手机振动；未执行外部真实模型或 Android 验收。
- 验收用合成回复已移除，聊天文件逐行 JSONL 校验通过；宿主停止并回写，恢复 gzip 校验通过。

## 恢复与发布边界

- Git、测试、依赖和宿主恢复归档已刷新。冷解包确认 Git HEAD 为 `a66c40c`，全部测试文件与当前工作树逐字节一致。
- 恢复清单明确 `worktree_pending=true`，不得把当前工作树冒称已发布候选。
- 候选发布仍需用户明确指令；未经试用批准不合并 `main`。外部真实模型、手机和 Android 验收另列。


## 补充：正误提示与区块段号

- `belief_truth_status` 提示已截到“待核”，旧说明只保留在解码映射，不再注入额外作者侧文案。
- 复现 `N【区块头】` 被合并为 P1、合法 P2 归档越界的问题；现与普通数字段号共用同一拆分器，原文字节和映射保留。
- 新回归证明 cells 与 archive 的 P2 均进入最终元数据，P99 仍失败关闭。相邻 210 项通过，不冒称重新全库。
- 最新开局为 30 条消息、49,501 字符；唯一变化仍是 `tisya_material_cell_prompts`（16,962 字符）。


## main 发布门禁与元注释删除

- 用户已拍板删除 15 项元注释并直接发布 main。删除后 30 条开局消息为 48,850 字符；26 个 identifier 不变，4 个修改，新增／删除槽位均为 0。
- 最终不重叠普通非手机全库：316 文件，2,643 tests／2,643 pass／0 fail／0 cancelled／0 skipped／0 todo。
- 壳层 16 个名称分片：128 pass／0 fail／0 cancelled／1,920 skipped／0 todo。
- 合计 4,771 tests／2,771 pass／0 fail／0 cancelled／1,920 skipped／0 todo。30 个手机文件排除。
- 正式扩展为 497 localModules、6,300,431 bytes、43 externalImports。发布使用普通快进，不强推。


## main 发布回执

- `main` 已普通快进至 `ee5c735260deb08c3e6a2e54fcc1bbd94dee7729`，父提交为原 `62a17cb7d7283f83f3d2a4aed419d5a0bdd56e92`。
- 通过认证 Git 数据接口上传变更 blob、按 main 基线增量创建树和提交，并以 `force=false` 更新引用；没有强推或覆盖其他提交。
- 远端回读与树校验一致。最终全库为 2,771 pass、0 fail、0 cancelled、1,920 skipped；手机与外部真实模型未验收。
