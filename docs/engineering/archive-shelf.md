# 本地存档库、跨档找人和可读简表

[重构分支 af992c40](https://github.com/Tisyaofgit/tisya-tavern/commit/af992c4040b5b94afd1232a897b62ce6e976bcbd) · [唯一施工清单](backlog.md#core-04) · [世界独立](architecture-a01.md) · [字段表达](architecture-a01-12.md) · [图鉴迁移](architecture-a10.md)

想留下一个人，可以只记住名字。即使聊天入口已经消失，当前契约者仍能在原浏览器找到属于自己的已提交档案。保留哪段经历和让谁去下一场梦，是两件分开的事。

## 从哪里打开

1. 角色页点「存档库 · 查人和历史」，或从设置的「世界与档案」打开「存档库」。欢迎页也可以查。存档按最近提交排列，早期档案没有时间就显示「早期存档」。
2. 输入人物名或片段，点「跨档找人」。同名人物按来源分列，点击看详情。也可点入某档，按表名和名称筛选「对象」「表单」，在「历史」查事件、阶段摘要和已提交字段的变更项目。
3. 「保存人物 YAML」可以在图鉴重新载入。「保存可读版」将当前档案存为 Markdown。「保存相关历史」单独导出已关联、可见的事件或变更文字。整份历史另有文本导出。历史没有聊天逐句原文，不会用同名猜测谁参与了事件。
4. 进入目标故事后点「带入当前故事」，或从图鉴「载入角色」进入「从本地存档库选人」。核对可载入栏和跳过栏，确认后在目标故事建立独立人物。直接载入不发模型请求，旧关系、资产、主控身份和剧情进度不随人复制。原存档保持原状。
5. 「选栏拼成简表」只保存取哪些栏和怎样表达。以含姓名、年龄两栏的表为例，勾上这两栏，给年龄写 `{x}岁`，取名「名册」，外层填 `登船人 · {{名册}}`。若栏目本身已有单位就用 `{x}`。同一契约者的其他同类表单可复用，空栏连同分隔符略去。可预览和复制。界面直接取当前档案中已显示的值，不替角色推断生日。

**保管范围**　数据留在这个站点、这个浏览器配置下的 Matrix 工作区。删除酒馆聊天会移除原生会话，清理受管世界书备份另外询问。两者都不会清空本地工作区，也不等于抹除工作区内原有的恢复资料。清站点数据、重装或换设备前请另存需要的人物和历史。人物 YAML 和可读文本不能恢复完整世界。未写进档案的对话、数据库已被清理的旧档、归属信息缺失或冲突的记录不能靠目录找回。请先确认目录能打开目标档，再清理原会话。

## 这轮查漏

| 原先容易漏掉的情况 | 现在怎样处理 | 复查入口 |
| --- | --- | --- |
| 聊天被删或元数据不在，世界书未同步 | 存档摘要和工作区在同一事务提交，以既有 UUID 和契约者核对归属。只为能核实的旧工作区补目录，不改历史和版本 | `save-directory`、`shell-archive-shelf` |
| 第一次切入时账号标识尚未保存，连续打开两次 | 复用确认中的保存，拒绝或切换身份就停止，允许重新打开 | `save-directory` |
| 同名、跨账号、旧目录缓存和可见性收窄 | 旧文风和人物目录按所属账号筛选。人物目录重建旧缓存，复用读者可见性规则，拒绝不明披露、锁定字段和跨范围关联 | `worldline-theater-characters`、`archive-shelf-records`、`save-directory` |
| 人物改名、引用改绑、同键删建、改后删除 | 每次业务操作仍按顺序校验，提交前按最终行维护实体名称和图鉴索引。阻止本次操作造成的悬空来源 | `matrix-atlas-transaction` |
| 同一毫秒连续修改，偶发先显示第二笔 | 联测曾读出「甲二」在「甲一」之前。原排序在时间相同时按随机标识决定。新记录保存写入顺序，用逆序存储复测。旧记录没有顺序凭据时不补造 | `field-history` |
| 预览后换档、撤权、原档在另一窗口被同版本替换 | 重新核对来源令牌、当前契约者与目标故事。目标仍走原有图鉴提交，重按确认只创建一次 | `archive-shelf`、`shell-archive-shelf` |
| 旧设定重复填，模板把上个人的名字带来 | 跨故事偏好只存绑定和表达式。解析只处理定义，字段值里的花括号仍是原文。零值、布尔、重复单位、越权、循环、超长、过期均有专项 | `record-composition`、`archive-shelf` |

## 自动维护和读取成本

- 沿用 `tisya-engine-v1` 的 Matrix 数据。原生聊天仍可记关联标识。目录通过工作区头读取名称、修订、最近更新时间等摘要，备份键、全局偏好、缓存和孤立的头不列为故事。初次遇到无摘要记录按需逐份核实。
- 进入目录不重放所有故事。显式跨档找人时，第一次逐档读取授权工作区，提取可见人物名，当前页面内复用结果，再核目录版本。选择后才构建该份存档的图鉴与历史，只在导出或带人时制作所选文档。关闭、刷新和切换清理页面数据。长档首次查人依然有逐档读取成本。
- 用 Node 24 和模拟 IndexedDB 检查读取次数。48 个工作区各含 64 个人物和一段 128 KiB 的合成历史文本。列目录读完整工作区 0 次，首次查人 48 次，同页改关键词 0 次，点开命中来源 1 次。该组只验证读取范围，不能换算实际手机耗时。
- 通过「完整检查」的数据部分查看存档库阶段、数量和固定错误码。检测不放正文、姓名、模板、聊天名或存储标识。模型请求和现有世界书同步策略没有改动。

## 完成边界和复测

26 份相关测试共 236 项通过。增加单条可读版和相关历史导出后，复跑其中 7 份共 47 项通过，均无跳过。正式构建、38 组 673 个脚本归属检查通过。Chromium 158 合成数据在 320、390、1080 像素宽通过跨档同名查找、详情、历史、模板保存和冷启动复用检查。未跑全库、真实酒馆、外部模型或 Android。

专项复跑可在重构提交目录执行以下命令。

```sh
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/archive-shelf.test.js tests/archive-shelf-records.test.js tests/record-composition.test.js tests/matrix-atlas-transaction.test.js tests/shell-archive-shelf.test.js tests/save-directory.test.js tests/field-history.test.js tests/worldline-theater-characters.test.js tests/settings-navigation.test.js tests/inspection-report.test.js tests/world-atlas-transfer.test.js tests/archive-lifecycle.test.js tests/matrix-atlas-cache.test.js tests/workspace-acceptance.test.js tests/matrix-preference-editor.test.js tests/matrix-identity-save.test.js tests/settings-home.test.js tests/world-atlas.test.js tests/archive-variables.test.js tests/archive-record-projector.test.js tests/shell-world-panel.test.js tests/matrix-atlas.test.js tests/matrix-archive-projection.test.js tests/chat-archive-book.test.js tests/archive-atlas-ui.test.js tests/archive-link-diagnostic.test.js
```

这次针对删聊保留、单人携带、对象与历史分览、只读简表，以及这条路径上的旧入口做了产品接入。通用组合器已支持已授权的字段、数值、分组、嵌套宏和按对象合并读取。旧世界书备份和内置叙事模板仍沿用原路径。自定义简表自动加入模型消息、可写宏指令、将所有自定义表单同步成可编辑世界书、把人物的旧经历按重生规则带到新世界，均未随本次开启。继续在 [CORE-04](backlog.md#core-04) 对照来源、受众与版本。避免让一份可读导出成为可回写的第二个数据库。

复验时用可丢弃测试故事，确认目录中已有档案，删除原生会话，在欢迎页重开查人，分开导出 YAML、可读版和历史。接着从第二个世界预览，分别测试取消、确认和预览后在另一窗口更新来源。核对目标新增人数、主控、来源档案与未触发的模型请求。真实酒馆、长档设备峰值和 Android 文件落盘仍待实测。
