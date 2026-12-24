# 缇斯亚先行版接续

2026-12-25 · [先行版 022f990](https://github.com/Tisyaofgit/tisya-tavern/commit/022f990826eee17768729f2a0c4a4249e2ad1c90) · [唯一待办](backlog.md) · [蓝图](blueprint.md) · [模块索引](modules.md)

本次代码及构建产物均在先行版，工程资料归本手册，main 保持原状。无待推的产品改动。接下来做 PERF-09，再核 SOURCE-03 和 PREF-07。旧版本全库的测试数不算入本次。

## 下一次从这里开始

1. 先看手机「更多 → 性能检测 → 复制报告」。若已闪退，在同一浏览器或宿主重开后尽快复制。核对此前留存的最后阶段、消息条数、耗时和省内存标记。只凭最后一条无法判定崩溃原因。
2. 同档先关闭扩展，约 3000 字连续三轮，再开论坛、弹幕和小剧场对照。核保存、切后台再回来、切聊天和冷重开。分别计时模板首开、保存和下一轮准备，记录 Android 进程内存峰值。若只复现于有扩展的轮次，依次单开定位。
3. 若卡在收到回复后，先看[结算与任务回收](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/engine/host.mjs)、[投影复用](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/engine/final-projection-cache.mjs)及[历史消息显示](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/extension-host.mjs)。已结算且重启缺档先核原生保存和修订令牌，不要先删库。

## 配置和诊断

- 「更多 → 扩展模板」与「世界 → 扩展」打开[同一页](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/extension-source-settings.js)。调整开关、随正文或合批、位置、各模板与信箱后点「保存全部」。私聊实际投递仍由手机处理。手机直接弹出桌宠外壳。
- [对象迁移与创世入口](genesis.md)已更新。测试前先备好两份独立聊天。只在目标图鉴确认载入，验证主控保持不变。
- 原本更新去向可以独立关闭。只改来源或只勾面板显示，下一轮仍可能不带这个区块。信箱、手机和其他区块沿用各自设置，模板页可直达。「全部更新去向」可核手机总设置。
- 「缇斯亚刷新」重读已保存的包和配置，丢弃可重算的阅读与显示缓存。「酒馆刷新」确认后重载整个页面。先保存编辑和输入框草稿。生成或结算中请等待。刷新不替代插件版本更新。
- [性能检测](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/runtime-health.js)只留最近 15 个固定阶段的数字与标记。耗时从本轮开始累计。若宿主不给 JS 堆读数，显示不可用。仅在当地存储可用时跨重启留存，报告由用户主动复制，不自动发送。报告不含正文、角色名、聊天标识、网址和凭据。

## 本次验收

- 构建及模块归属通过，38 组 615 个应用脚本。定向测试覆盖[单页设置及人物写入](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/shell-world-panel.test.js)、[跨档读取与适配](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/world-atlas-transfer.test.js)、[存档块](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/chat-archive-book.test.js)、创世、手机和读者权限。没有跑全库。
- 隔离 Chromium 核 320、390、1024 宽度的扩展保存、手机弹窗、图鉴与 Markdown 下载。模拟宿主实际执行 Matrix 提交，创世使用现行预设和固定回包。未发送外部模型请求，未在 Android 真机或完整酒馆重跑本次 UI。

## 前版 ff53434 验收范围

- 构建一致性、模块归属检查通过，38 组共 613 个脚本。最终专项 361 项全部通过，另有较早的界面回归 86 项通过，测试有重叠。未重跑全库。
- Linux TauriTavern 2.5.1 隔离酒馆，60 条合成消息起步。用 4 GB 浏览器设备提示触发移动端策略。测试脚本驱动原生消息和生成事件，使用宿主提示管理器和 ChatCompletion 装配，核最终请求。每轮回填约 3000 字固定正文与空表，经过接收、显示、结算、保存。无外部模型调用，未验证生成内容质量或 Android 实机稳定性。
- 内存改动与 11be463 各跑三轮。按第一轮请求就绪至末轮静置结束，每约 0.5 秒采集 WebKitWebProcess 常驻内存总和。峰值从 983 降到 923 MiB，静置读数从 919 降到 726 MiB。接收至保存分别为 4.88、5.64、8.83 秒和 5.27、5.57、4.73 秒。仅一次对照，首轮反而稍慢。此组单独测内存改动，不能替代完整扩展负载测量。
- 最终包从空配置启用论坛、弹幕、小剧场，保存并点「缇斯亚刷新」。三轮最终请求均含三个区块和半托管短句，均保存成功，页面未报错。与自动化测试并跑时接收到保存分别用时 10.61、9.12、8.58 秒。同期 WebKit 进程峰值为 898 MiB，末次静置读数为 797 MiB，负载不同，单独记录。另用前一组 66 条的测试档重启，点「酒馆刷新」后仍有 66 条、论坛配置和三次结算记录。「全部更新去向」打开正确的更新页。首开和保存依然有明显等待，尤其在并发回归时。
- 主要回归见[来源及实际发送](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/extension-sources.test.js)、[长回复与恢复](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/reply-workspace-reuse.test.js)、[诊断与刷新](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/inspection-report.test.js)和[半托管](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/tests/matrix-preferences-rendering.test.js)。

## ff53434 已定稿的半托管

仅改 [N04-A](https://github.com/Tisyaofgit/tisya-tavern/blob/022f990826eee17768729f2a0c4a4249e2ad1c90/engine/preference-options.json)。默认和手选半托管均生效。以 2800–3200 字、主控苏荷为例，核对 `tisya_pref_narrative` 的 ACT 行。心理与停点沿用原规则，全托管、仅润色、零代写和自定义原文保留。

原文

```text
ACT:=自上轮<body>末句续接；将@U本轮输入铺展为符合苏荷档案脾性的台词|调情过招|肢体互动;
```

定稿

```text
ACT:=续接上轮<body>，写入@U本轮言行；让苏荷按脾性随局势接话、反问、过招，长场别只在开头出声；不改原意，不代作承诺、表态、泄密、亲密同意或重大决定，@U明示优先;
```
