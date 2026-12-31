# 分支、候选与可恢复位置

[手册](README.md) · [蓝图](blueprint.md) · [待办](backlog.md)

## 重构分支与原件

[refactor/tisya-assembly](https://github.com/Tisyaofgit/tisya-tavern/tree/refactor/tisya-assembly) 内的[分类型母版](https://github.com/Tisyaofgit/tisya-tavern/blob/refactor/tisya-assembly/masters/README.md)与[重构手册](https://github.com/Tisyaofgit/tisya-tavern/blob/refactor/tisya-assembly/handbook/README.md)跟随本分支。母版以固定提交核对原件，扩展表的来源另列。重构期间本手册仍负责唯一待办与接续。重构完成后按[交接条件](https://github.com/Tisyaofgit/tisya-tavern/blob/refactor/tisya-assembly/handbook/transition.md)切换。

## 未编译母版专用分支

[templates/tisya-uncompiled](https://github.com/Tisyaofgit/tisya-tavern/tree/templates/tisya-uncompiled) 持续保留，收录提示词、全部配置、全表单和本体保全档。以[维护流程](../../skills/tisya-workflow/SKILL.md#未编译全配置与路径)更新。原始入库点为 [L14](https://github.com/Tisyaofgit/tisya-tavern/tree/586b1fcedc0a0d0b991403ef52528b8d67ffa156)，私人实填与编译结果不在此分支。该分支独立于下方的历史清理清单。

## 此前分支清理的比对基线

比对时固定先行版 [19fde34](https://github.com/Tisyaofgit/tisya-tavern/tree/19fde34742b12ff5db8e47723abd6e62099d63e8)，逐路径查文件对象。同路径异内容可能是产品已继续演进，缺路径包括过期日志和夹具。计数不代表功能差距。可直接从原提交的树查阅或另建恢复分支。

## 核对的十个分支

| 当时的分支与固定原树 | 文件 | 相同 | 同名不同 | 先行版缺路径 | 去向 |
| --- | ---: | ---: | ---: | ---: | --- |
| [main](https://github.com/Tisyaofgit/tisya-tavern/tree/ce5eb4c7e93c248f8a1c6bfd8f71d01509801494) | 2382 | 2342 | 40 | 0 | 保留发布基线。本轮未改。 |
| [preview/tisya-next](https://github.com/Tisyaofgit/tisya-tavern/tree/19fde34742b12ff5db8e47723abd6e62099d63e8) | 2415 | 2415 | 0 | 0 | 产品、同版索引和回归。 |
| [resources](https://github.com/Tisyaofgit/tisya-tavern/tree/cfc9d8c1ce4be94334c3b748addb0936802b2d2b) | 5 | 5 | 0 | 0 | 保留原字体，收齐素材与出处。 |
| [docs/tisya-engineering-handbook](https://github.com/Tisyaofgit/tisya-tavern/tree/48ba8315a1fc8c4db21189f739ac248e226d76dd) | 2348 | 2018 | 234 | 96 | 保留工程职责。分离重复的旧产品树，留可运行样稿和模拟器。 |
| [assets/worldline-images](https://github.com/Tisyaofgit/tisya-tavern/tree/a270a6192908750cfa41d42684dcfb5bfc3cea49) | 3 | 0 | 2 | 1 | 保留图片包分发入口。原模板已汇入素材库。 |
| [assets/worldline-audio](https://github.com/Tisyaofgit/tisya-tavern/tree/e91c73b8798d4fb9a42b4e2a03043167620588a0) | 3 | 0 | 2 | 1 | 保留音频包分发入口。原模板已汇入素材库。 |
| [archive/matrix-world](https://github.com/Tisyaofgit/tisya-tavern/tree/1748ca05a4b1555885c224c673834e3108c9ee7d) | 1 | 0 | 1 | 0 | 仅索引。四个原候选见下表。 |
| [archive/mobile](https://github.com/Tisyaofgit/tisya-tavern/tree/d4e73d3ed6981b5f3c3e28a6eaddc74a032c3f62) | 1 | 0 | 1 | 0 | 仅索引。手机时钟候选见下表。 |
| [archive/narrative-runtime](https://github.com/Tisyaofgit/tisya-tavern/tree/d5639a11c873f40e3b1ccc6895cc18f86974dfd3) | 1 | 0 | 1 | 0 | 仅索引。五个原候选见下表。 |
| [candidate/form-number-migration](https://github.com/Tisyaofgit/tisya-tavern/tree/990f8012115934de903d76525c39e5cd2c2c53b7) | 2326 | 2119 | 207 | 0 | 现行转换与记录编号见 MIG-01、FORM-08。核新增与修订的差别，旧程序不回灌。 |

三个 archive 分支和编号候选的原头作为本次手册归并提交的附加父提交保留。手册内容以本次核查重建的文件树为准。主线与先行版均未合入这些历史代码。视觉标签 [archive-visual-r5](https://github.com/Tisyaofgit/tisya-tavern/tree/eeaed8f3a1827e3b6f84954694993ef7e8a0babc)继续保留。

## 十一份原始候选的行为去向

| 候选与固定原树 | 文件 | 相同 | 同名不同 | 缺路径 | 可吸收的行为、现行归属及复验 |
| --- | ---: | ---: | ---: | ---: | --- |
| [candidate/p4-framework-unification-20261127](https://github.com/Tisyaofgit/tisya-tavern/tree/a66c40cde5d0544c309ca7d901b97016ab106da5) | 2236 | 1762 | 470 | 4 | 世界包、歌单、面板与三合一存档。在现行旅程测试先核同批前向引用和多媒体清单。FORM-01、FATE-02、SAVE-13。 |
| [candidate/matrix-integration-20261106](https://github.com/Tisyaofgit/tisya-tavern/tree/a11747cc24ec3cad18f50b1701718b43ce01ba9d) | 999 | 651 | 228 | 120 | Matrix 独立身份和来源归属。仅取能复现跨故事误写的审计用例。WORLD-15、CORE-02。 |
| [work/source-character-use-20261113T111142Z](https://github.com/Tisyaofgit/tisya-tavern/tree/70380aa0f67949d7dbce70a9753fe345eb173be3) | 1801 | 1289 | 437 | 75 | 来源角色的用途在预览、采用与冷重开均应可见。用原浏览器夹具核对绑定。CAT-02。 |
| [work/unified-sources-20261113T102525Z](https://github.com/Tisyaofgit/tisya-tavern/tree/54b3970028448d509b8422548ce1fb748b8f5683) | 1803 | 1289 | 437 | 77 | 世界书采用、偏好来源、共享条件三条路径需返回同一有效范围。CAT-01、CAT-02、PREF-01。 |
| [checkpoint/alpha32-recovery-20261013](https://github.com/Tisyaofgit/tisya-tavern/tree/07ba47fe4aa6d32f86a74772766c41d897f26f5a) | 396 | 260 | 110 | 26 | 原点、来源锚、角色草稿、重骰、跨聊天守卫。以相同操作验证时间较晚的结果不能盖写新目标。WORLD-15、TEST-01。 |
| [codex/memory-archive-acceptance-20261017](https://github.com/Tisyaofgit/tisya-tavern/tree/1024078aeee55be91bcd518d9d14557668c15c91) | 690 | 379 | 213 | 98 | 角色知情和多工具归档坏输入隔离。以当前表单验证同名主体和错误事务。FORM-FACT、ARC-02。 |
| [codex/w35-native-fullflow-fixes](https://github.com/Tisyaofgit/tisya-tavern/tree/dedd4ce72e6d51511efc7b44153e6811a2a4125c) | 1405 | 439 | 229 | 737 | 开局人物、图鉴映射及迟到初始化。点击另一页后旧初始化不得改写导航。HOST-01、UI-01。 |
| [codex/w78-format-tolerance](https://github.com/Tisyaofgit/tisya-tavern/tree/040638ea83a887ec2960741701513ae4d856aee1) | 941 | 638 | 229 | 74 | 缺头、标签漂移和速度偏好样本。仅用来比较严格协议拒绝位置、重试与显式转换。PERF-04、MIG-01。 |
| [work/onepass-w56](https://github.com/Tisyaofgit/tisya-tavern/tree/06a5b75f7c9321416b4d14cb3137a9e3a21a6069) | 752 | 468 | 221 | 63 | 两份创作摘要、单回复、表单分区及进度。比较现行装配、取消和重放。CRAFT-01、PERF-10。 |
| [codex/ocean-chat-integration-20261017](https://github.com/Tisyaofgit/tisya-tavern/tree/a09e0ff263952eef645a1c204d8f9af453fce4cf) | 699 | 400 | 207 | 92 | 水面、发梢与男相眼部叠层已有现行实现。保留视觉原树和原图比对，触屏减弱动效走 READ-01。 |
| [candidate/phone-clock-isolation-20261110](https://github.com/Tisyaofgit/tisya-tavern/tree/e8230a3653e05470fcb9bf77372f700d69530b78) | 1302 | 890 | 331 | 81 | 独立时钟、跨聊天隔离及冷启动。按现行手机库重跑冻结、恢复和切卡。PHONE-01、PHONE-06。 |

## 资源归属

[统一素材库](https://github.com/Tisyaofgit/tisya-tavern/tree/resources)保存来源路径、原始提交、字节和 SHA-256。产品随包资源和独立样稿的直接依赖仍留在消费位置。两个世界线资源分支现有内容为清单模板及说明，没有可迁的独立音视频库。回归截屏、聊天、私有档案和验证输出不放进世界资源包。

[格式转换](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/form-format-migration.mjs)与[编号服务](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/form-record-codes.mjs)是核对历史编号候选的入口。以上任务按[唯一清单](backlog.md)验收。
