# 缇斯亚先行版接续

2026-12-25 · [先行版 33b7d5f](https://github.com/Tisyaofgit/tisya-tavern/commit/33b7d5f8ef71ab844c434c5196f07ad47c05a521) · [唯一待办](backlog.md) · [蓝图](blueprint.md) · [模块索引](modules.md)

先行版已推送 W06 生产规则与共用池可选模块。正式世界、检查面板与构建仍待核验。main 仍是 `b0d1bda`。[本轮实测与复核方法](host-retest.md#本轮创世与公开扩展)按档案和候选区分。手机应用多选 PHONE-07 按用户决定暂缓。

## 本次会话需求回查

[按需求查蓝图](blueprint.md#需求与验收入口) · [查代码与回归](modules.md#跨模块验收入口) · [唯一待办](backlog.md)

原 104 个编号保留，新增 8 项独立验收。创作盲读 CRAFT-06、空档世界 SOURCE-04、移动操作 UI-02、扩展与章节登记 READ-06、地图委托 USER-27、对象取材 USER-28、创世附件 USER-29、职业与区域发展 USER-30。新增编号不代表已实现，也不改变真机稳定性优先的顺序。

创世接续见 [USER-26-W07 与 USER-26-POOL](backlog.md)。上次对 `f990d1c` 的手册核对记录保留在历史版本。当前 `33b7d5f` 已核定向 `node --test tests/event-pools.test.js tests/production.test.js tests/tag-system.test.js` 共 23 项，另有 15 组隔离联动及三种宽度的浏览器试验。两份独立首答已读回，提示词与手稿只在私有审阅稿。当前局部副本缺 `engine/atelier/entry.js` 和 `engine/builtin-books.mjs`。先在完整检出执行 `node tools/build-extension.mjs --check` 与 `npm test`，再核宿主和设备。未调用 4N。正式配表留到 W 完稿。

## 下一次从这里开始

1. **有 Android 设备先做 PERF-09。** 查「更多 → 性能检测」留存的阶段、耗时、消息数和省内存标记。固定档案、宿主、插件与设置，对照 main 与先行版。关扩展连续三轮，再开论坛、弹幕与小剧场对照。分别记录首屏、可操作、出站、接流、收完、保存、静置回收和进程峰值。切聊天、进后台再回来、冷重开，联测 SOURCE-03 旧档设置与收信去重。
2. **无设备先离线做 FORM-GUIDE 和 PREF-07。** 按[篇幅复核](host-retest.md#正文篇幅复核)分开处理输出截断、正文偏长偏短以及后半场回应。先查现行表头、核验指令、代演和停点，避免重复加规则。新提案按实发全文另行定稿。
3. **按出错阶段定位。** 回包后查[结算与任务回收](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/host.mjs)、[投影复用](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/final-projection-cache.mjs)和[历史消息显示](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/extension-host.mjs)。重启缺档先核原生保存、归属和修订令牌，保留原档。单条诊断无法判定闪退根因。

## 配置和诊断

- 「更多 → 扩展模板」与「世界 → 扩展」打开[同一页](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/extension-source-settings.js)。调整开关、随正文或合批、位置、各模板与信箱后点「保存全部」。私聊实际投递仍由手机处理。手机直接弹出桌宠外壳。
- [对象迁移与创世入口](genesis.md)已更新。测试前先备好两份独立聊天。只在目标图鉴确认载入，验证主控保持不变。
- 原本更新去向可以独立关闭。只改来源或只勾面板显示，下一轮仍可能不带这个区块。信箱、手机和其他区块沿用各自设置，模板页可直达。「全部更新去向」可核手机总设置。
- 「缇斯亚刷新」重读已保存的包和配置，丢弃可重算的阅读与显示缓存。「酒馆刷新」确认后重载整个页面。先保存编辑和输入框草稿。生成或结算中请等待。刷新不替代插件版本更新。
- [性能检测](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/runtime-health.js)只留最近 15 个固定阶段的数字与标记。耗时从本轮开始累计。若宿主不给 JS 堆读数，显示不可用。仅在当地存储可用时跨重启留存，报告由用户主动复制，不自动发送。报告不含正文、角色名、聊天标识、网址和凭据。

## 本次验收

- [创世四阶段](genesis.md#图鉴参考和前史校验)、公开扩展、普通重骰、信箱确认、章节阅读和重启回读均有 Linux 酒馆实测。独立新档一次发送和一次确认成功，重开后未重复投信。未测 Android、应用多选或长期多来源撤权。
- 输出上限为 64,000 token。16,384 与 32,000 按旧版出厂值处理，其他自定义值沿用。该参数不能保证任一模型不截断，也不负责控制正文字数。
- 构建和模块归属已核。发布前各组回归为 248、44、35、141、17、9 项。最新章节、扩展和来信专项 64 项通过。各组有重叠，本次未跑完整全库。

## ff53434 已定稿的半托管

仅改 [N04-A](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/preference-options.json)。默认和手选半托管均生效。以 2800–3200 字、主控苏荷为例，核对 `tisya_pref_narrative` 的 ACT 行。心理与停点沿用原规则，全托管、仅润色、零代写和自定义原文保留。

原文

```text
ACT:=自上轮<body>末句续接；将@U本轮输入铺展为符合苏荷档案脾性的台词|调情过招|肢体互动;
```

定稿

```text
ACT:=续接上轮<body>，写入@U本轮言行；让苏荷按脾性随局势接话、反问、过招，长场别只在开头出声；不改原意，不代作承诺、表态、泄密、亲密同意或重大决定，@U明示优先;
```
