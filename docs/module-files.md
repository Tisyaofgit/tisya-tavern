# 源码与回归入口

[返回模块一览](modules.md)

每个标题下列出负责该职责的脚本。回归入口选自对应功能的现有测试。查具体调用者时仍以静态导入、宿主事件和回归中的实际入口为准。

## BASE

宿主与生命周期

[index.js](../index.js) · [engine/host.mjs](../engine/host.mjs) · [engine/lifecycle.mjs](../engine/lifecycle.mjs) · [查询和纯工具](../engine/workspace-queries.mjs) · [合批与分发](../engine/service-batch.mjs) · [服务登记表](../engine/service-registry.mjs) · [模块引用与循环](../engine/service-modules.mjs) · [计算与检索](../engine/service-tools.mjs) · [服务调度](../engine/service-engine.mjs) · [演化](../engine/evolution.mjs) · [持续状态](../engine/workspace-program.mjs) · [engine/native-plugin.mjs](../engine/native-plugin.mjs) · [engine/controller.mjs](../engine/controller.mjs) · [engine/initialization-service.mjs](../engine/initialization-service.mjs) · [default-activation.js](../default-activation.js) · [runtime.js](../runtime.js) · [workspace-worker.js](../workspace-worker.js)

回归选读　[工作区版本](../tests/workspace-revision.test.js) · [定向刷新](../tests/workspace-changes.test.js) · [同义字段](../tests/workspace-routing.test.js) · [统一结算](../tests/workspace-settlement.test.js) · [持续状态](../tests/duration-settlement.test.js) · [tests/shell-history.test.js](../tests/shell-history.test.js) · [tests/shell-identity.test.js](../tests/shell-identity.test.js) · [tests/shell-inspection.test.js](../tests/shell-inspection.test.js) · [tests/shell-navigation.test.js](../tests/shell-navigation.test.js) · [tests/shell-phone.test.js](../tests/shell-phone.test.js)

## STORE

工作区与事务

[engine/runtime.mjs](../engine/runtime.mjs) · [engine/idb-framework.mjs](../engine/idb-framework.mjs) · [engine/journal.mjs](../engine/journal.mjs) · [engine/database-snapshot.mjs](../engine/database-snapshot.mjs) · [workspace-tasks.js](../workspace-tasks.js) · [engine/projection-cache.mjs](../engine/projection-cache.mjs) · [engine/final-projection-cache.mjs](../engine/final-projection-cache.mjs) · [engine/workspace-thread.mjs](../engine/workspace-thread.mjs)

回归选读　[tests/database-snapshot.test.js](../tests/database-snapshot.test.js) · [tests/phone-workspace.test.js](../tests/phone-workspace.test.js) · [tests/reply-workspace-reuse.test.js](../tests/reply-workspace-reuse.test.js) · [tests/workspace-tasks.test.js](../tests/workspace-tasks.test.js) · [tests/worldline-package-workspace.test.js](../tests/worldline-package-workspace.test.js)

## ID

世界、原点与稳定身份

[engine/identity.mjs](../engine/identity.mjs) · [engine/record-identity.mjs](../engine/record-identity.mjs) · [engine/object-identity.mjs](../engine/object-identity.mjs) · [engine/character-identity.mjs](../engine/character-identity.mjs) · [engine/worldline-openings.mjs](../engine/worldline-openings.mjs) · [engine/worldline-story.mjs](../engine/worldline-story.mjs) · [engine/worldline-workspace.mjs](../engine/worldline-workspace.mjs) · [engine/worldline-matrix.mjs](../engine/worldline-matrix.mjs)

回归选读　[tests/assistant-matrix-identity.test.js](../tests/assistant-matrix-identity.test.js) · [tests/database-identity.test.js](../tests/database-identity.test.js) · [tests/event-chain-identity.test.js](../tests/event-chain-identity.test.js) · [tests/event-relation-identity.test.js](../tests/event-relation-identity.test.js) · [tests/global-object-identity.test.js](../tests/global-object-identity.test.js)

## USER

主控与原生身份

[user-identity-service.js](../user-identity-service.js) · [user-identity-interface.js](../user-identity-interface.js) · [engine/identity-ui.mjs](../engine/identity-ui.mjs) · [persona-slots.js](../persona-slots.js) · [engine/persona.mjs](../engine/persona.mjs) · [tables/persona.js](../tables/persona.js)

回归选读　[tests/assistant-matrix-identity.test.js](../tests/assistant-matrix-identity.test.js) · [tests/database-identity.test.js](../tests/database-identity.test.js) · [tests/event-chain-identity.test.js](../tests/event-chain-identity.test.js) · [tests/event-relation-identity.test.js](../tests/event-relation-identity.test.js) · [tests/global-object-identity.test.js](../tests/global-object-identity.test.js)

## CAST

人物目录与角色卡

[engine/shared-character-directory.mjs](../engine/shared-character-directory.mjs) · [character-group-advanced.js](../character-group-advanced.js) · [character-group-host.js](../character-group-host.js) · [character-group-new-chat.js](../character-group-new-chat.js) · [character-group-store.js](../character-group-store.js) · [character-group/advanced.js](../character-group/advanced.js) · [character-group/app.js](../character-group/app.js) · [character-group/host.js](../character-group/host.js) · [character-native-surface.js](../character-native-surface.js) · [character-delete.js](../character-delete.js) · [card-runtime.js](../card-runtime.js) · [tables/card-source.js](../tables/card-source.js) · [tables/character-scope.js](../tables/character-scope.js)

回归选读　[tests/character-delete.test.js](../tests/character-delete.test.js) · [tests/character-group-advanced.test.js](../tests/character-group-advanced.test.js) · [tests/character-group-new-chat.test.js](../tests/character-group-new-chat.test.js) · [tests/character-group-store.test.js](../tests/character-group-store.test.js) · [tests/character-knowledge-adversarial.test.js](../tests/character-knowledge-adversarial.test.js)

## WORLD

[创世玩法书](../engine/creation-book.mjs)、[蓝图空栏与玩法书编辑](../engine/atelier/genesis-books.js)、[写卡台回归](../tests/creation-book.test.js)、[创世表单注册](../engine/genesis-forms.mjs)、[前史和关联人物](../engine/atelier/genesis-cast.mjs)、[蓝图分项](../engine/atelier/genesis-catalog.mjs)、[人物手稿与审定](../engine/atelier/genesis.mjs)、[写卡台](../engine/atelier/genesis-panel.js)、[四极标签](../engine/atelier/genesis-mind.js)、[委托与审稿](../engine/atelier/genesis-commission.js)、[换路对读与返修核对](../engine/atelier/genesis-revision.mjs)、[创作重复与趋同对读](../engine/creative-variation.mjs)、[换场试演](../engine/atelier/genesis-scene.mjs)、[演绎对读](../engine/atelier/genesis-portrayal.mjs)、[手稿分段选材](../engine/atelier/genesis-materials.mjs)、[成稿交换](../engine/atelier/genesis-transfer.mjs)、[创世阶段组装](../engine/genesis-ai.mjs)、[手机选表](../engine/genesis-phone.mjs)、[写卡引导](../engine/genesis-writing.mjs)、[委托回归](../tests/workshop-genesis-ai.test.js)、[创世回归](../tests/workshop-genesis.test.js)

[工坊空间](../engine/atelier/spaces.mjs) · [对象组合](../engine/object-assemblies.mjs) · [组织授权](../engine/organization-mandates.mjs) · [世界运行](../engine/world-operations.mjs)

[角色初始化](../engine/atelier/actor-opening.mjs)、[人物开局界面](../engine/atelier/opening-panel.js)、[可见人物读取](../engine/workshop-actors.mjs)、[人物开局和宿主回归](../tests/workshop-opening.test.js)

[楼层与父格归属](../engine/atelier/floor-links.mjs)、[开图与切层](../engine/atelier/floor-panel.js)、[人模与楼层回归](../tests/workshop-floors.test.js)

[像素画布与色卡](../engine/atelier/pixel-core.mjs)、[分类与图层](../engine/atelier/pixel-spec.mjs)、[逐层合成](../engine/atelier/pixel-render.js)和[色环与部件登记](../engine/atelier/pixel-tools.js)供所有画室复用。[统一装备页](../engine/atelier/loadout-panel.js)按角色展示穿戴结果。

[类型编号与对象初始化](../engine/atelier/tokens.mjs)、[媒体用途](../engine/media-roles.mjs)、[声画工坊](../engine/atelier/salon.js)、[本机请求和头部检查](../engine/atelier/local-art.mjs)、[英文构图](../engine/atelier/art-prompts.mjs)、[地图贴图](../engine/atelier/art-textures.js)共用本机媒体库。工坊记录只保存素材引用，密钥只在打开的窗口内使用。

[建筑色卡和图层](../engine/atelier/facade.mjs)、[像素合成](../engine/atelier/house.js)与[逐格画室](../engine/atelier/pixel-desk.js)按建筑保存，只有选择公开的外观文字进入原有地图描述。回归见[画布、种子与本机请求](../tests/pixel-media.test.js)。

世界面板与整合包

[engine/atelier/art.mjs](../engine/atelier/art.mjs) · [engine/atelier/catalog.mjs](../engine/atelier/catalog.mjs) · [engine/atelier/design.mjs](../engine/atelier/design.mjs) · [engine/atelier/entry.js](../engine/atelier/entry.js) · [engine/atelier/fields.mjs](../engine/atelier/fields.mjs) · [engine/atelier/isle.mjs](../engine/atelier/isle.mjs) · [engine/atelier/poster.mjs](../engine/atelier/poster.mjs) · [engine/atelier/quay.js](../engine/atelier/quay.js) · [engine/atelier/rules.mjs](../engine/atelier/rules.mjs) · [engine/atelier/sprite.mjs](../engine/atelier/sprite.mjs) · [engine/atelier/story.mjs](../engine/atelier/story.mjs) · [engine/atelier/ui.js](../engine/atelier/ui.js) · [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs) · [workshop.js](../workshop.js)

[engine/worldline-package.mjs](../engine/worldline-package.mjs) · [engine/worldline-git.mjs](../engine/worldline-git.mjs) · [engine/worldline-registries.mjs](../engine/worldline-registries.mjs) · [engine/worldline-worldbook.mjs](../engine/worldline-worldbook.mjs) · [engine/worldline-schema.mjs](../engine/worldline-schema.mjs) · [engine/worldline-binding-editor.mjs](../engine/worldline-binding-editor.mjs) · [engine/worldline-bundle.mjs](../engine/worldline-bundle.mjs) · [engine/worldline-config.mjs](../engine/worldline-config.mjs) · [engine/worldline-renderers.mjs](../engine/worldline-renderers.mjs) · [world-seed.js](../world-seed.js) · [world-extra.js](../world-extra.js) · [tables/world-framework-editor.js](../tables/world-framework-editor.js) · [engine/world-overview.mjs](../engine/world-overview.mjs) · [engine/world-drawer.mjs](../engine/world-drawer.mjs) · [engine/world-atlas.mjs](../engine/world-atlas.mjs) · [engine/world-atlas-data.mjs](../engine/world-atlas-data.mjs) · [engine/atlas-transfer.mjs](../engine/atlas-transfer.mjs) · [engine/atlas-transfer-ui.mjs](../engine/atlas-transfer-ui.mjs) · [engine/world-atlas-style.mjs](../engine/world-atlas-style.mjs) · [engine/world-navigation.mjs](../engine/world-navigation.mjs) · [engine/world-panel-style.mjs](../engine/world-panel-style.mjs) · [engine/world-framework.mjs](../engine/world-framework.mjs)

[街区角色适配](../engine/atelier/actor-world.mjs)将定义分配给主控和居民。[技能页](../engine/atelier/actor-panel.js)按人读取、预览追加和施放。[世界行动](../engine/world-mechanics.mjs)按声明检查门槛和支付能力，接入[工单与连锁触发](../engine/trigger-plan.mjs)，[对练](../engine/atelier/duel.mjs)按回合排队。[街区适配](../engine/atelier/harbor.mjs)复用钱包、精力和背包，结算与主体操作同进退。[标签](../engine/workshop-tags.mjs)只读取各自勾选的公开字段。[账本页](../engine/atelier/ledger.js)与[编号资料预览](../engine/atelier/stage.mjs)共读经营状态，预览不会推进随机数或请求模型。回归见[资源、条件和机遇](../tests/workshop-flows.test.js)。

[资料查看](../engine/world-reading.mjs)分开显示宿主读回与本地试排。[人物分档](../engine/dossier-routing.mjs)统一人物结构并独立处理互动名额。[工坊舞台](../engine/workshop-material.mjs)只读当前分支显式开启并保存的公开地图和绑定主控状态。[对象试排](../engine/reading-book.mjs)消费已路由的可读行，持有实物只登记一次。[通用规则和体系解释](../engine/reading-rules.mjs)在世界前汇集本次试排所用的释义和已登记量尺，不改宿主快照。[字段分档](../engine/reading-profile.mjs)在授权范围内展开档案层级。[居民动机](../engine/atelier/agency.mjs)将欲望与过班行动相连。[整层布局](../engine/atelier/layout.mjs)校验物件表与落点，[装修预览](../engine/atelier/layout-editor.js)只在采用后改图。

[工坊入口](../engine/world-workshop.mjs)与分开构建（`tools/build-workshop.mjs`）使世界主页不加载画布。每次打开创建独立视图，关闭或切换会话即销毁。[地图层级](../engine/atelier/atlas.mjs)按物件实例关联 [像素画面](../engine/atelier/paint.mjs)。[初始化](../engine/atelier/studio.js)中手填和锁定字段优先，先预览再采用。[酒馆主控登记](../engine/atelier/enroll.mjs)单独复核公开文本，调用现有身份服务。原始语料不存盘。

[旅人](../engine/atelier/traveler.mjs)、[经营与战斗](../engine/atelier/game.mjs)、[街区](../engine/atelier/grid.mjs)和[居民](../engine/atelier/town.mjs)按本局规则结算。经营街区有独立的 10 × 10 布局，与分层地图共用人物和当前聊天，装修和地块不互相复制。[工坊进度](../engine/workshop-store.mjs)按层、角色和局面分行，点击保存通过同一笔 Matrix 事务提交变化。状态资料只供本地预览，关闭、纯叙事和数值不改变正文注入。合成及生图暂缓，旧绑定保留。

回归选读　[工坊存档](../tests/workshop-runtime.test.js) · [开局](../tests/workshop-design.test.js) · [地图](../tests/workshop-atlas.test.js) · [街区](../tests/workshop-grid.test.js) · [经营](../tests/workshop-game.test.js) · [tests/world-atlas.test.js](../tests/world-atlas.test.js) · [tests/world-drawer.test.js](../tests/world-drawer.test.js) · [tests/initialization-worldline.test.js](../tests/initialization-worldline.test.js) · [tests/worldline-bundle.test.js](../tests/worldline-bundle.test.js) · [tests/worldline-git.test.js](../tests/worldline-git.test.js) · [tests/worldline-journey.test.js](../tests/worldline-journey.test.js) · [tests/worldline-media-ui.test.js](../tests/worldline-media-ui.test.js)

## BOOK

世界书管理

[内置业务基础书](../engine/worldbook-foundation.mjs) · [原子字段与玩法表](../engine/worldbook-tables.mjs) · [挂载与工作区读写](../engine/worldbook-workspace.mjs) · [图鉴表单](../engine/book-tables-ui.mjs) · [日夜配色](../engine/worldbook-skin.mjs)

[engine/worldbook-program.mjs](../engine/worldbook-program.mjs) · [engine/worldbook-registry.mjs](../engine/worldbook-registry.mjs) · [对象模型与绑定](../engine/worldbook-models.mjs) · [世界书标签与定位](../engine/worldbook-tags.mjs) · [engine/worldbook-state.mjs](../engine/worldbook-state.mjs) · [engine/worldbook-types.mjs](../engine/worldbook-types.mjs) · [engine/worldbook-runtime.mjs](../engine/worldbook-runtime.mjs) · [worldbook-store.js](../worldbook-store.js) · [worldbook-batch-delete.mjs](../worldbook-batch-delete.mjs) · [worldbook-conditions.js](../worldbook-conditions.js) · [worldbook-console.js](../worldbook-console.js) · [worldbook-management.js](../worldbook-management.js) · [worldbook-order.js](../worldbook-order.js) · [worldbook/console-v2.js](../worldbook/console-v2.js) · [worldbook/console-v3.js](../worldbook/console-v3.js) · [worldbook/console-v4.js](../worldbook/console-v4.js) · [engine/builtin-book-data.mjs](../engine/builtin-book-data.mjs) · [engine/builtin-book-host.mjs](../engine/builtin-book-host.mjs) · [engine/builtin-books.mjs](../engine/builtin-books.mjs) · [engine/template-book.mjs](../engine/template-book.mjs) · [engine/template-dream-sources.mjs](../engine/template-dream-sources.mjs) · [tables/books.js](../tables/books.js)

回归选读　[内置表权限](../tests/book-native-access.test.js) · [图鉴读写](../tests/book-tables-ui.test.js) · [图鉴与宿主](../tests/shell-book-tables.test.js) · [主题](../tests/worldbook-skin.test.js) · [主题与宿主](../tests/shell-book-skin.test.js) · [tests/worldbook-program.test.js](../tests/worldbook-program.test.js) · [tests/worldbook-registry.test.js](../tests/worldbook-registry.test.js) · [tests/worldbook-state.test.js](../tests/worldbook-state.test.js) · [tests/worldbook-types.test.js](../tests/worldbook-types.test.js) · [tests/worldbook-runtime.test.js](../tests/worldbook-runtime.test.js) · [tests/worldbook-batch-delete.test.js](../tests/worldbook-batch-delete.test.js) · [tests/worldbook-condition-ui.test.js](../tests/worldbook-condition-ui.test.js) · [tests/worldbook-generation.test.js](../tests/worldbook-generation.test.js) · [tests/worldbook-native-condition-scan.test.js](../tests/worldbook-native-condition-scan.test.js) · [tests/worldbook-store.test.js](../tests/worldbook-store.test.js)

## CREATE

创世与来源采用

[engine/creation-task.mjs](../engine/creation-task.mjs) · [engine/creation-workbench.mjs](../engine/creation-workbench.mjs) · [engine/creation.mjs](../engine/creation.mjs) · [tables/genesis-prompt.js](../tables/genesis-prompt.js) · [tables/foundation/extraction-layout.js](../tables/foundation/extraction-layout.js) · [tables/foundation/extraction.js](../tables/foundation/extraction.js)

回归选读　[tests/creation-partial-workbench-ui.test.js](../tests/creation-partial-workbench-ui.test.js) · [tests/creation-reference-diagnostics.test.js](../tests/creation-reference-diagnostics.test.js) · [tests/creation-workbench-service.test.js](../tests/creation-workbench-service.test.js) · [tests/creation-workbench-ui.test.js](../tests/creation-workbench-ui.test.js) · [tests/matrix-creation-archive.test.js](../tests/matrix-creation-archive.test.js)

## FORM

统一表单与量纲

[tables/foundation/engine.js](../tables/foundation/engine.js) · [tables/foundation/catalog.js](../tables/foundation/catalog.js) · [tables/foundation/common-units.js](../tables/foundation/common-units.js) · [tables/foundation/form-vocabulary.js](../tables/foundation/form-vocabulary.js) · [tables/foundation/narrative-contract.js](../tables/foundation/narrative-contract.js) · [tables/foundation/quantity-input.js](../tables/foundation/quantity-input.js) · [tables/foundation/semantic-contract.js](../tables/foundation/semantic-contract.js) · [tables/foundation/unit-seeds.js](../tables/foundation/unit-seeds.js) · [tables/foundation-definitions.js](../tables/foundation-definitions.js) · [tables/foundation-service.js](../tables/foundation-service.js) · [tables/foundation-templates.js](../tables/foundation-templates.js) · [engine/form-controls.mjs](../engine/form-controls.mjs) · [engine/form-semantics.mjs](../engine/form-semantics.mjs) · [engine/form-template-routing.mjs](../engine/form-template-routing.mjs) · [engine/form-record-codes.mjs](../engine/form-record-codes.mjs) · [tables/form-ui.js](../tables/form-ui.js)

回归选读　[tests/form-audit.test.js](../tests/form-audit.test.js) · [tests/form-field-alias.test.js](../tests/form-field-alias.test.js) · [tests/form-fill-contract.test.js](../tests/form-fill-contract.test.js) · [tests/form-number-migration.test.js](../tests/form-number-migration.test.js) · [tests/form-single-home.test.js](../tests/form-single-home.test.js)

## MIG

格式转换与迁移

[engine/form-format-migration.mjs](../engine/form-format-migration.mjs) · [engine/story-format-migration.mjs](../engine/story-format-migration.mjs) · [engine/legacy-migration.mjs](../engine/legacy-migration.mjs)

回归选读　[tests/form-number-migration.test.js](../tests/form-number-migration.test.js) · [tests/legacy-migration.test.js](../tests/legacy-migration.test.js) · [tests/review-caption-migration.test.js](../tests/review-caption-migration.test.js) · [tests/matrix-legacy-recovery.test.js](../tests/matrix-legacy-recovery.test.js) · [tests/matrix-legacy-write-boundary.test.js](../tests/matrix-legacy-write-boundary.test.js)

## RULE

[按范围合成与热更新](../engine/influence-projection.mjs)复用计算因子、工作区和宿主生命周期。见[换源、换版与局部重算](../tests/influence-projection.test.js)。

[工坊装备与取得](../engine/atelier/loadout.mjs)把锻造、购买和自定义装备接入角色库存。[旧装备整理](../engine/atelier/equipment-migration.mjs)仅从显式预览打开。见[装备、画布与旧档回归](../tests/pixel-parts.test.js)。

[自定义类型](../engine/custom-types.mjs) · [计算因子](../engine/factor-registry.mjs) · [库存](../engine/inventory.mjs) · [生产](../engine/production.mjs) · [状态域](../engine/state-domains.mjs) · [拓扑](../engine/state-topology.mjs) · [状态转换](../engine/state-transitions.mjs) · [联动](../engine/state-linkage.mjs) · [执行依赖与合流](../engine/state-execution.mjs) · [原档变量](../engine/archive-variables.mjs) · [动作入口](../engine/action-entries.mjs) · [动作判分与核价](../engine/action-rules.mjs)

[装备注册与穿脱](../engine/equipment.mjs)共用角色属性与结算，个人库存和每日次数独立。见[槽位与换装回归](../tests/pixel-media.test.js)。

[角色注册与读取](../engine/actor-registry.mjs)检查四类定义、个人分配、叠层、冷却与收支。回归见[独立账本、错时触发和居民行动](../tests/actor-registry.test.js)。

条件与计量

[时序](../engine/timeline.mjs)按时点、阶段、优先度与速度调度。[世界时间](../engine/world-timeline.mjs)接入 Matrix 时钟、日程、周期效果与恢复。[离场排期](../engine/itineraries.mjs)按地图路程和窗口占用推进人物原档与随身物。[回合顺序](../engine/turn-order.mjs)复用同一队列。[条件与向量](../engine/condition-engine.mjs)提供三值判断和排序，[数值结算](../engine/settlement.mjs)复用整数账户及移动规则，[资料槽](../engine/material-slots.mjs)在授权后按条件选择来源。

[tables/condition-service.js](../tables/condition-service.js) · [tables/condition-editor.js](../tables/condition-editor.js) · [tables/condition-form.js](../tables/condition-form.js) · [tables/condition-rules.js](../tables/condition-rules.js) · [tables/condition-runtime.js](../tables/condition-runtime.js) · [tables/conditions.js](../tables/conditions.js) · [tables/state-event-rules.js](../tables/state-event-rules.js) · [tables/state-form.js](../tables/state-form.js) · [tables/state-formulas.js](../tables/state-formulas.js) · [tables/state-registry.js](../tables/state-registry.js) · [tables/media-condition.mjs](../tables/media-condition.mjs) · [engine/rule-references.mjs](../engine/rule-references.mjs) · [engine/mechanical_runtime.mjs](../engine/mechanical_runtime.mjs) · [engine/math.mjs](../engine/math.mjs) · [engine/random.mjs](../engine/random.mjs) · [engine/business.mjs](../engine/business.mjs) · [engine/effect-runtime.mjs](../engine/effect-runtime.mjs) · [engine/asset-accounts.mjs](../engine/asset-accounts.mjs)

回归选读　[tests/condition-rules.test.js](../tests/condition-rules.test.js) · [tests/conditions.test.js](../tests/conditions.test.js) · [tests/matrix-condition-service.test.js](../tests/matrix-condition-service.test.js) · [tests/media-condition.test.js](../tests/media-condition.test.js) · [tests/tag-conditions.test.js](../tests/tag-conditions.test.js)

## TAG

标签与工坊

[engine/workshop-pack.mjs](../engine/workshop-pack.mjs) · [engine/workshop-service.mjs](../engine/workshop-service.mjs) · [engine/tag-catalog.mjs](../engine/tag-catalog.mjs) · [engine/tag-pack-ui.mjs](../engine/tag-pack-ui.mjs) · [数值维度与匹配](../engine/dimensions.mjs) · [标签统一词表](../engine/tag-vocabulary.mjs) · [标签与四极读数](../engine/tag-space.mjs) · [图形投影与时点变化](../engine/tag-motion.mjs) · [多维标签图](../engine/tag-graph.mjs) · [标签成长与方向](../engine/tag-journey.mjs) · [engine/tag-system.mjs](../engine/tag-system.mjs) · [engine/tags.mjs](../engine/tags.mjs)

回归选读　[tests/tag-space.test.js](../tests/tag-space.test.js) · [tests/workshop-pack.test.js](../tests/workshop-pack.test.js) · [tests/workshop-service.test.js](../tests/workshop-service.test.js) · [tests/matrix-tags.test.js](../tests/matrix-tags.test.js) · [维度](../tests/dimensions.test.js) · [坐标](../tests/tag-space.test.js) · [条件](../tests/dimension-gates.test.js) · [tests/offstage-life.test.js](../tests/offstage-life.test.js) · [tests/tag-conditions.test.js](../tests/tag-conditions.test.js)

## PREF

偏好、提案与审阅

[engine/main-proposals.mjs](../engine/main-proposals.mjs) · [engine/proposal-presentation.mjs](../engine/proposal-presentation.mjs) · [engine/preference-assistant-ui.mjs](../engine/preference-assistant-ui.mjs) · [engine/preference-assistant.mjs](../engine/preference-assistant.mjs) · [engine/preference-audit.mjs](../engine/preference-audit.mjs) · [engine/preference-editor.mjs](../engine/preference-editor.mjs) · [engine/preference-identity.mjs](../engine/preference-identity.mjs) · [engine/preference-packages.mjs](../engine/preference-packages.mjs) · [engine/preference-styles.mjs](../engine/preference-styles.mjs) · [engine/scene-preferences.mjs](../engine/scene-preferences.mjs) · [engine/preference-text-ui.mjs](../engine/preference-text-ui.mjs) · [engine/preferences-ui.mjs](../engine/preferences-ui.mjs) · [engine/preferences.mjs](../engine/preferences.mjs) · [engine/global-preferences.mjs](../engine/global-preferences.mjs) · [engine/user-preferences-ui.mjs](../engine/user-preferences-ui.mjs) · [tables/preferences.js](../tables/preferences.js)

回归选读　[tests/extension-preferences-ui.test.js](../tests/extension-preferences-ui.test.js) · [tests/extension-preferences.test.js](../tests/extension-preferences.test.js) · [tests/matrix-preference-editor.test.js](../tests/matrix-preference-editor.test.js) · [tests/matrix-preferences-rendering.test.js](../tests/matrix-preferences-rendering.test.js) · [tests/preference-interval.test.js](../tests/preference-interval.test.js)

## PRESET

预设与身份槽

[engine/config.mjs](../engine/config.mjs) · [engine/native-preset-layers.mjs](../engine/native-preset-layers.mjs) · [engine/native-source-layers.mjs](../engine/native-source-layers.mjs) · [engine/native-source-placement.mjs](../engine/native-source-placement.mjs) · [engine/parameter-registry.mjs](../engine/parameter-registry.mjs) · [preset-connection.js](../preset-connection.js) · [preset-fields.js](../preset-fields.js) · [preset-heart-variants.js](../preset-heart-variants.js) · [preset-hearts.js](../preset-hearts.js) · [preset-load-check.js](../preset-load-check.js) · [preset.js](../preset.js) · [builtin-preset-controls.js](../builtin-preset-controls.js) · [builtin-preset.js](../builtin-preset.js) · [config/compiler.js](../config/compiler.js) · [config/contracts.js](../config/contracts.js) · [config/host.js](../config/host.js)

回归选读　[tests/builtin-preset-controls.test.js](../tests/builtin-preset-controls.test.js) · [tests/builtin-preset-upgrade-preservation.test.js](../tests/builtin-preset-upgrade-preservation.test.js) · [tests/builtin-preset.test.js](../tests/builtin-preset.test.js) · [tests/matrix-native-preset-layers.test.js](../tests/matrix-native-preset-layers.test.js) · [tests/preset-connection.test.js](../tests/preset-connection.test.js)

## MATERIAL

资料权限与提示词

[engine/materials.mjs](../engine/materials.mjs) · [engine/record-composition.mjs](../engine/record-composition.mjs) · [engine/record-formats.mjs](../engine/record-formats.mjs) · [engine/record-source.mjs](../engine/record-source.mjs) · [engine/record-subjects.mjs](../engine/record-subjects.mjs) · [engine/record-parameters.mjs](../engine/record-parameters.mjs) · [engine/object-types.mjs](../engine/object-types.mjs) · [engine/object-registry.mjs](../engine/object-registry.mjs) · [engine/object-type-service.mjs](../engine/object-type-service.mjs) · [engine/object-types-ui.mjs](../engine/object-types-ui.mjs) · [engine/record-macros.mjs](../engine/record-macros.mjs) · [engine/record-effective.mjs](../engine/record-effective.mjs) · [engine/record-versions.mjs](../engine/record-versions.mjs) · [engine/record-pulses.mjs](../engine/record-pulses.mjs) · [engine/record-macro-session.mjs](../engine/record-macro-session.mjs) · [engine/record-macro-ui.mjs](../engine/record-macro-ui.mjs) · [engine/record-commands.mjs](../engine/record-commands.mjs) · [engine/record-triggers.mjs](../engine/record-triggers.mjs) · [engine/record-turn.mjs](../engine/record-turn.mjs) · [engine/prompt-boundary.mjs](../engine/prompt-boundary.mjs) · [engine/prompt-layers.mjs](../engine/prompt-layers.mjs) · [engine/prompt-sections.mjs](../engine/prompt-sections.mjs) · [engine/prompt-selection.mjs](../engine/prompt-selection.mjs) · [engine/material-render.mjs](../engine/material-render.mjs) · [engine/narrative-material.mjs](../engine/narrative-material.mjs) · [engine/narrative-source-policy.mjs](../engine/narrative-source-policy.mjs) · [engine/narrative-templates.mjs](../engine/narrative-templates.mjs) · [engine/narrative-values.mjs](../engine/narrative-values.mjs) · [engine/request-layers.mjs](../engine/request-layers.mjs) · [engine/system-authority.mjs](../engine/system-authority.mjs) · [engine/directive-text.mjs](../engine/directive-text.mjs) · [engine/output-config.mjs](../engine/output-config.mjs) · [engine/contractor.mjs](../engine/contractor.mjs) · [narrative-bridge.js](../narrative-bridge.js)

回归选读　[tests/record-effective.test.js](../tests/record-effective.test.js) · [tests/record-pulses.test.js](../tests/record-pulses.test.js) · [tests/native-history-fork.test.js](../tests/native-history-fork.test.js) · [tests/narrative-material-rebuild.test.js](../tests/narrative-material-rebuild.test.js) · [tests/native-display-format-material.test.js](../tests/native-display-format-material.test.js) · [tests/matrix-prompt-layers.test.js](../tests/matrix-prompt-layers.test.js) · [tests/prompt-boundary.test.js](../tests/prompt-boundary.test.js) · [tests/prompt-ending-regression.test.js](../tests/prompt-ending-regression.test.js)

## DELIVER

生成、传输与分区

[engine/generation.mjs](../engine/generation.mjs) · [engine/section-delivery.mjs](../engine/section-delivery.mjs) · [engine/section-prompt.mjs](../engine/section-prompt.mjs) · [generation-idle-guard.js](../generation-idle-guard.js) · [generation-operation.js](../generation-operation.js) · [generation-visuals.js](../generation-visuals.js) · [config/text-transport.js](../config/text-transport.js) · [config/transport-modes.js](../config/transport-modes.js) · [config/transport-response.js](../config/transport-response.js) · [config/universal-transport.js](../config/universal-transport.js) · [config/main-response.js](../config/main-response.js) · [config/private-response.js](../config/private-response.js) · [config/stream-response.js](../config/stream-response.js) · [config/tool-response-state.js](../config/tool-response-state.js) · [config/tool-history.js](../config/tool-history.js) · [config/tool-text-mode.js](../config/tool-text-mode.js) · [config/wire-contract.js](../config/wire-contract.js) · [streaming-message.js](../streaming-message.js) · [task-envelope.js](../task-envelope.js) · [native-mvu-wire.js](../native-mvu-wire.js)

回归选读　[tests/extension-generation.test.js](../tests/extension-generation.test.js) · [tests/extension-world.test.js](../tests/extension-world.test.js) · [tests/generation-idle-guard.test.js](../tests/generation-idle-guard.test.js) · [tests/generation-operation.test.js](../tests/generation-operation.test.js) · [tests/generation-visuals.test.js](../tests/generation-visuals.test.js) · [tests/matrix-generation-ownership.test.js](../tests/matrix-generation-ownership.test.js)

## CHECK

回稿、核对与恢复

[engine/reply.mjs](../engine/reply.mjs) · [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs) · [engine/reply-recovery.mjs](../engine/reply-recovery.mjs) · [engine/review-form-document.mjs](../engine/review-form-document.mjs) · [engine/review-form-ui.mjs](../engine/review-form-ui.mjs) · [engine/review-host-actions.mjs](../engine/review-host-actions.mjs) · [engine/review-preview.mjs](../engine/review-preview.mjs) · [engine/review-workbench-ui.mjs](../engine/review-workbench-ui.mjs) · [engine/review-workflow.mjs](../engine/review-workflow.mjs) · [engine/turn-review-ui.mjs](../engine/turn-review-ui.mjs) · [engine/turn-review.mjs](../engine/turn-review.mjs) · [engine/draft-workflow.mjs](../engine/draft-workflow.mjs) · [engine/paragraph-evidence.mjs](../engine/paragraph-evidence.mjs) · [engine/paragraph-quotes.mjs](../engine/paragraph-quotes.mjs) · [engine/thought-evidence.mjs](../engine/thought-evidence.mjs) · [engine/anchor-display.mjs](../engine/anchor-display.mjs) · [reply-details.js](../reply-details.js) · [reply-formats.js](../reply-formats.js) · [reply-protocol.js](../reply-protocol.js) · [reply-records.js](../reply-records.js) · [reply-ui-original.js](../reply-ui-original.js) · [revision-ui.js](../revision-ui.js) · [revision.js](../revision.js) · [user-revision.js](../user-revision.js)

回归选读　[tests/archive-review-contract.test.js](../tests/archive-review-contract.test.js) · [tests/pet-review-ui.test.js](../tests/pet-review-ui.test.js) · [tests/review-caption-migration.test.js](../tests/review-caption-migration.test.js) · [tests/review-form-ui.test.js](../tests/review-form-ui.test.js) · [tests/review-read-performance.test.js](../tests/review-read-performance.test.js)

## PROOF

叙事来源核验

[engine/narrative-evidence.mjs](../engine/narrative-evidence.mjs)

回归选读　[tests/narrative-evidence.test.js](../tests/narrative-evidence.test.js) · [tests/story-index.test.js](../tests/story-index.test.js) · [tests/extension-sources.test.js](../tests/extension-sources.test.js)

## MEM

记忆、档案书与图鉴

[事件记忆](../engine/event-memory.mjs)

[engine/archive-lifecycle.mjs](../engine/archive-lifecycle.mjs) · [engine/archive-shelf.mjs](../engine/archive-shelf.mjs) · [engine/archive-shelf-ui.mjs](../engine/archive-shelf-ui.mjs) · [engine/archive-shelf-records.mjs](../engine/archive-shelf-records.mjs) · [engine/archive-reader.mjs](../engine/archive-reader.mjs) · [engine/archive-record-projector.mjs](../engine/archive-record-projector.mjs) · [engine/archive.mjs](../engine/archive.mjs) · [engine/object-archive-book.mjs](../engine/object-archive-book.mjs) · [engine/object-archive.mjs](../engine/object-archive.mjs) · [engine/chat-archive-book.mjs](../engine/chat-archive-book.mjs) · [engine/field-history.mjs](../engine/field-history.mjs) · [engine/memory-status.mjs](../engine/memory-status.mjs) · [engine/codex-character-view.mjs](../engine/codex-character-view.mjs) · [archive-link-diagnostic.js](../archive-link-diagnostic.js) · [archive-links.mjs](../archive-links.mjs) · [tables/archive-access.js](../tables/archive-access.js) · [tables/archive-book-entries.js](../tables/archive-book-entries.js) · [tables/archive-prefix.js](../tables/archive-prefix.js) · [tables/atlas-style.js](../tables/atlas-style.js) · [tables/atlas-ui.js](../tables/atlas-ui.js) · [tables/atlas.js](../tables/atlas.js) · [tables/matrix-atlas.js](../tables/matrix-atlas.js) · [tables/atlas-index-catalog.mjs](../tables/atlas-index-catalog.mjs) · [tables/matrix-atlas-index.mjs](../tables/matrix-atlas-index.mjs)

回归选读　[tests/archive-atlas-ui.test.js](../tests/archive-atlas-ui.test.js) · [tests/archive-lifecycle.test.js](../tests/archive-lifecycle.test.js) · [tests/archive-link-diagnostic.test.js](../tests/archive-link-diagnostic.test.js) · [tests/archive-links.test.js](../tests/archive-links.test.js) · [tests/archive-products-consumption.test.js](../tests/archive-products-consumption.test.js)

## HISTORY

历史与正文接续

[engine/history-backfill.mjs](../engine/history-backfill.mjs) · [engine/history-layers.mjs](../engine/history-layers.mjs) · [engine/history-notice.mjs](../engine/history-notice.mjs) · [engine/review-history.mjs](../engine/review-history.mjs) · [engine/message-identity.mjs](../engine/message-identity.mjs) · [engine/chat-transcript.mjs](../engine/chat-transcript.mjs) · [engine/narrative-recall.mjs](../engine/narrative-recall.mjs) · [engine/recall-ranking.mjs](../engine/recall-ranking.mjs) · [tables/history-batch-ui.js](../tables/history-batch-ui.js) · [tables/history-batch.js](../tables/history-batch.js) · [config/history-context.js](../config/history-context.js)

回归选读　[tests/field-history.test.js](../tests/field-history.test.js) · [tests/history-backfill.test.js](../tests/history-backfill.test.js) · [tests/history-batch.test.js](../tests/history-batch.test.js) · [tests/history-context.test.js](../tests/history-context.test.js) · [tests/history-layers.test.js](../tests/history-layers.test.js)

## MIND

角色知情与关系

[知识证据](../engine/knowledge-evidence.mjs) · [知识检索](../engine/knowledge-retrieval.mjs) · [披露条件](../engine/knowledge-disclosure.mjs) · [可见图鉴](../engine/knowledge-atlas.mjs)

[engine/character-knowledge.mjs](../engine/character-knowledge.mjs) · [engine/relation-attitudes.mjs](../engine/relation-attitudes.mjs) · [engine/character-age.mjs](../engine/character-age.mjs) · [engine/character-agenda.mjs](../engine/character-agenda.mjs)

回归选读　[tests/character-knowledge-adversarial.test.js](../tests/character-knowledge-adversarial.test.js) · [tests/character-knowledge-projection.test.js](../tests/character-knowledge-projection.test.js) · [tests/relation-attitudes.test.js](../tests/relation-attitudes.test.js)

## LIFE

场外推进与时间

[活动池](../engine/activity-pools.mjs) · [事件池](../engine/event-pools.mjs) · [任务事件](../engine/quest-events.mjs)

[engine/offstage-life.mjs](../engine/offstage-life.mjs) · [engine/fate-effects.mjs](../engine/fate-effects.mjs) · [engine/physiology-clocks.mjs](../engine/physiology-clocks.mjs) · [engine/physiology-features.mjs](../engine/physiology-features.mjs) · [tables/progression-prompt.js](../tables/progression-prompt.js) · [engine/world-clock.mjs](../engine/world-clock.mjs)

回归选读　[tests/offstage-life.test.js](../tests/offstage-life.test.js) · [tests/fate-atlas.test.js](../tests/fate-atlas.test.js) · [tests/fate-effects.test.js](../tests/fate-effects.test.js)

## PLAN

设计规划与长篇

[engine/arc-design.mjs](../engine/arc-design.mjs) · [engine/arc-writing.mjs](../engine/arc-writing.mjs) · [engine/story-index.mjs](../engine/story-index.mjs) · [engine/companion-policy.mjs](../engine/companion-policy.mjs) · [engine/companion-prompt.mjs](../engine/companion-prompt.mjs) · [engine/companion-service.mjs](../engine/companion-service.mjs) · [phone-companion.js](../phone-companion.js)

回归选读　[tests/companion.test.js](../tests/companion.test.js) · [tests/story-index.test.js](../tests/story-index.test.js)

## AUX

论坛、弹幕和小剧场

[题材与口味排期](../engine/extension-topics.mjs) · [标签编辑器](../extension-topic-editor.js) · [engine/extension-generation.mjs](../engine/extension-generation.mjs) · [engine/extension-source-book.mjs](../engine/extension-source-book.mjs) · [engine/extension-source-defaults.mjs](../engine/extension-source-defaults.mjs) · [engine/extension-sources.mjs](../engine/extension-sources.mjs) · [engine/extension-world.mjs](../engine/extension-world.mjs) · [engine/forum-interactions.mjs](../engine/forum-interactions.mjs) · [engine/theater.mjs](../engine/theater.mjs) · [extension-host.mjs](../extension-host.mjs) · [extension-preferences-ui.mjs](../extension-preferences-ui.mjs) · [extension-preferences.mjs](../extension-preferences.mjs) · [extension-presentation.mjs](../extension-presentation.mjs) · [extension-source-settings.js](../extension-source-settings.js) · [forum-interactions.js](../forum-interactions.js) · [danmaku-replay.js](../danmaku-replay.js) · [theater-fabric.js](../theater-fabric.js) · [theater-view.js](../theater-view.js) · [floor-extensions.js](../floor-extensions.js)

回归选读　[tests/extension-generation.test.js](../tests/extension-generation.test.js) · [tests/extension-host-ui.test.js](../tests/extension-host-ui.test.js) · [tests/extension-host.test.js](../tests/extension-host.test.js) · [tests/extension-preferences-ui.test.js](../tests/extension-preferences-ui.test.js) · [tests/extension-preferences.test.js](../tests/extension-preferences.test.js)

## MAIL

旅途通讯

[engine/journey-mail-receipt.mjs](../engine/journey-mail-receipt.mjs) · [engine/journey-mail-reviewed.mjs](../engine/journey-mail-reviewed.mjs) · [engine/journey-mail-roll.mjs](../engine/journey-mail-roll.mjs) · [engine/journey-mail-store.mjs](../engine/journey-mail-store.mjs) · [journey-mail-source.js](../journey-mail-source.js) · [journey-mail-turn.js](../journey-mail-turn.js) · [journey-mail/fields.mjs](../journey-mail/fields.mjs) · [journey-mail/item-icons.mjs](../journey-mail/item-icons.mjs) · [journey-mail/media.mjs](../journey-mail/media.mjs) · [journey-mail/view.mjs](../journey-mail/view.mjs)

回归选读　[tests/journey-mail-dispatch.test.js](../tests/journey-mail-dispatch.test.js) · [tests/journey-mail-roll.test.js](../tests/journey-mail-roll.test.js) · [tests/journey-mail-source.test.js](../tests/journey-mail-source.test.js) · [tests/journey-mail-store.test.js](../tests/journey-mail-store.test.js) · [tests/journey-mail-view.test.js](../tests/journey-mail-view.test.js)

## PHONE

手机工作区与联络

[engine/phone-multimedia.mjs](../engine/phone-multimedia.mjs) · [phone-charm.js](../phone-charm.js) · [phone-media-ui.js](../phone-media-ui.js)

[engine/phone-archive-ui.mjs](../engine/phone-archive-ui.mjs) · [engine/phone-bootstrap.mjs](../engine/phone-bootstrap.mjs) · [engine/phone-database.mjs](../engine/phone-database.mjs) · [engine/phone-directory.mjs](../engine/phone-directory.mjs) · [engine/phone-form-contract.mjs](../engine/phone-form-contract.mjs) · [engine/phone-form-profile.mjs](../engine/phone-form-profile.mjs) · [engine/phone-origin-status.mjs](../engine/phone-origin-status.mjs) · [engine/phone-prompt.mjs](../engine/phone-prompt.mjs) · [engine/phone-sheet.mjs](../engine/phone-sheet.mjs) · [engine/phone-targets.mjs](../engine/phone-targets.mjs) · [engine/phone-workspace.mjs](../engine/phone-workspace.mjs) · [phone-app.mjs](../phone-app.mjs) · [phone-core.mjs](../phone-core.mjs) · [phone-life-config.mjs](../phone-life-config.mjs) · [phone-life/assets.mjs](../phone-life/assets.mjs) · [phone-life/business-ui.mjs](../phone-life/business-ui.mjs) · [phone-life/core.mjs](../phone-life/core.mjs) · [phone-life/display.mjs](../phone-life/display.mjs) · [phone-life/host-app.mjs](../phone-life/host-app.mjs) · [phone-life/life-extended.mjs](../phone-life/life-extended.mjs) · [phone-life/media-archive.mjs](../phone-life/media-archive.mjs) · [phone-life/media-rules.mjs](../phone-life/media-rules.mjs) · [phone-life/media-ui.mjs](../phone-life/media-ui.mjs) · [phone-life/photo-editor.mjs](../phone-life/photo-editor.mjs) · [phone-life/playback.mjs](../phone-life/playback.mjs) · [phone-life/presentation-media.mjs](../phone-life/presentation-media.mjs) · [phone-life/record-id.mjs](../phone-life/record-id.mjs) · [phone-life/social-rules.mjs](../phone-life/social-rules.mjs) · [phone-life/social.mjs](../phone-life/social.mjs) · [phone-life/style.mjs](../phone-life/style.mjs) · [phone-life/theme-ui.mjs](../phone-life/theme-ui.mjs) · [phone-life/time-view.mjs](../phone-life/time-view.mjs) · [phone-life/utility-views.mjs](../phone-life/utility-views.mjs) · [phone-origin-navigation.mjs](../phone-origin-navigation.mjs) · [phone-protocol.mjs](../phone-protocol.mjs) · [phone-shell.mjs](../phone-shell.mjs) · [phone-desk.js](../phone-desk.js) · [phone-turn-host.js](../phone-turn-host.js)

回归选读　[tests/phone-multimedia.test.js](../tests/phone-multimedia.test.js) · [tests/phone-desk.test.js](../tests/phone-desk.test.js) · [tests/phone-entry-hydration-scope.test.js](../tests/phone-entry-hydration-scope.test.js) · [tests/phone-entry-switch.test.js](../tests/phone-entry-switch.test.js) · [tests/phone-database-host.test.js](../tests/phone-database-host.test.js) · [tests/phone-database.test.js](../tests/phone-database.test.js)

## APPS

生活应用与社交

[social-communication.mjs](../social-communication.mjs) · [social-core.mjs](../social-core.mjs) · [social-media.mjs](../social-media.mjs) · [social-public.mjs](../social-public.mjs) · [social-suite-core.mjs](../social-suite-core.mjs)

回归选读　[tests/phone-life-config.test.js](../tests/phone-life-config.test.js) · [tests/phone-life-full.test.js](../tests/phone-life-full.test.js) · [tests/phone-life-host-dom.test.js](../tests/phone-life-host-dom.test.js) · [tests/phone-life-host.test.js](../tests/phone-life-host.test.js) · [tests/phone-life-media-dom.test.js](../tests/phone-life-media-dom.test.js)

## JOURNEY

旅程与命途

[engine/journey-orbs.mjs](../engine/journey-orbs.mjs) · [engine/journey-panels.mjs](../engine/journey-panels.mjs) · [engine/journey-projection.mjs](../engine/journey-projection.mjs) · [engine/journey-status.mjs](../engine/journey-status.mjs) · [engine/journey-tooltip.mjs](../engine/journey-tooltip.mjs) · [engine/fate-atlas.mjs](../engine/fate-atlas.mjs) · [engine/worldline-panel-runtime.mjs](../engine/worldline-panel-runtime.mjs) · [engine/worldline-ui.mjs](../engine/worldline-ui.mjs)

[engine/fate-turn.mjs](../engine/fate-turn.mjs) · [status/chapters.js](../status/chapters.js) · [status/fate-guide.js](../status/fate-guide.js) · [status/field-bank.js](../status/field-bank.js) · [status/folio-art.js](../status/folio-art.js) · [status/folio-reader.js](../status/folio-reader.js) · [status/folio-state.js](../status/folio-state.js) · [status/folio.js](../status/folio.js) · [status/volumes.js](../status/volumes.js) · [engine/heart-host.mjs](../engine/heart-host.mjs) · [engine/heart-store.mjs](../engine/heart-store.mjs) · [status/view.js](../status/view.js) · [status/editor.js](../status/editor.js) · [status/config.js](../status/config.js) · [status/art.js](../status/art.js) · [status/catalog.js](../status/catalog.js)

回归选读　[tests/fate-turn.test.js](../tests/fate-turn.test.js) · [tests/heart-status.test.js](../tests/heart-status.test.js) · [tests/journey-mail-dispatch.test.js](../tests/journey-mail-dispatch.test.js) · [tests/journey-mail-roll.test.js](../tests/journey-mail-roll.test.js) · [tests/journey-mail-source.test.js](../tests/journey-mail-source.test.js) · [tests/journey-mail-store.test.js](../tests/journey-mail-store.test.js) · [tests/journey-mail-view.test.js](../tests/journey-mail-view.test.js)

## MEDIA

素材、媒体与音频

[engine/kokoro-layout.mjs](../engine/kokoro-layout.mjs) · [engine/kokoro-ort.mjs](../engine/kokoro-ort.mjs) · [engine/kokoro-worker.mjs](../engine/kokoro-worker.mjs) · [engine/local-voice.mjs](../engine/local-voice.mjs) · [engine/media-reader.mjs](../engine/media-reader.mjs) · [engine/offline-voice.mjs](../engine/offline-voice.mjs) · [engine/synthesis-net.mjs](../engine/synthesis-net.mjs) · [engine/synthesis-profiles.mjs](../engine/synthesis-profiles.mjs) · [engine/synthesis-ui.mjs](../engine/synthesis-ui.mjs) · [engine/voice-recipe.mjs](../engine/voice-recipe.mjs)

[engine/media-cache.mjs](../engine/media-cache.mjs) · [engine/media-database.mjs](../engine/media-database.mjs) · [engine/media-form-contract.mjs](../engine/media-form-contract.mjs) · [engine/media-manager-ui.mjs](../engine/media-manager-ui.mjs) · [engine/media-sources.mjs](../engine/media-sources.mjs) · [engine/music-sources.mjs](../engine/music-sources.mjs) · [engine/world-sound.mjs](../engine/world-sound.mjs) · [engine/music-player.mjs](../engine/music-player.mjs) · [engine/management-style.mjs](../engine/management-style.mjs) · [engine/audio-controller.mjs](../engine/audio-controller.mjs) · [media-atlas-ui.js](../media-atlas-ui.js) · [media-atlas.js](../media-atlas.js) · [media-contract.js](../media-contract.js) · [bubble-audio.js](../bubble-audio.js) · [touch-audio.js](../touch-audio.js) · [rendering-resources.js](../rendering-resources.js)

回归选读　[tests/world-sound.test.js](../tests/world-sound.test.js) · [tests/media-age-binding.test.js](../tests/media-age-binding.test.js) · [tests/media-atlas-ui.test.js](../tests/media-atlas-ui.test.js) · [tests/media-atlas.test.js](../tests/media-atlas.test.js) · [tests/media-condition.test.js](../tests/media-condition.test.js) · [tests/media-database.test.js](../tests/media-database.test.js)

## READ

阅读、书签与区块

[标题与已登记区块混排](../tests/story-block-renderer.test.js) · [选段与复制](../tests/paragraph-actions.test.js) · [字面标题计数](../tests/native-render-diagnostic.test.js)

[chapter-gallery.js](../chapter-gallery.js) · [chapter-library.js](../chapter-library.js) · [engine/reading-bookmarks.mjs](../engine/reading-bookmarks.mjs) · [engine/story-block-renderer.mjs](../engine/story-block-renderer.mjs) · [engine/story-blocks.mjs](../engine/story-blocks.mjs) · [engine/display-format.mjs](../engine/display-format.mjs) · [engine/display.mjs](../engine/display.mjs) · [reading-blocks.js](../reading-blocks.js) · [reading-frame.js](../reading-frame.js) · [reading-light.js](../reading-light.js) · [reading-palette.js](../reading-palette.js) · [reading-scene.js](../reading-scene.js) · [reader-compat.js](../reader-compat.js) · [reader-core.js](../reader-core.js) · [reader-layer.js](../reader-layer.js) · [reader-library.js](../reader-library.js) · [reader.js](../reader.js) · [prose-asides.js](../prose-asides.js) · [prose-dialogue-style.js](../prose-dialogue-style.js) · [prose-dialogue.js](../prose-dialogue.js) · [prose.js](../prose.js) · [body-content.js](../body-content.js) · [body-display-runs.js](../body-display-runs.js) · [paragraph-actions.js](../paragraph-actions.js) · [typography-core.js](../typography-core.js) · [display-cache.js](../display-cache.js) · [display-records.js](../display-records.js) · [display-repair.js](../display-repair.js) · [display-settings.js](../display-settings.js) · [display-start-prefix.js](../display-start-prefix.js) · [markdown-code.js](../markdown-code.js)

回归选读　[tests/display-extra.test.js](../tests/display-extra.test.js) · [tests/display-records.test.js](../tests/display-records.test.js) · [tests/display-repair.test.js](../tests/display-repair.test.js) · [tests/display-start-prefix.test.js](../tests/display-start-prefix.test.js) · [tests/matrix-anchor-display.test.js](../tests/matrix-anchor-display.test.js)

## NATIVE

原生卡和侧栏

[native-beauty.js](../native-beauty.js) · [native-body.js](../native-body.js) · [native-display.js](../native-display.js) · [native-panel-formatting.js](../native-panel-formatting.js) · [native-panel-source.js](../native-panel-source.js) · [native-panels.js](../native-panels.js) · [native-regex-diagnostic.js](../native-regex-diagnostic.js) · [native-render-diagnostic.js](../native-render-diagnostic.js) · [native-runtime-diagnostic.js](../native-runtime-diagnostic.js) · [panel-surface.js](../panel-surface.js) · [round-panels.js](../round-panels.js)

回归选读　[tests/matrix-native-display.test.js](../tests/matrix-native-display.test.js) · [tests/matrix-native-layer-host.test.js](../tests/matrix-native-layer-host.test.js) · [tests/matrix-native-mvu.test.js](../tests/matrix-native-mvu.test.js) · [tests/matrix-native-preset-layers.test.js](../tests/matrix-native-preset-layers.test.js) · [tests/matrix-native-source-layers.test.js](../tests/matrix-native-source-layers.test.js)

## HOME

主页、主题与动效

[home-art.js](../home-art.js) · [home-directory.js](../home-directory.js) · [home-hair-motion.js](../home-hair-motion.js) · [home-water-renderer.js](../home-water-renderer.js) · [home.js](../home.js) · [engine/global-theme.mjs](../engine/global-theme.mjs) · [engine/theme-pack.mjs](../engine/theme-pack.mjs) · [appearance-settings.js](../appearance-settings.js) · [visual-assets.js](../visual-assets.js) · [visual-core.js](../visual-core.js) · [visual-theme.js](../visual-theme.js) · [font-library.js](../font-library.js) · [font.js](../font.js) · [global-fonts.js](../global-fonts.js) · [theme-workbench.js](../theme-workbench.js) · [atmosphere-engine.js](../atmosphere-engine.js) · [atmosphere-scene.js](../atmosphere-scene.js) · [atmosphere-weather.js](../atmosphere-weather.js) · [ocean-material.js](../ocean-material.js) · [lower-water-motion.js](../lower-water-motion.js) · [emotion-catalog.js](../emotion-catalog.js) · [touch-feedback.js](../touch-feedback.js) · [control-tap-feedback.js](../control-tap-feedback.js)

回归选读　[tests/form-single-home.test.js](../tests/form-single-home.test.js) · [tests/home-art.test.js](../tests/home-art.test.js) · [tests/home-directory.test.js](../tests/home-directory.test.js) · [tests/home-water-motion.test.js](../tests/home-water-motion.test.js) · [tests/home.test.js](../tests/home.test.js)

## SETTING

导航与设置

[settings-app.js](../settings-app.js) · [settings-core.js](../settings-core.js) · [settings-home.js](../settings-home.js) · [settings-navigation.js](../settings-navigation.js) · [settings-unsaved.js](../settings-unsaved.js) · [navigation.js](../navigation.js) · [engine/ui.mjs](../engine/ui.mjs) · [ui-operation.js](../ui-operation.js) · [layout.js](../layout.js) · [floating-bounds.js](../floating-bounds.js) · [fullscreen.js](../fullscreen.js) · [assistant-app.js](../assistant-app.js) · [notebook.js](../notebook.js) · [pet.js](../pet.js)

回归选读　[tests/live-settings.test.js](../tests/live-settings.test.js) · [tests/matrix-settings-save.test.js](../tests/matrix-settings-save.test.js) · [tests/settings-home.test.js](../tests/settings-home.test.js) · [tests/settings-navigation.test.js](../tests/settings-navigation.test.js) · [tests/settings-save-surfaces.test.js](../tests/settings-save-surfaces.test.js)

## CHAT

消息、输入与行动

[engine/actions.mjs](../engine/actions.mjs) · [actions.js](../actions.js) · [chat-effects-core.js](../chat-effects-core.js) · [chat-loading.js](../chat-loading.js) · [chat-persistence-error.js](../chat-persistence-error.js) · [chat-selection.js](../chat-selection.js) · [message-cache-scheduler.js](../message-cache-scheduler.js) · [message-cache.js](../message-cache.js) · [message-cover.js](../message-cover.js) · [message-event-scheduler.js](../message-event-scheduler.js) · [message-preparation.js](../message-preparation.js) · [message-ui.js](../message-ui.js) · [input-shortcuts.js](../input-shortcuts.js) · [edit-toolbar.js](../edit-toolbar.js) · [scroll-chain.js](../scroll-chain.js) · [swipe-gestures.js](../swipe-gestures.js) · [communication.js](../communication.js) · [model.js](../model.js)

回归选读　[tests/matrix-message-identity-boundary.test.js](../tests/matrix-message-identity-boundary.test.js) · [tests/matrix-message-identity-race.test.js](../tests/matrix-message-identity-race.test.js) · [tests/matrix-message-owner-race.test.js](../tests/matrix-message-owner-race.test.js) · [tests/message-cache-scheduling.test.js](../tests/message-cache-scheduling.test.js) · [tests/message-cache-ui.test.js](../tests/message-cache-ui.test.js)

## TRACE

诊断与导出

[inspection-report.js](../inspection-report.js) · [runtime-health.js](../runtime-health.js) · [engine/context-recorder.mjs](../engine/context-recorder.mjs) · [engine/browser-download.mjs](../engine/browser-download.mjs) · [config/context-export.js](../config/context-export.js) · [config/context-inspector.js](../config/context-inspector.js)

回归选读　[tests/inspection-report.test.js](../tests/inspection-report.test.js) · [tests/shell-inspection.test.js](../tests/shell-inspection.test.js) · [tests/archive-link-diagnostic.test.js](../tests/archive-link-diagnostic.test.js) · [tests/creation-reference-diagnostics.test.js](../tests/creation-reference-diagnostics.test.js) · [tests/native-regex-diagnostic.test.js](../tests/native-regex-diagnostic.test.js)

## SHEETS

业务任务与表单面板

[tables/app.js](../tables/app.js) · [tables/assistant.js](../tables/assistant.js) · [tables/continuity.js](../tables/continuity.js) · [tables/interface-config.js](../tables/interface-config.js) · [tables/modes.js](../tables/modes.js) · [tables/native-config.js](../tables/native-config.js) · [tables/paired-preset.js](../tables/paired-preset.js) · [tables/panel.js](../tables/panel.js) · [tables/pipes.js](../tables/pipes.js) · [tables/prompts.js](../tables/prompts.js) · [tables/reconcile.js](../tables/reconcile.js) · [tables/run-view.js](../tables/run-view.js) · [tables/schema.js](../tables/schema.js) · [tables/service.js](../tables/service.js) · [tables/slots.js](../tables/slots.js) · [tables/style-rules.js](../tables/style-rules.js) · [tables/task-profiles.js](../tables/task-profiles.js) · [tables/vectors.js](../tables/vectors.js)

回归选读　[tests/form-table-id.test.js](../tests/form-table-id.test.js) · [tests/table-forms.test.js](../tests/table-forms.test.js)

## PROTOCOL

写作配置与历史协议边界

[config/authoring-mode.js](../config/authoring-mode.js) · [config/composer-draft.js](../config/composer-draft.js) · [config/core.js](../config/core.js) · [config/english-rules.js](../config/english-rules.js) · [config/initiative.js](../config/initiative.js) · [config/language.js](../config/language.js) · [config/memory-output.js](../config/memory-output.js) · [config/native-mvu.js](../config/native-mvu.js) · [config/native-protocol-guard.js](../config/native-protocol-guard.js) · [config/panel-style.js](../config/panel-style.js) · [config/rule-text.js](../config/rule-text.js) · [config/style-cards.js](../config/style-cards.js) · [config/user-voice.js](../config/user-voice.js) · [config/workflow.js](../config/workflow.js) · [onepass/creative.mjs](../onepass/creative.mjs) · [onepass/injection.mjs](../onepass/injection.mjs) · [onepass/pipes.mjs](../onepass/pipes.mjs) · [onepass/preset.mjs](../onepass/preset.mjs) · [onepass/reply.mjs](../onepass/reply.mjs) · [onepass/source.mjs](../onepass/source.mjs) · [six/host-companion-wire.mjs](../six/host-companion-wire.mjs) · [six/paragraph-contract.mjs](../six/paragraph-contract.mjs) · [six/paragraphs.mjs](../six/paragraphs.mjs) · [six/preset.mjs](../six/preset.mjs) · [six/reply.mjs](../six/reply.mjs) · [six/source.mjs](../six/source.mjs) · [engine/prose-style-policy.mjs](../engine/prose-style-policy.mjs) · [heart-contract.js](../heart-contract.js) · [protocol-code-literals.js](../protocol-code-literals.js)

回归选读　[tests/native-protocol-guard.test.js](../tests/native-protocol-guard.test.js) · [tests/phone-protocol.test.js](../tests/phone-protocol.test.js) · [tests/protocol-code-literals.test.js](../tests/protocol-code-literals.test.js) · [tests/onepass-injection.test.js](../tests/onepass-injection.test.js) · [tests/onepass-reader-routing.test.js](../tests/onepass-reader-routing.test.js)

## COMMON

共用工具与构建

[engine/common.mjs](../engine/common.mjs) · [engine/uuid.mjs](../engine/uuid.mjs) · [engine/text-search.mjs](../engine/text-search.mjs) · [engine/public-fragment.mjs](../engine/public-fragment.mjs) · [icons.js](../icons.js) · [utility-style.js](../utility-style.js)

回归选读　[tests/common-unit-registration.test.js](../tests/common-unit-registration.test.js)
