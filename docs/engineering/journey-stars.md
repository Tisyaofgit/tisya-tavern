# 旅程外框与合批扩展

## 旅程外框

2026-12-22 先行版 [产品 0ebf3ea](https://github.com/Tisyaofgit/tisya-tavern/commit/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d) 与 [拆件 5d88eb8](https://github.com/Tisyaofgit/tisya-tavern/tree/5d88eb8006c1c8ccd50c28de55d2a51579bcc0b8/assets/journey-stars) 已分别发布。主控内部七卷与章节阅读器不在本次改动内。

- [消息挂载](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/message-ui.js)复用外层挂坠、封面、流苏、折叠状态、动态偏好、楼层内容和原注册表。公开场景缺少世界名时，只读可见的活动世界。两边都缺则只写旅程手记。没有状态字段时展示本层已有标题与时刻。
- [导航](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/engine/journey-orbs.mjs)首排为此刻、主控、角色、关系、扩展、更多。次排为时间线、场外动态、记忆、信箱。更多是展开控制，不占内容页。扩展数据迟到时复用已有楼层节点。只在显示时播放短暂落下动作，保留原外层摆动。
- [状态](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/engine/journey-status.mjs)只对可见名称匹配现有角色资源。完整检查的显示区只汇报数量、开关及固定码 JOURNEY_PANEL_LOAD、JOURNEY_NAVIGATION。

## 验证

独立网页用合成资料检查了 280、390、1180 像素宽的布局。TauriTavern 2.5.1 Linux 便携版使用全新隔离目录，在宿主示例角色的聊天里加入公开合成楼层，逐个切换九个入口、折起再展开，核对公开世界、地点和首尾状态。运行包 SHA-256 为 `ca48f05cdfde79ca003982a9e0643fb43b2e5ff6facfdc1127f64f001687a54d`。常规 590 像素内宽未横溢。将同一容器限定到 390 和 320 像素，首排最窄点击区分别为 63 和 52 像素，均未横溢。桌面限宽不能代替 Android 检查。本次没有调用模型、修改正式聊天或验证合批生成新帖。

首次回归中状态字段权限共用函数漏改局部变量，触发 found is not defined。另一次模拟宿主未提供新增的世界名读取函数，导致 NPC 年龄断言超时。两处均为本次引入，已修正并回归。自定义状态、原生展示、正文扩展、旅程、信箱、章节、合批、诊断等 64 文件共 522 项通过，跳过与失败均为零。构建检查与模块归属检查通过。未跑全库测试。可用 [旅程测试](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/tests/journey-orbs.test.js) 和 [模拟宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/tests/shell-inspection.test.js) 复验。

## 旅程扩展与章节中的论坛

[先行版 11be463](https://github.com/Tisyaofgit/tisya-tavern/commit/11be4638ec297f7e6dec5bf7891449e263b1d410) 直接读取经过公开范围过滤的 `forum` 区块。单独一行的位置指令不再占一页。旅程按来源列帖，点题目读楼主、正文与各楼回复。世界 → 章节 → 论坛按单帖收录，点击直达相应主题。切换位置、收起再开时可保留当前选帖。原帖和回复按纯文本展示，不需要额外网页框架。

仅有公开文本的旧帖只读，不能拿临时来源号作互动授权。已经有互动记录的论坛仍按原有核验提供回复、赞踩与追帖。用户卡片自带的显示规则优先，不重跑正则，不把旧消息写成新档案。合批交付依旧按下节单独跟踪。

相关代码见 `world-extra.js`、`forum-interactions.js`、`chapter-library.js`、`reader.js`。在隔离酒馆从旅程球打开同一层三帖，逐帖核对一个主楼、六个回复，返回列表仍有三帖。另测 320、390、1024 三档宽度。检测覆盖隐藏行、正文中的同名文字、已授权互动入口和章节直达。

## 合批扩展

AUX-02 仍待协议定稿。本次未改提示、表单、自动频率、数据格式或模型请求。

现有 [合批交付](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/engine/companion-prompt.mjs) 将扩展按清单号交为一段文本。[合批服务](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/engine/companion-service.mjs) 保存当前分支的回执，章节可回看。主帖与逐条回帖的关联、弹幕对应的公开段落不能由一段纯文字可靠还原。两条路径应共用以下部分。

1. 一次确定目标楼层、分支、已选回复版本、来源版本和授权。按更新去向互斥分流，正文不开第二份相同任务。合批保留公开依据限制，不扩大可读范围。
2. 复用 [来源编译、归属与撤权校验](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/engine/extension-generation.mjs)。从正文表单编译器裁出已选择扩展的可写字段，论坛和弹幕共用 T_DYN_EXTENSION_BLOCKS 与 T_DYN_EXTENSION_ITEMS。原帖与回帖用区块引用关联，弹幕沿用原段落及播出位置。小剧场复用已有剧目协议。短信与应用资讯仍由手机接收，私聊、手机纪要不进入公开表单。正文、选择、任务结算与时间推进不在该入口的写权限内。
3. 合批仍可一次请求。回包复用表单校验，第二次核对原轮及来源授权。锁定原楼层，关联已验收的附属结果，沿用 Matrix 事务，不重写楼层原文和旧快照，不重复结算。换支、改选、撤权或并发时丢弃失效结果，禁止错挂到最新层。没有条目级证据的历史文本按原记录阅读。
4. 让 [展示投影](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/extension-presentation.mjs)、[楼层](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/floor-extensions.js) 与 [章节](https://github.com/Tisyaofgit/tisya-tavern/blob/0ebf3ea137859f95714c2d39a5d00fc7b1ea464d/chapter-library.js) 接收同一种已授权引用。对比同一帖与两条回帖、两段弹幕和一个剧目经两条路径生成的表现，验证楼层去重、引用跳转、逐段回放和重启后回读。实施前据最终宿主 messages 审阅实际协议全文和权限差异。
