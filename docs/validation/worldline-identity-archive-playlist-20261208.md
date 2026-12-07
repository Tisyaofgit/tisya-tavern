# 世界抽屉、歌单、身份继承与三合一存档验收

日期：2026-12-08。范围为候选工作树；外部真实模型、手机与 Android 不在本文件已通过范围内。

## 实现与直接回归

- 可见卡片演出预览、全局动画 checkbox、世界／核验共用入口几何。
- 持久歌单、单曲／顺序／随机模式、上一首／下一首及 Web Audio／原生 audio 结束推进。
- 身份页 `story.userBinding` 主控继承，存档／Matrix 时代／世界包 openings 历史锚。
- 聊天同名三合一存档：恢复块＋逐业务记录 YAML＋字段历史生命线；旧格式读取、改名迁移、UID 稳定。
- 删除聊天的受管存档所有者预检与独立确认；图鉴可见字段复制到全局书。
- 世界书多选、全选当前列表与批量删除，基点书／当前受管存档保护及部分完成回执。

集中直接及图鉴媒体相邻回归为 128 tests／128 pass；世界书批量删除与操作台相邻链为 19 tests／19 pass；存档精简及生命周期专项为 4 tests／4 pass；稳定记录删除后重建的 `X_RECORD_META` 复用专项为 1／1。上述范围有重叠，不累计为全库。

## TauriTavern 2.5.1 Linux 真实宿主

1. 旧存档升级后名称等于聊天名 `Seraphina - chat`，同书保留恢复块与禁用注入的 YAML。
2. 初版逐条投影包含内部类型化历史，文件达 22.8 MB；最终 `yaml-records-v2` 排除 `M_*`、系统日志和 `X_RECORD_META` 可读副本。迁移后 YAML 从 4507 条降为 74 条，内部 YAML 为 0，文件降为 10.7 MB，业务记录为 73 条，完整恢复块保留。
3. 点击“预览 入场震动”后预览节点保持同一实例，`getAnimations()` 为 1；全局动画 checkbox 初始 checked=true。
4. 设置合成基点书原文主控后，世界总览实际显示“宿主基点主控 · 基点书”，并列出当前存档开局选项。
5. 世界线保存最初暴露删除记录后重建时重复创建 `X_RECORD_META`；修复唯一 Runtime 建档入口后，真实保存回读为 `worldline_ref=archive`、`archive_ref=Seraphina - chat`、`opening_ref=archive:current`。
6. 创建两本合成普通世界书，真实操作台显示批量工具；两本预检确认页列出目标，删除后列表从 21 降为 19，两个文件均不存在，其他书保留。
7. 合成两首歌加入歌单并切到 `list`，真实页面显示 2 行与顺序轮播模式。测试后恢复原空歌单和 `single`。
8. 合成主控已解除，世界线记录已删除并恢复空配置；没有调用外部真实模型。

## 最终全库与发布

最终计数、生成物哈希、恢复包和候选回执在完成后追加。中途环境重启、依赖清理和超时分片不计作通过。

## 最终全库回执

- 正式扩展：492 localModules，6,265,883 bytes，43 externalImports；SHA-256 `947f81767010bb8ec6940479175ed396f30b1df11fc504fe5510b2ec50e3a963`。
- `node tools/build-extension.mjs --check`、`node tools/build-worldbook.mjs --check` 和 `git diff --check` 通过。
- 最终从零非手机全库：313 文件，4674 tests／2754 pass／0 fail／0 cancelled／1920 skipped／0 todo，退出码 0。
- 312 个普通文件为 2626／2626；壳层 16 个名称分片为 128 pass／0 fail／1920 skipped。skipped 均为未选中项，30 个手机文件排除。
- 中途出现的提案超时和壳层波动均在最终轮完整通过；最终计数只采用 `worldline-release3` 这一轮，不拼接旧版本结果。
