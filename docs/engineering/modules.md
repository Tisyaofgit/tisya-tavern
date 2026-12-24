# 模块一览与代码定位

[需求与验收入口](blueprint.md#需求与验收入口) · [跨模块查代码](#跨模块验收入口) · [当前待办](backlog.md)

[跨世界载入与创世委托](genesis.md) · [图鉴交互](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atlas-transfer-ui.mjs) · [对象表单](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atlas-transfer.mjs) · [存档校验](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/chat-archive-book.mjs) · [用例](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/tests/world-atlas-transfer.test.js)

[世界扩展、性能记录、刷新与半托管](handoff.md) · [入口](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/input-shortcuts.js) · [模板](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/extension-source-settings.js) · [结算](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/host.mjs) · [本机诊断](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/runtime-health.js)

[本轮实测与篇幅复核](host-retest.md#本轮创世与公开扩展) · [图鉴选材](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/genesis-panel.js) · [创世身份与前史引用](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/genesis-ai.mjs) · [公开来源](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/extension-sources.mjs) · [章节](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/chapter-library.js) · [重骰投递](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/host.mjs) · [阅读器计数](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/display.mjs)

[创世写卡台与 68 项核验](genesis.md) · [角色初始化、正式档案与外形授权](actor-opening.md) · [种族体型、十一层小人、统一装备、像素部件和多层地图](pixel-media.md) · [先行版 3c5e58d](https://github.com/Tisyaofgit/tisya-tavern/commit/3c5e58d2e43c752723c45fd9458f51e1057bae26)

[角色能力与自主行动](actor-registry.md)含四类定义、个人账本、可导入样例与居民验收。

[世界时序、条件引擎、数值结算与资料槽](timeline.md)列出各服务的源码入口和新规则接法。

[现行一览](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/docs/modules.md)逐项列出原设计取舍、当前效果和限制。[脚本反查与回归选读](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/docs/module-files.md)列出维护归属。索引随产品源码更新，手册保留[设计依据](design.md)与[后续验收](backlog.md)。

[主回复的四档与工坊](dossier-routing.md)记录了人物分档、数值与地图的发送路径和可复现例子。

整理前先在[索引提交](https://github.com/Tisyaofgit/tisya-tavern/tree/2fca8a66e344e4f63dcec65bea606bb8e97723d9/docs)核出 38 组、502 个应用脚本。第三方、试验页、工具及验证目录另计。新增、删除或移动脚本后，在产品检出执行 [归属检查](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/tools/check-module-index.mjs)。业务归属与测试范围分别核对。

## 跨模块验收入口

代码链接固定在先行版 `f990d1c`。表内列出已有入口，未完成的部分见[当前待办](backlog.md)。

| 用户操作 | 验收归属 | 相关代码 |
| --- | --- | --- |
| 规划、偏好和旧事 | CRAFT-01 至 06、PREF-01 至 07 | [长篇写作](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/arc-writing.mjs) · [复盘与偏好](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/companion-service.mjs) · [上轮与本轮](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/history-layers.mjs) · [旧事](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/narrative-recall.mjs) |
| 空档、来源与章节 | SOURCE-03、04、AUX-02、READ-06 | [世界选择](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/extension-world.mjs) · [面板注册](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/worldline-config.mjs) · [统一设置](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/extension-source-settings.js) · [楼层](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/floor-extensions.js) · [章节](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/chapter-library.js) |
| 世界、旅程与媒体 | UI-01、02、USER-16、22 | [六栏](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/world-navigation.mjs) · [星坠](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/journey-orbs.mjs) · [播放器](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/music-player.mjs) · [媒体归属](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/media-roles.mjs) · [本机画室](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/local-art.mjs) |
| 创世与稿件交换 | USER-26、29、ATLAS-01 | [栏目与批审](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/genesis-panel.js) · [创作引导](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/genesis-writing.mjs) · [注册表](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/genesis-forms.mjs) · [联络表](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/genesis-phone.mjs) · [版本交换](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/genesis-transfer.mjs) |
| 对象资料与可见性 | USER-06、19、28 | [自动分档](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/dossier-routing.mjs) · [正式资料](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/narrative-material.mjs) · [工坊增量](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/workshop-material.mjs) · [资料槽](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/material-slots.mjs) · [实发查看](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/config/context-inspector.js) |
| 时序、条件、战斗和资源 | USER-04、07、10、18、20、21 | [时序](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/timeline.mjs) · [条件与向量](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/condition-engine.mjs) · [先手](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/turn-order.mjs) · [结算](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/settlement.mjs) · [能力注册](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/actor-registry.mjs) |
| 随机开局、居民和进度 | USER-08、09、30、FATE-05 | [世界样例](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/worlds.mjs) · [抽取与骰池](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/game.mjs) · [计划选择](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/agency.mjs) · [街区](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/town.mjs) |
| 格点、换装和地图 | USER-11 至 15、22 至 25、27 | [类型编号](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/tokens.mjs) · [画布](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/pixel-core.mjs) · [装备](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/loadout.mjs) · [本地编辑](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/layout-editor.js) · [草稿与上版](https://github.com/Tisyaofgit/tisya-tavern/blob/f990d1cfd7fe7b13fa443b814514bd2c0f5886e2/engine/atelier/layout.mjs) |

### 本轮文档核对时的回归

在产品检出中用 Node 24.24.0 执行。两组分别通过 119、137 项，失败、取消和跳过均为零。覆盖现有行为，不能替代尚待实现的模型地图请求、完整媒体交付或真机测试。

```bash
node --test --test-concurrency=2 tests/{extension-world,extension-sources,story-dossiers,timeline,actor-registry,world-seed,workshop-design,workshop-pack,workshop-floors,workshop-genesis-ui,workshop-genesis-phone,workshop-genesis-transfer,pixel-media,pixel-parts,context-inspector,world-atlas-transfer}.test.js
node --test --test-concurrency=2 tests/{companion,journey-orbs,chapter-library,world-sound,workshop-game,workshop-grid,workshop-opening,workshop-genesis-ai,workshop-genesis,world-atlas,extension-source-profiles,workshop-flows}.test.js
```
