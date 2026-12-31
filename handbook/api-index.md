# 应用导出索引

[手册](README.md) · [模块分工](../docs/modules.md) · [同名导出](#同名导出)

先按名称检索已有实现，再查所属模块的用例和调用边界。箭头指向声明名与来源。`()` 表示能静态识别的函数，`class` 表示类，其他名称保留为绑定。返回对象上的方法和动态注册项须沿工厂入口查看。

索引覆盖 702 份已跟踪应用源码，其中 695 份提供具名或默认导出。共 3154 个导出入口，含 2554 个可识别的函数入口。转导出会占用一个入口。生成文件、第三方脚本、预览、工具和测试不列入。

```sh
node tools/architecture/api-index.mjs --name createServiceEngine
node tools/architecture/api-index.mjs --file engine/service-tools.mjs
node tools/architecture/api-index.mjs --lookup search
node tools/architecture/api-index.mjs --duplicates
node tools/architecture/api-index.mjs --check
node tools/architecture/api-index.mjs --write
```

名称精确匹配公开名或声明名，文件精确匹配仓库路径或文件名。`--lookup` 按部分名称和路径检索。新脚本先加入 Git 和[职责清单](../docs/module-files.md)，再重建索引。

[BASE](#base) · [STORE](#store) · [ID](#id) · [USER](#user) · [CAST](#cast) · [WORLD](#world) · [BOOK](#book) · [CREATE](#create) · [FORM](#form) · [MIG](#mig) · [RULE](#rule) · [TAG](#tag) · [PREF](#pref) · [PRESET](#preset) · [MATERIAL](#material) · [DELIVER](#deliver) · [CHECK](#check) · [PROOF](#proof) · [MEM](#mem) · [HISTORY](#history) · [MIND](#mind) · [LIFE](#life) · [PLAN](#plan) · [AUX](#aux) · [MAIL](#mail) · [PHONE](#phone) · [APPS](#apps) · [JOURNEY](#journey) · [MEDIA](#media) · [READ](#read) · [NATIVE](#native) · [HOME](#home) · [SETTING](#setting) · [CHAT](#chat) · [TRACE](#trace) · [SHEETS](#sheets) · [PROTOCOL](#protocol) · [COMMON](#common)

## BASE

[宿主与生命周期](../docs/module-files.md#base)

- [index.js](../index.js)　`registerChatSurface()`
- [engine/host.mjs](../engine/host.mjs)　`createMatrixHost()`、`yieldReplyFrame()`
- [engine/lifecycle.mjs](../engine/lifecycle.mjs)　`createDefinitionSlot()`、`createWorkspaceChanges()`、`createWorkspaceDispatcher()`、`finishMatrixGeneration()`、`mergeWorkspaceChanges()`、`watchWorkspaceChanges()`
- [engine/workspace-queries.mjs](../engine/workspace-queries.mjs)　`createWorkspaceQueries()`
- [engine/service-batch.mjs](../engine/service-batch.mjs)　`appendIndex()`、`createBatchReader()`、`createBatchWindow()`、`createJobShare()`、`createPlanCache()`、`createSerialQueue()`、`createServiceQueue()`、`createToolFlights()`、`oncePerKey()`、`pickFields()`
- [engine/service-registry.mjs](../engine/service-registry.mjs)　`normalizeFields()`、`normalizeLogic()`、`normalizeOperations()`、`orderFields`、`registerServices()`、`serviceFields`、`serviceForm()`、`serviceIndex()`、`serviceProvider()`、`slotOptions`、`workForms`
- [engine/service-modules.mjs](../engine/service-modules.mjs)　`compileServiceModules()`
- [engine/service-tools.mjs](../engine/service-tools.mjs)　`compileServiceCalculation()`、`compileServiceMatch()`、`compileServiceScore()`、`computeServiceTool()`、`createServiceScope()`、`createServiceTools()`、`mapScoreBindings()`、`serviceData`
- [engine/service-engine.mjs](../engine/service-engine.mjs)　`canonicalUses()`、`createServiceEngine()`
- [engine/evolution.mjs](../engine/evolution.mjs)　`compileEvolution()`、`compileEvolutionSlots()`、`evolutionDeclarations()`、`evolutionForms`、`normalizeEvolutionSlot()`
- [engine/workspace-program.mjs](../engine/workspace-program.mjs)　`bindDurationWorkspace()`、`createWorkspaceProgram()` ← `createServiceEngine` BASE [engine/service-engine.mjs](../engine/service-engine.mjs)
- [engine/native-plugin.mjs](../engine/native-plugin.mjs)　`NATIVE_PLUGIN_FORMAT`、`NATIVE_PLUGIN_PERMISSIONS`、`createNativePluginHost()`、`parseNativePlugin()`、`preflightNativePlugin()`、`safeProgramSummary()`
- [engine/controller.mjs](../engine/controller.mjs)　`class Controller`、`NS`、`PROMPT_KEY`、`captureMessages()`、`chatKey()`、`ensureMessages()`、`indexedStorage()`、`makeUid()`、`signature()`
- [engine/initialization-service.mjs](../engine/initialization-service.mjs)　`createInitializationService()`
- [default-activation.js](../default-activation.js)　`createDefaultActivation()`

## STORE

[工作区与事务](../docs/module-files.md#store)

- [engine/runtime.mjs](../engine/runtime.mjs)　`class Runtime`
- [engine/idb-framework.mjs](../engine/idb-framework.mjs)　`openDatabase()`、`openExistingDatabase()`、`relocateLegacyDatabase()`、`transact()`
- [engine/journal.mjs](../engine/journal.mjs)　`forkHistory()`、`inversePatch()`、`matrixChanges()`、`reconcile()`、`rewind()`
- [engine/database-snapshot.mjs](../engine/database-snapshot.mjs)　`archiveMoment()`、`databaseSnapshotAtMessage()`、`databaseSnapshotBeforeMessage()`
- [workspace-tasks.js](../workspace-tasks.js)　`createWorkspaceTasks()`
- [engine/projection-cache.mjs](../engine/projection-cache.mjs)　`constrainedWorkspace()`、`snapshotProjection()`
- [engine/final-projection-cache.mjs](../engine/final-projection-cache.mjs)　`authoritativeWorkspace()`、`compactRuntimeWorkspace()`、`createFinalProjectionCache()`
- [engine/workspace-thread.mjs](../engine/workspace-thread.mjs)　无静态导出

## ID

[世界、原点与稳定身份](../docs/module-files.md#id)

- [engine/identity.mjs](../engine/identity.mjs)　`avatarReference()`、`createStoryIdentity()`、`projectDatabaseIdentity()`、`proseIdentityReference()`、`readProseIdentity()`、`storyAvatar()`
- [engine/record-identity.mjs](../engine/record-identity.mjs)　`eventCodes()`、`identityFieldHidden()`、`nextEventNumber()`、`recordIdentityLabel()`
- [engine/object-identity.mjs](../engine/object-identity.mjs)　`OBJECT_IDENTITY_FIELDS`、`OBJECT_IDENTITY_OPTIONAL_FIELDS`、`OBJECT_IDENTITY_TERMINAL_VALUES`、`assertObjectUniqueness()`、`identityAliases()`、`identityCandidates()`、`namedIdentityTable()`、`normalizeIdentityName()` ← `normalizeIdentityName` COMMON [engine/common.mjs](../engine/common.mjs)、`objectIdentity()`
- [engine/character-identity.mjs](../engine/character-identity.mjs)　`characterDossierId()`、`characterEntityForDossier()`、`characterOrigin()`、`characterOriginChanges()`、`characterOriginValues()`、`characterProjection()`、`indexCharacterIdentities()`
- [engine/worldline-openings.mjs](../engine/worldline-openings.mjs)　`applyWorldlineOpening()`、`listWorldlineOpenings()`、`selectedWorldlineOpening()`
- [engine/worldline-story.mjs](../engine/worldline-story.mjs)　`createWorldlineStoryRuntime()`、`syncWorldlineEffects()`
- [engine/worldline-workspace.mjs](../engine/worldline-workspace.mjs)　`createWorldlineWorkspace()`
- [engine/worldline-matrix.mjs](../engine/worldline-matrix.mjs)　`createWorldlineMatrixReader()`、`resolveWorldlineRole()`、`worldlinePanelRead()`

## USER

[主控与原生身份](../docs/module-files.md#user)

- [user-identity-service.js](../user-identity-service.js)　`createIdentityService()`
- [user-identity-interface.js](../user-identity-interface.js)　`createUserIdentityInterface()`
- [engine/identity-ui.mjs](../engine/identity-ui.mjs)　`mountMatrixCreation()`、`mountMatrixIdentity()`、`mountStoryResources()`
- [persona-slots.js](../persona-slots.js)　`createNativePersonaSlotHost()`、`createPersonaSlots()`
- [engine/persona.mjs](../engine/persona.mjs)　`PERSONA_GROUPS`、`PERSONA_PATHS`、`PERSONA_TASK_LABELS`、`applyPersonaEvent()`、`initialPersona()` ← `initial`、`reducePersona()` ← `reduce`、`validatePersona()` ← `validate`
- [tables/persona.js](../tables/persona.js)　`createPersonaGateway()`、`personaDefinition()`、`personaDraft()`、`personaObjectChange()`、`personaProjection()`、`personaSnapshot()`、`personaStamp()`

## CAST

[人物目录与角色卡](../docs/module-files.md#cast)

- [engine/shared-character-directory.mjs](../engine/shared-character-directory.mjs)　`SHARED_CHARACTER_PREFIX`、`changedSharedDossiers()`、`portableCharacterField()`、`projectSharedCharacters()`、`refreshSharedCharacters()`
- [character-group-advanced.js](../character-group-advanced.js)　`createCharacterGroupAdvanced()`
- [character-group-host.js](../character-group-host.js)　`createCharacterGroupHost()`
- [character-group-new-chat.js](../character-group-new-chat.js)　`createNamedChat()`
- [character-group-store.js](../character-group-store.js)　`cardToUI()`、`characterFields`、`characterForm()`、`clone()`、`createCharacterGroupStore()`、`groupFields`、`groupPatch()`、`groupToUI()`、`stamp()`、`validateCharacter()`
- [character-group/advanced.js](../character-group/advanced.js)　无静态导出
- [character-group/app.js](../character-group/app.js)　无静态导出
- [character-group/host.js](../character-group/host.js)　无静态导出
- [character-native-surface.js](../character-native-surface.js)　`createCharacterNativeSurface()`
- [character-delete.js](../character-delete.js)　`deleteCharacterScoped()`
- [tables/card-source.js](../tables/card-source.js)　`bookAIMaterials()`、`cardAIMaterials()`、`cardDefinitionSource()`、`cardMechanisms()`、`cardScripts()`
- [tables/character-scope.js](../tables/character-scope.js)　`characterWorldbookScope()`

## WORLD

[[创世玩法书](../engine/creation-book.mjs)、[蓝图空栏与玩法书编辑](../engine/atelier/genesis-books.js)、[写卡台回归](../tests/creation-book.test.js)、[创世表单注册](../engine/genesis-forms.mjs)、[前史和关联人物](../engine/atelier/genesis-cast.mjs)、[蓝图分项](../engine/atelier/genesis-catalog.mjs)、[人物手稿与审定](../engine/atelier/genesis.mjs)、[写卡台](../engine/atelier/genesis-panel.js)、[四极标签](../engine/atelier/genesis-mind.js)、[委托与审稿](../engine/atelier/genesis-commission.js)、[换路对读与返修核对](../engine/atelier/genesis-revision.mjs)、[创作重复与趋同对读](../engine/creative-variation.mjs)、[换场试演](../engine/atelier/genesis-scene.mjs)、[演绎对读](../engine/atelier/genesis-portrayal.mjs)、[手稿分段选材](../engine/atelier/genesis-materials.mjs)、[成稿交换](../engine/atelier/genesis-transfer.mjs)、[创世阶段组装](../engine/genesis-ai.mjs)、[手机选表](../engine/genesis-phone.mjs)、[写卡引导](../engine/genesis-writing.mjs)、[委托回归](../tests/workshop-genesis-ai.test.js)、[创世回归](../tests/workshop-genesis.test.js)](../docs/module-files.md#world)

- [engine/creation-book.mjs](../engine/creation-book.mjs)　`builtinCreationBook()`、`createCreationBooks()`、`creationBook()`、`creationBookLimit`、`creationPages()`
- [engine/atelier/genesis-books.js](../engine/atelier/genesis-books.js)　`blueprintBookPages()`、`genesisBooks()`
- [engine/genesis-forms.mjs](../engine/genesis-forms.mjs)　`addGenesisBookForms()`、`genesisForms()`、`genesisTags()`、`readGenesisSheet()`
- [engine/atelier/genesis-cast.mjs](../engine/atelier/genesis-cast.mjs)　`allocations()`、`assignPerson()`、`calendar()`、`castOf()`、`dateValue()`、`dossierId`、`editionScope()`、`eras`、`historyId`、`outline()`、`placeholder()`、`relatedRows`、`relationId`、`validateNames()`、`verifyStory()`
- [engine/atelier/genesis-catalog.mjs](../engine/atelier/genesis-catalog.mjs)　`catalog`、`families`、`modules`、`objectParts`
- [engine/atelier/genesis.mjs](../engine/atelier/genesis.mjs)　`actor()`、`applyChanges()`、`applyTemplate()`、`archive()`、`assignMotif()`、`basisFor()`、`cell()`、`citeOpinions()`、`compositionStats()`、`confirmCore()`、`discussionStats()`、`draftAxis()`、`draftPins()`、`draftTags()`、`editionPerson()`、`formCount()`、`groups()`、`motifReview()`、`newDraft()`、`objectDraft()`、`opinion()`、`parseChanges()`、`partEnabled()`、`partSpec()`、`previewTemplate()`、`problem()`、`recordOpinion()`、`registerSheet()`、`review()`、`revise()`、`selectForm()`、`selectedRows()`、`setPartEnabled()`、`sheet()`、`stageChanges()`、`summary()`、`templateParts()`、`toPerson()`
- [engine/atelier/genesis-panel.js](../engine/atelier/genesis-panel.js)　`genesisPanel()`、`sample`
- [engine/atelier/genesis-mind.js](../engine/atelier/genesis-mind.js)　`mindPanel()`
- [engine/atelier/genesis-commission.js](../engine/atelier/genesis-commission.js)　`commission()`
- [engine/atelier/genesis-revision.mjs](../engine/atelier/genesis-revision.mjs)　`compareNotice()`、`directions`、`nameReview()`、`principle`、`repairReview()`、`repeatedDetails()` ← `repeatedDetails` WORLD [engine/creative-variation.mjs](../engine/creative-variation.mjs)、`reviewToggle`、`reviewVariation()` ← `reviewVariation` WORLD [engine/creative-variation.mjs](../engine/creative-variation.mjs)、`revisionAdvice()`、`revisionPanel()`、`showComparison()`、`variationRule`、`waitingNotice()`
- [engine/creative-variation.mjs](../engine/creative-variation.mjs)　`repeatedDetails()`、`reviewVariation()`、`routeQuestions()`
- [engine/atelier/genesis-scene.mjs](../engine/atelier/genesis-scene.mjs)　`rehearsal()`、`sceneHints`、`scenePanel()`
- [engine/atelier/genesis-portrayal.mjs](../engine/atelier/genesis-portrayal.mjs)　`comparePortrayal()`、`lenses`、`portrayalPanel()`、`portrayalSources()`
- [engine/atelier/genesis-materials.mjs](../engine/atelier/genesis-materials.mjs)　`materialEditor()`、`planSections()`、`sourceSections()`
- [engine/atelier/genesis-transfer.mjs](../engine/atelier/genesis-transfer.mjs)　`editionLimit`、`emptyPersonDraft()`、`exportPersonEdition()`、`previewPersonEdition()`
- [engine/genesis-ai.mjs](../engine/genesis-ai.mjs)　`canRepairDossierField()`、`createGenesisAI()`、`genesisMessages()`、`genesisReply()`、`project()`
- [engine/genesis-phone.mjs](../engine/genesis-phone.mjs)　`genesisPhoneForms()`
- [engine/genesis-writing.mjs](../engine/genesis-writing.mjs)　`formText()`、`genesisPreset()`、`goals`、`grants`、`output`、`stages`
- [engine/atelier/spaces.mjs](../engine/atelier/spaces.mjs)　`arrangeSpace()`、`brushNumber()`、`brushType()`、`checkSpace()`、`drawPlan()`、`extendSpace()`、`paintSpace()`、`permitSpace()`、`spaceDataReader()`、`spaceDiagnostics()`、`spaceFocus()`、`spaceTypes`、`surfaces`、`walkSpace()`
- [engine/object-assemblies.mjs](../engine/object-assemblies.mjs)　`assemblyDataReader()`、`assemblyDiagnostics()`、`assemblyReady()`、`compileAssemblies()`、`recordAssemblyOutput()`
- [engine/organization-mandates.mjs](../engine/organization-mandates.mjs)　`compileMandates()`、`mandateDataReader()`、`mandateDiagnostics()`
- [engine/world-operations.mjs](../engine/world-operations.mjs)　`compileWorldOperations()`、`operationsDataReader()`、`operationsDiagnostics()`
- [engine/atelier/actor-opening.mjs](../engine/atelier/actor-opening.mjs)　`openingDraft()`
- [engine/atelier/opening-panel.js](../engine/atelier/opening-panel.js)　`openingPanel()`
- [engine/workshop-actors.mjs](../engine/workshop-actors.mjs)　`workshopActors()`、`workshopObjectSources()`
- [engine/atelier/floor-links.mjs](../engine/atelier/floor-links.mjs)　`floorAt()`、`landings()`、`levelContext()`、`levelKeys()`、`linkedRoute()`、`rectangle()`
- [engine/atelier/floor-panel.js](../engine/atelier/floor-panel.js)　`entrances()`、`floorPanel()`、`materialsFor()`、`storeys()`
- [engine/atelier/pixel-core.mjs](../engine/atelier/pixel-core.mjs)　`applyPart()`、`drawInk()`、`hexColor()`、`hsv()`、`layerText()`、`normalizeLayers()`、`packPart()`、`readPart()`、`recolor()`、`registerPart()`、`removePart()`、`rgbHSV()`、`sharedNote()`、`stroke()`、`textOk()`、`wheelPosition()`
- [engine/atelier/pixel-spec.mjs](../engine/atelier/pixel-spec.mjs)　`actorBase()`、`actorFields`、`actorSpec()`、`building` ← `building` WORLD [engine/atelier/facade.mjs](../engine/atelier/facade.mjs)、`costume()`、`flatSpec()`、`saveActorArt()`、`wearableOptions()` ← `loadoutItems` RULE [engine/atelier/loadout.mjs](../engine/atelier/loadout.mjs)、`wornIds()` ← `wornIds` RULE [engine/atelier/loadout.mjs](../engine/atelier/loadout.mjs)
- [engine/atelier/pixel-render.js](../engine/atelier/pixel-render.js)　`composite()`、`figure()`、`iconSpec()`、`paintPart()`、`pixelFigure()`、`showFigure()`
- [engine/atelier/pixel-tools.js](../engine/atelier/pixel-tools.js)　`libraryTools`、`paletteTools`、`partShelf()`、`wheel()`
- [engine/atelier/loadout-panel.js](../engine/atelier/loadout-panel.js)　`loadoutPanel()`
- [engine/atelier/tokens.mjs](../engine/atelier/tokens.mjs)　`finishId()`、`finishName()`、`initializeObject()`、`skyKeys`、`token()`、`tokenById()`、`tokens`、`typeId()`、`wallKeys`
- [engine/media-roles.mjs](../engine/media-roles.mjs)　`bindMedia()`、`indexMedia()`、`mediaKey()`、`mediaReference()`、`purposes`
- [engine/atelier/salon.js](../engine/atelier/salon.js)　`createSalon()`、`prepareAssets()`
- [engine/atelier/local-art.mjs](../engine/atelier/local-art.mjs)　`connection()`、`defaults`、`english()`、`inspectModel()`、`prepare()`、`rewrite`、`sendLocal()`
- [engine/atelier/art-prompts.mjs](../engine/atelier/art-prompts.mjs)　`artPrompt()`
- [engine/atelier/art-textures.js](../engine/atelier/art-textures.js)　`textures()`
- [engine/atelier/facade.mjs](../engine/atelier/facade.mjs)　`H`、`W`、`building`、`describeHouse()`、`facade()`、`houses`、`sections`、`stroke()` ← `stroke` WORLD [engine/atelier/pixel-core.mjs](../engine/atelier/pixel-core.mjs)、`templates`
- [engine/atelier/house.js](../engine/atelier/house.js)　`drawLayer()`
- [engine/atelier/pixel-desk.js](../engine/atelier/pixel-desk.js)　`pixelDesk()`
- [engine/atelier/art.mjs](../engine/atelier/art.mjs)　`doll()`、`furniture()`、`portrait()`、`scene()`
- [engine/atelier/catalog.mjs](../engine/atelier/catalog.mjs)　`catalog`
- [engine/atelier/design.mjs](../engine/atelier/design.mjs)　`appearanceFields`、`appearanceSuggestion()`、`basic`、`changeScene()`、`colorDecor()`、`colorName()`、`interpret()`、`landscape()`、`layouts`、`looks`、`names`、`ornaments`、`outfit()`、`person()`、`prng()`、`professions`、`propose()`、`quick`、`randomize()`、`setField()`、`setLook()`、`sets`、`styleWord()`、`swatches`、`themes`、`toCast()`
- [engine/atelier/entry.js](../engine/atelier/entry.js)　`controller()`
- [engine/atelier/fields.mjs](../engine/atelier/fields.mjs)　`tables`
- [engine/atelier/isle.mjs](../engine/atelier/isle.mjs)　`H`、`W`、`draw()`、`dx`、`dy`、`hit()`、`ox`、`oy`、`painter()`、`screen()`
- [engine/atelier/poster.mjs](../engine/atelier/poster.mjs)　`poster()`
- [engine/atelier/quay.js](../engine/atelier/quay.js)　`connectParts()`、`dressed()`、`editingTown()`、`flowReport()`、`initTown()`、`knownGear()`、`partsForEquipment()`、`returnTeam()`、`saveTown()`、`showTown()`、`syncTeam()`
- [engine/atelier/rules.mjs](../engine/atelier/rules.mjs)　`arrival()`、`catalogRules`、`claim()`、`effects`、`extraSite`、`initialTrack()`、`metrics`、`palette()`、`prizes()`、`shapes`、`tones`、`unlock()`、`validate()`
- [engine/atelier/sprite.mjs](../engine/atelier/sprite.mjs)　`avatar()`、`dollRig()`、`puppet()`
- [engine/atelier/story.mjs](../engine/atelier/story.mjs)　`actorName()`、`bind()`、`choices`、`color()`、`colorWords`、`fields()`、`packet()`、`profiles()`、`records()`、`ref()`、`spec()`、`tileTitle()`
- [engine/atelier/ui.js](../engine/atelier/ui.js)　`artStats()`、`disposeArt()`、`editing()`、`floorStats()`、`genesisStats`、`locked()`、`openingStats()`、`snapshot()`
- [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)　`defaults`、`dossier()`、`fields`、`houseLabels`、`links`、`modes`、`names`、`people`、`plots`、`skill`、`worlds`
- [engine/worldline-package.mjs](../engine/worldline-package.mjs)　`WORLDLINE_PACK_FORMAT`、`parseWorldlinePack()`、`parseWorldlineYaml`、`worldlinePackAsWorkshop()`、`worldlinePackDigest()`
- [engine/worldline-git.mjs](../engine/worldline-git.mjs)　`readWorldlineGitRepository()`、`stageWorldlineGit()`
- [engine/worldline-registries.mjs](../engine/worldline-registries.mjs)　`BUILTIN_BLOCKS`、`BUILTIN_MEDIA_USES`、`batchWorldlineRegistries()`、`createBlockRegistry()`、`createMediaUseRegistry()`、`createPanelDefinitionRegistry()`、`createPanelRendererRegistry()`、`createWorldlineRegistry()`、`registerBuiltinMediaUses()`
- [engine/worldline-worldbook.mjs](../engine/worldline-worldbook.mjs)　`listWorldlineBooks()`、`manuscriptWorldbook()`、`scanWorldlineWorldbooks()`、`stageWorldlineWorldbooks()`、`worldbookTransferReport()`、`worldlineAsBook()`
- [engine/worldline-schema.mjs](../engine/worldline-schema.mjs)　`ensureWorldlineSchemas()`、`missingWorldlineSchemas()`、`worldlineFormSchemas()`、`worldlineFormTableId()`
- [engine/worldline-binding-editor.mjs](../engine/worldline-binding-editor.mjs)　`mountWorldlineBindingEditor()`、`renderSoundBindings()`
- [engine/worldline-bundle.mjs](../engine/worldline-bundle.mjs)　`mergeWorldlineBundle()`、`parseWorldlineBundle()`、`parseWorldlineZip()`、`readWorldlineZip()`、`splitWorldlineBundle()`
- [engine/worldline-config.mjs](../engine/worldline-config.mjs)　`DEFAULT_EXTRA_PLACEMENT`、`EXTRA_PANELS`、`WORLDLINE_RECORD`、`WORLDLINE_SCHEMA`、`WORLDLINE_TABLE`、`createWorldlineConfigService()`、`defaultWorldlineConfig()`、`extraLocation()`、`isExtraKey()`、`normalizeWorldlineConfig()`、`projectWorldlineConfig()`、`readWorldlineConfig()`、`worldlineChanges()`、`worldlineFromValues()`、`worldlinePromptMaterial()`、`worldlineRoleConditions()`、`worldlineValues()`
- [engine/worldline-renderers.mjs](../engine/worldline-renderers.mjs)　`registerBuiltinWorldlinePanelRenderers()`、`worldlineFieldOnlyRenderer()`
- [world-seed.js](../world-seed.js)　`createWorldSeedService()`、`mountWorldSeed()`、`worldSeedGoal()`
- [world-extra.js](../world-extra.js)　`chapterForum()`、`extraCSS`、`mountDisplayDocument()`、`mountWorldExtra()`、`publicExtensionFields()`、`publicLines()`、`publicReportNames`、`readWorldExtra()`、`splitExtraDocuments()`
- [tables/world-framework-editor.js](../tables/world-framework-editor.js)　`worldFrameworkEditor()`
- [engine/world-overview.mjs](../engine/world-overview.mjs)　`mountWorldOverview()`、`overviewStyle`
- [engine/world-drawer.mjs](../engine/world-drawer.mjs)　`mountWorldDrawer()`
- [engine/world-atlas.mjs](../engine/world-atlas.mjs)　`mountWorldAtlas()`
- [engine/world-atlas-data.mjs](../engine/world-atlas-data.mjs)　`worldAtlasData()`
- [engine/atlas-transfer.mjs](../engine/atlas-transfer.mjs)　`adaptationInput()`、`adaptationNote`、`castFields()`、`dossierDocument()`、`editablePerson()`、`fileCast()`、`parseDossier()`、`personEditPatch()`、`personImportPatch()`、`readDossierPeople()`、`receivePerson()`、`renderDossier()`、`worldCast()`
- [engine/atlas-transfer-ui.mjs](../engine/atlas-transfer-ui.mjs)　`exportPanel()`、`importPanel()`、`transferStyle`
- [engine/world-atlas-style.mjs](../engine/world-atlas-style.mjs)　`atlasStyle`
- [engine/world-navigation.mjs](../engine/world-navigation.mjs)　`worldNavigation()`
- [engine/world-panel-style.mjs](../engine/world-panel-style.mjs)　`worldPanelStyle`
- [engine/world-framework.mjs](../engine/world-framework.mjs)　`WORLD_FRAMEWORK_GROUPS`、`createWorldFrameworkService()`、`frameworkFields()`、`worldFramework()`
- [engine/atelier/actor-world.mjs](../engine/atelier/actor-world.mjs)　`actorFacts()`、`actorOptions()`、`actorRules`、`appendActors()`、`basics`、`checkRoster()`、`createRoster()`、`enableRoster()`、`fixtures`、`minutesAt()`、`playerBonus()`、`registry()`、`residentId()`、`roster`、`tidyActors()`
- [engine/atelier/actor-panel.js](../engine/atelier/actor-panel.js)　`actorPanel()`、`patchExample`、`patchSummary()`
- [engine/world-mechanics.mjs](../engine/world-mechanics.mjs)　`evaluate()` ← `evaluate` RULE [engine/condition-engine.mjs](../engine/condition-engine.mjs)、`flowContext()`、`groups`、`inspectAction()`、`methods`、`poles` ← `poles` RULE [engine/condition-engine.mjs](../engine/condition-engine.mjs)、`restoreOrder()`、`rowsInOrder()`、`settleFlow()`、`startFlow()`、`validateSystems()`
- [engine/trigger-plan.mjs](../engine/trigger-plan.mjs)　`checkPlan()`、`clockFacts()`、`runTriggers()`
- [engine/atelier/duel.mjs](../engine/atelier/duel.mjs)　`duelTurn()`、`forecast()`
- [engine/atelier/harbor.mjs](../engine/atelier/harbor.mjs)　`checkFlow()`、`contextFor()`、`execute()`、`gate()`、`harborRules`、`hookFor()`、`hooks`、`register()`、`validateHarbor()`
- [engine/workshop-tags.mjs](../engine/workshop-tags.mjs)　`workshopTags()`
- [engine/atelier/ledger.js](../engine/atelier/ledger.js)　`ledger()`
- [engine/atelier/stage.mjs](../engine/atelier/stage.mjs)　`referenceBook()`、`scenePacket()`
- [engine/world-reading.mjs](../engine/world-reading.mjs)　`mountReading()`、`readSections()`
- [engine/dossier-routing.mjs](../engine/dossier-routing.mjs)　`combineDossiers()`、`depthNames`、`dossierFields()`、`holdingOwners()`、`projectDossiers()`、`rankDossiers()`
- [engine/workshop-material.mjs](../engine/workshop-material.mjs)　`appearanceLine()`、`publicGrid()`、`publicLife()`、`shareParts`、`workshopProjection()`
- [engine/reading-book.mjs](../engine/reading-book.mjs)　`readingBook()`
- [engine/reading-rules.mjs](../engine/reading-rules.mjs)　`commonRules`、`meanings`、`readingRules()`、`scaleNotes()`、`systems`
- [engine/reading-profile.mjs](../engine/reading-profile.mjs)　`action`、`channels`、`core`、`joinAxis()`、`listing()`、`measureGroup()`、`objectTypes`、`projector()`、`tiers`
- [engine/atelier/agency.mjs](../engine/atelier/agency.mjs)　`awaken()`、`drives`、`elapse()`、`freeTime()`、`intention()`、`residentPanel()`、`seek()`、`setDrive()`、`settleResidents()`、`switchAgency()`
- [engine/atelier/layout.mjs](../engine/atelier/layout.mjs)　`acceptDesign()`、`designArea()`、`designBrief()`、`drawPlan()`、`encodeDesign()`、`growLayer()`、`localDesign()`、`planLayout()`、`rollScene()`
- [engine/atelier/layout-editor.js](../engine/atelier/layout-editor.js)　`layoutEditor()`
- [engine/world-workshop.mjs](../engine/world-workshop.mjs)　`mountWorkshop()`
- [engine/atelier/atlas.mjs](../engine/atelier/atlas.mjs)　`addFloor()`、`at()`、`atlas()`、`base()`、`brief()`、`child()`、`current()`、`defs`、`displayName()`、`edit()`、`enter()`、`exitTo()`、`floors()`、`ground()`、`inner()`、`key()`、`kindName`、`kit()`、`locateStory()`、`near()`、`noise()`、`obj()`、`packAtlas()`、`peek()`、`route()`、`sample()`、`select()`、`size()`、`skies`、`switchFloor()`、`tabletop()`、`tiles`、`turn()`、`undo()`、`valid()`、`walls`
- [engine/atelier/paint.mjs](../engine/atelier/paint.mjs)　`DX`、`DY`、`draw()`、`iconFor()`、`inverse()`、`mini()`、`pan()`、`point()`、`project()`、`surfaceSpec()`、`viewport()`、`zoom()`
- [engine/atelier/studio.js](../engine/atelier/studio.js)　`setup()`、`studio()`
- [engine/atelier/enroll.mjs](../engine/atelier/enroll.mjs)　`handoff()`、`mountEnrollment()`
- [engine/atelier/traveler.mjs](../engine/atelier/traveler.mjs)　`attributes()`、`baseAttributes()`、`calendar()`、`defaultLife()`、`goods` ← `goods` RULE [engine/atelier/loadout.mjs](../engine/atelier/loadout.mjs)、`lessons`、`lifeAction()`、`lifeInfo()`、`reward()`、`task()`、`travelerPage()`
- [engine/atelier/game.mjs](../engine/atelier/game.mjs)　`advance()`、`catalog` ← `catalog` WORLD [engine/atelier/catalog.mjs](../engine/atelier/catalog.mjs)、`check()`、`combo()`、`context()`、`defaults` ← `defaults` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`dossier()` ← `dossier` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`draw()`、`eventDeck`、`fields` ← `fields` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`fixtures` ← `fixtures` WORLD [engine/atelier/actor-world.mjs](../engine/atelier/actor-world.mjs)、`forecast()` ← `forecast` WORLD [engine/atelier/duel.mjs](../engine/atelier/duel.mjs)、`generator()`、`houseLabels` ← `houseLabels` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`key()`、`label()`、`lessons` ← `lessons` WORLD [engine/atelier/traveler.mjs](../engine/atelier/traveler.mjs)、`links` ← `links` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`modes` ← `modes` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`newPool()`、`open()`、`options()`、`people` ← `people` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`playProfile()`、`plots` ← `plots` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`skill` ← `skill` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)、`spend()`、`tagset()`、`valid()`、`worlds` ← `worlds` WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- [engine/atelier/grid.mjs](../engine/atelier/grid.mjs)　`N`、`adjacent()`、`at()`、`checkLot()`、`createMap()`、`direction`、`dirs`、`dist()`、`dock`、`door()`、`exactFree()`、`findRoom()`、`foot()`、`gridOps`、`initRoom()`、`link()`、`mapAction()`、`neighbors()`、`passInfo()`、`path()`、`peopleAt()`、`ready()`、`roadRuns()`、`step()`、`streets`、`travelRoutes()`、`valid()`、`xy()`
- [engine/atelier/town.mjs](../engine/atelier/town.mjs)　`crossing()`、`enact()`、`laws`、`live()`、`milestones`、`order()`、`ranks`、`town()`
- [engine/workshop-store.mjs](../engine/workshop-store.mjs)　`planWorkshop()`、`readWorkshopView()`、`resumeWorkshop()`、`workshopCodes`、`workshopSession()`、`worldEditions()`

## BOOK

[世界书管理](../docs/module-files.md#book)

- [engine/worldbook-foundation.mjs](../engine/worldbook-foundation.mjs)　`appendFoundations()`、`foundationChoices`、`foundationRoots`、`placeSenses`
- [engine/worldbook-tables.mjs](../engine/worldbook-tables.mjs)　`assertNativeWrites()`、`bookTableId()`、`compileBookTables()`、`planTableWrite()`、`resolveBookTables()`、`tablePage()`、`tableProjection()`、`validateStoredTables()`、`visibleBookTables()`
- [engine/worldbook-workspace.mjs](../engine/worldbook-workspace.mjs)　`createBookWorkspace()`
- [engine/book-tables-ui.mjs](../engine/book-tables-ui.mjs)　`mountBookTables()`
- [engine/worldbook-skin.mjs](../engine/worldbook-skin.mjs)　`compileBookSkin()`
- [engine/worldbook-program.mjs](../engine/worldbook-program.mjs)　`formatProgramEntry()`、`isProgramEntry()`、`parseProgramEntry()`、`parseWorldbookProgram()`
- [engine/worldbook-registry.mjs](../engine/worldbook-registry.mjs)　`assembleBookDeclarations()`、`openBookEdition()`、`registerBookReceipt()`、`stepBookStates()`
- [engine/worldbook-models.mjs](../engine/worldbook-models.mjs)　`compileBookModels()`
- [engine/worldbook-tags.mjs](../engine/worldbook-tags.mjs)　`bookTagCatalog()`、`checkBookTerms()`、`compileBookReadings()`、`compileObjectReading()`
- [engine/worldbook-state.mjs](../engine/worldbook-state.mjs)　`compileBookState()`
- [engine/worldbook-types.mjs](../engine/worldbook-types.mjs)　`compileBookTypes()`
- [engine/worldbook-runtime.mjs](../engine/worldbook-runtime.mjs)　`compileWorldbooks()`、`deliverWorldbooks()`、`preflightWorldbooks()`、`readObjectValues()`
- [worldbook-store.js](../worldbook-store.js)　`createWorldbookStore()`、`stable()` ← `stable` COMMON [engine/common.mjs](../engine/common.mjs)
- [worldbook-batch-delete.mjs](../worldbook-batch-delete.mjs)　`createWorldbookBatchDelete()`
- [worldbook-conditions.js](../worldbook-conditions.js)　`createWorldbookConditionGate()`
- [worldbook-console.js](../worldbook-console.js)　`createWorldbookConsole()`
- [worldbook-management.js](../worldbook-management.js)　`createWorldbookManagement()`
- [worldbook-order.js](../worldbook-order.js)　`finishWorldbookOrder()`、`installWorldbookOrder()`、`prepareWorldbookOrder()`
- [worldbook/console-v2.js](../worldbook/console-v2.js)　无静态导出
- [worldbook/console-v3.js](../worldbook/console-v3.js)　无静态导出
- [worldbook/console-v4.js](../worldbook/console-v4.js)　无静态导出
- [engine/builtin-book-data.mjs](../engine/builtin-book-data.mjs)　`BUILTIN_BOOKS`、`BUILTIN_BOOK_NAMES`、`BUILTIN_PACKAGE`、`CHARACTER_FORM_TEMPLATE`、`FORM_TEMPLATE_GUIDE`、`MATRIX_CREATION_CONTRACT`、`WORLD_FORM_TEMPLATE`、`builtinBookDefinitions()`、`bundledFormTemplateEntries()`
- [engine/builtin-book-host.mjs](../engine/builtin-book-host.mjs)　`createNativeBuiltinBooks()`
- [engine/builtin-books.mjs](../engine/builtin-books.mjs)　`BUILTIN_BOOK_SETTINGS`、`bundledNativeBuiltinBook()`、`createBuiltinBookInstaller()`
- [engine/template-book.mjs](../engine/template-book.mjs)　`DEFAULT_TEMPLATE_BOOK`、`TEMPLATE_GUIDE`、`applyStoryReferenceBooks()`、`bundledNativeTemplateBook()`、`bundledTemplateEntries()`、`creationTemplateText()`、`ensureTemplateBook()`、`excludeTemplateBookEntries()`、`readCreationTemplates()`、`readStoryReferenceBooks()`、`scanStoryReferenceBooks()`、`templateBookName()`、`validateStoryLibraries()`
- [engine/template-dream-sources.mjs](../engine/template-dream-sources.mjs)　`captureTemplateSources()`、`ensureTemplateNativeSource()`、`projectTemplateSources()`、`templateBatchReferences()`、`usesPromptTemplate()`
- [tables/books.js](../tables/books.js)　`MATRIX_DEFINITION_FORMAT`、`createBookGateway()`、`digest()`、`readMatrixDefinition()`、`uuid()`

## CREATE

[创世与来源采用](../docs/module-files.md#create)

- [engine/creation-task.mjs](../engine/creation-task.mjs)　`createCreationTasks()`
- [engine/creation-workbench.mjs](../engine/creation-workbench.mjs)　`creationChatText()`、`creationTaskRunning()`、`mountCreationTable()`、`mountCreationWorkbench()`、`renderCreationAcceptance()`
- [engine/creation.mjs](../engine/creation.mjs)　`CREATION_CONTRACT`、`CREATION_REPLY_CONTRACT`、`CREATION_SOURCE_POLICY`、`acceptCreationSheets()`、`createMatrixCreator()`、`prepareCreationSheets()` ← `prepareMatrixSheets` FORM [tables/foundation/engine.js](../tables/foundation/engine.js)、`validateCreationProposal()` ← `validateMatrixProposal` FORM [tables/foundation/engine.js](../tables/foundation/engine.js)
- [tables/genesis-prompt.js](../tables/genesis-prompt.js)　`GENESIS_INSTRUCTIONS`、`creationReplyRegistry()`
- [tables/foundation/extraction-layout.js](../tables/foundation/extraction-layout.js)　`checkExtractionLayout()`、`expandExtractionSection()`、`extractionHint()`、`extractionLabel()`、`visibleExtractionFields()`
- [tables/foundation/extraction.js](../tables/foundation/extraction.js)　`acceptExtraction()`、`prepareExtraction()`、`unwrapChatResponse()`

## FORM

[统一表单与量纲](../docs/module-files.md#form)

- [tables/foundation/engine.js](../tables/foundation/engine.js)　`FIRST_MENTION_TABLES`、`acceptMatrixSheets()`、`applyMatrixChanges()`、`compactFieldValue()`、`createSheetEngine()`、`existingRecordCandidates()`、`materialSheetBatch()`、`matrixInputLine()`、`matrixNewHeading()`、`matrixSheetReferenceGraph()`、`normalizeSheetLine()`、`normalizeSheetText()`、`parseConditionObservation()`、`prepareMatrixSheets()`、`reusesNamedRow()`、`sheetFieldText()`、`sheetHeading()`、`sheetLine()`、`sheetSections()`、`validateMatrixProposal()`
- [tables/foundation/catalog.js](../tables/foundation/catalog.js)　`sheetCatalog()`
- [tables/foundation/common-units.js](../tables/foundation/common-units.js)　`COMMON_UNITS`、`commonUnit()`、`unitFormInstructions`
- [tables/foundation/form-vocabulary.js](../tables/foundation/form-vocabulary.js)　`FORM_FORMAT_CONTRACT`、`MAIN_ENUM_REVIEW`、`addRegisteredUnits()`、`enumReference()`、`formVocabulary()`、`formVocabularyParts()`、`formVocabularyText()`、`formWriteSyntax`、`unitReference()`
- [tables/foundation/narrative-contract.js](../tables/foundation/narrative-contract.js)　`dialogueFieldHint`、`narrativeFormContract`、`turnDialogueHint`、`turnNarrativeContract`、`turnThoughtHint`、`unattributedDialogue()`
- [tables/foundation/quantity-input.js](../tables/foundation/quantity-input.js)　`parseQuantityNumber()`、`parseQuantityShorthand()`
- [tables/foundation/semantic-contract.js](../tables/foundation/semantic-contract.js)　`atomicSemanticContract`、`semanticSynonymContract`
- [tables/foundation/unit-seeds.js](../tables/foundation/unit-seeds.js)　`planUnitSeedImport()`、`seedUnitDefinition()`、`unitSeedOptions`
- [tables/foundation-definitions.js](../tables/foundation-definitions.js)　`FOUNDATION_DEFINITIONS`
- [tables/foundation-service.js](../tables/foundation-service.js)　`createFoundationService()`
- [tables/foundation-templates.js](../tables/foundation-templates.js)　`foundationCatalog()`、`foundationDefinition()`、`foundationSessionTemplates()`、`foundationTemplatePlan()`
- [engine/form-controls.mjs](../engine/form-controls.mjs)　`selectControl()`
- [engine/form-semantics.mjs](../engine/form-semantics.mjs)　`FIELD_HINTS`、`FIELD_MERGES`、`FORM_OWNERSHIP_CONTRACT`、`ensureFormSchemas()`、`extendSemanticCatalog()`、`missingFormSchemas()`、`semanticField()`、`semanticSchemas()`
- [engine/form-template-routing.mjs](../engine/form-template-routing.mjs)　`PHONE_APP_NAMES`、`PHONE_FORM_TEMPLATES`、`selectTemplateEntries()`、`templateProfile()`
- [engine/form-record-codes.mjs](../engine/form-record-codes.mjs)　`formNumberIndex()`、`formTableIds()`、`missingFormNumbers()`、`recordFormCode()`、`registerFormNumber()`
- [tables/form-ui.js](../tables/form-ui.js)　`formUI()`

## MIG

[格式转换与迁移](../docs/module-files.md#mig)

- [engine/form-format-migration.mjs](../engine/form-format-migration.mjs)　`applyFormMigration()`、`convertArchiveCheckpoint()`、`numberUnindexedForms()`、`previewFormMigration()`、`previewNumberCount()`
- [engine/story-format-migration.mjs](../engine/story-format-migration.mjs)　`convertStoryText()`
- [engine/legacy-migration.mjs](../engine/legacy-migration.mjs)　`legacyMediaResources()`、`migrateLegacyPreferenceConfig()`

## RULE

[[按范围合成与热更新](../engine/influence-projection.mjs)复用计算因子、工作区和宿主生命周期。见[换源、换版与局部重算](../tests/influence-projection.test.js)。](../docs/module-files.md#rule)

- [engine/influence-projection.mjs](../engine/influence-projection.mjs)　`createInfluenceReader()`、`safeInfluenceSummary()`
- [engine/atelier/loadout.mjs](../engine/atelier/loadout.mjs)　`changeLoadout()`、`defaultAdditions()`、`goods`、`loadout()`、`loadoutItems()`、`obtain()`、`priceOf()`、`wornIds()`
- [engine/atelier/equipment-migration.mjs](../engine/atelier/equipment-migration.mjs)　`equipmentReview()`、`needsGearReview()`
- [engine/custom-types.mjs](../engine/custom-types.mjs)　`compileCustomType()`、`customTypeDataReader()`、`customTypeDiagnostics()`、`openCustomType()`
- [engine/factor-registry.mjs](../engine/factor-registry.mjs)　`compileInfluenceRules()`、`createDerivedFields()`、`createMatrixFields()`、`registerCalculations()`
- [engine/inventory.mjs](../engine/inventory.mjs)　`compileInventory()`、`inventoryDataReader()`、`inventoryDiagnostics()`
- [engine/production.mjs](../engine/production.mjs)　`compileProduction()`、`productionDataReader()`、`productionDiagnostics()`
- [engine/state-domains.mjs](../engine/state-domains.mjs)　`bindStateDomains()`、`compileArchiveSelector()`、`liveArchiveFrame()`、`stateDomainsDataReader()`
- [engine/state-topology.mjs](../engine/state-topology.mjs)　`inspectStateTopology()`、`stateTopologyDataReader()`
- [engine/state-transitions.mjs](../engine/state-transitions.mjs)　`bindStateTransitions()`、`compileDuration()`、`createDurationIndex()`、`selectTransition()`、`stateTransitionsDataReader()`
- [engine/state-linkage.mjs](../engine/state-linkage.mjs)　`bindStateLinkage()`、`safeLinkageSummary()`、`stateLinkageDataReader()`
- [engine/state-execution.mjs](../engine/state-execution.mjs)　`compileStateExecution()`、`safeExecutionSummary()`
- [engine/archive-variables.mjs](../engine/archive-variables.mjs)　`archiveVariablesDataReader()`、`bindArchiveVariables()`、`createArchiveVariableReader()`、`variableWritable()`
- [engine/action-entries.mjs](../engine/action-entries.mjs)　`createActionEntries()`、`safeActionSummary()`
- [engine/action-rules.mjs](../engine/action-rules.mjs)　`compileActionRule()`
- [engine/equipment.mjs](../engine/equipment.mjs)　`carryGear()`、`changeGear()`、`checkGear()`、`equippedKeys()`、`gearFacts()`、`gearRows()`、`gearState()`、`receiveGear()`、`stockOf()`、`validateGear()`
- [engine/actor-registry.mjs](../engine/actor-registry.mjs)　`autonomousSkills()`、`beginSkill()`、`changeActor()`、`checkActor()`、`expireActor()`、`finishSkill()`、`inspectSkill()`、`readActor()`、`registerActors()`、`validateActorChange()`、`validateActors()`
- [engine/timeline.mjs](../engine/timeline.mjs)　`class Timeline`、`phase`、`precedence()`、`timePoint()`
- [engine/world-timeline.mjs](../engine/world-timeline.mjs)　`advanceWorld()`
- [engine/itineraries.mjs](../engine/itineraries.mjs)　`bindItineraries()`、`itineraryQueue()`、`itinerarySummary()`、`openItinerarySession()`
- [engine/turn-order.mjs](../engine/turn-order.mjs)　`runRound()`
- [engine/condition-engine.mjs](../engine/condition-engine.mjs)　`affinity()`、`clocks`、`combineTruth()`、`compileConditionGate()`、`compileProfileScore()`、`conditionTagId()`、`cosine()`、`decide()`、`evaluate()`、`evidenceValue()`、`poles`、`selectCandidates()`、`validKey()`、`validTag()`、`validateCondition()`、`validateVector()`
- [engine/settlement.mjs](../engine/settlement.mjs)　`changes()`、`progression()`、`quantity()`、`settleBalances()`、`transferBalances()`
- [engine/material-slots.mjs](../engine/material-slots.mjs)　`approvedEvidence()`、`collectMaterial()`、`materialSlots()`
- [tables/condition-service.js](../tables/condition-service.js)　`createConditionService()`
- [tables/condition-editor.js](../tables/condition-editor.js)　`conditionEditor()`
- [tables/condition-form.js](../tables/condition-form.js)　`CONDITION_COMPARATORS`、`compileConditionForm()`、`conditionCells()`、`conditionForm()`
- [tables/condition-rules.js](../tables/condition-rules.js)　`compileConditionRule()`、`compileEventMarks()`、`compileWorkbookConditions()`、`conditionBindings()`、`conditionInstructions()`、`evaluateConditionRule()`、`isConditionValue`、`parseConditionLiteral()`、`registerConditionNames()`、`validateConditionVocabulary()`
- [tables/condition-runtime.js](../tables/condition-runtime.js)　`CONDITION_PROVIDER`、`compileBoundRule()`、`conditionActionProposal()`、`conditionReadAccess()`、`conditionReceipts()`、`planCondition()`、`planConditionResult()`、`validateBoundRule()`
- [tables/conditions.js](../tables/conditions.js)　`CAPTURE_RULES`、`applyConditionTemplates()`、`captureRule()`、`conditionMatches()`、`phraseMatch()`、`tableCondition()`、`validateCondition()`
- [tables/state-event-rules.js](../tables/state-event-rules.js)　`parseStateEvents()`、`validateStateEvents()`
- [tables/state-form.js](../tables/state-form.js)　`readStateGrid()`、`readStateValues()`、`registerStateCatalog()`、`selectStateForm()`、`stateChangesProposal()`、`stateFormulaProposal()`、`stateGridProposal()`、`stateGrowthProposal()`、`stateValuesProposal()`、`validateStateCatalog()`
- [tables/state-formulas.js](../tables/state-formulas.js)　`STATE_SYSTEM_CONTRACT`、`compileStateFormulas()`、`evaluateStateFormula()`、`registerStateFormulas()`
- [tables/state-registry.js](../tables/state-registry.js)　`emptyStateRegistry()`、`levelStatePreset()`、`projectStateVocabulary()`、`proposeStateGrid()`、`proposeStateValues()`、`registerStateDefinitions()`、`stateFillInstructions()`、`stateGridColumns()`、`stateGridTemplate()`、`stateKind()`、`stateKindLabel()`、`validateStateRegistry()`
- [tables/media-condition.mjs](../tables/media-condition.mjs)　`normalizeMediaCondition()`
- [engine/rule-references.mjs](../engine/rule-references.mjs)　`LEGACY_DIRECTIVE_KEYS`、`RULE_REFERENCE_ALIASES`、`assertRuleReferencesNormalized()`、`normalizeRuleReferences()`
- [engine/mechanical_runtime.mjs](../engine/mechanical_runtime.mjs)　`class MechanicalError`、`OPERATOR_PARAMETERS`、`OPERATOR_SIGNATURES`、`calculateEffects()`、`calendarAddDays()`、`calendarDiff()`、`calendarFromTick()`、`calendarToTick()`、`compileExpressionNodes()`、`compileTypedValues()`、`compileUnitRatios()`、`compileWorkbookPayload()`、`computeSourceIntegrity()`、`convertUnit()`、`deriveReadOnlyProjections()`、`evaluateCompiledFormula()`、`evaluateConditionGroup()`、`evaluateExpression()`、`executeOperator()`、`executePolicy()`、`findChildren()`、`nestRecords()`、`normalizeTables()`、`resolveCell()`、`resolveRegisteredReference()`、`runCompiledMacro()`、`runMacro()`、`validateRegistrationRequirements()`
- [engine/math.mjs](../engine/math.mjs)　`class WorldClock`、`evaluate()`
- [engine/random.mjs](../engine/random.mjs)　`roll()`
- [engine/business.mjs](../engine/business.mjs)　`activePreferences()`、`appendBusiness()`、`learnPreference()`、`preference()`
- [engine/effect-runtime.mjs](../engine/effect-runtime.mjs)　`EFFECT_NAMES`、`builtinEffect()`、`createEffectRuntime()`、`validateEffect()`
- [engine/asset-accounts.mjs](../engine/asset-accounts.mjs)　`assetBalanceTarget()`

## TAG

[标签与工坊](../docs/module-files.md#tag)

- [engine/workshop-pack.mjs](../engine/workshop-pack.mjs)　`WORKSHOP_PACK_FORMAT`、`comparePackageVersions()`、`createBuiltinWorkshopRegistry()`、`createWorkshopAssembler()`、`createWorkshopRegistry()`、`manifestCodes`、`orderWorkshopPackages()`、`parseWorkshopPack()`
- [engine/workshop-service.mjs](../engine/workshop-service.mjs)　`NATIVE_OWNER`、`WORKSHOP_CONTRIBUTOR`、`WORKSHOP_OWNER`、`createWorkshopPackageService()`、`legacyPreferencePack()`、`legacyTagPack()` ← `legacyTagPack` TAG [engine/tag-system.mjs](../engine/tag-system.mjs)、`migrateLegacyPreferenceConfiguration()`、`migratePreferenceChoices()`、`workshopImpact()`、`workshopPackageRows()`、`workshopProjectionChanges()`
- [engine/tag-catalog.mjs](../engine/tag-catalog.mjs)　`TAG_TABLE_FIELDS`、`extendTagCatalog()`
- [engine/tag-pack-ui.mjs](../engine/tag-pack-ui.mjs)　`mountTagPackEditor()`
- [engine/dimensions.mjs](../engine/dimensions.mjs)　`bindDimensionFields()`、`createDimensions()`、`searchDimensions()`
- [engine/tag-vocabulary.mjs](../engine/tag-vocabulary.mjs)　`entriesOf()`、`publicTagDefinition()`、`record()`、`resolveReadings()`、`tagVocabulary()`、`text()`
- [engine/tag-space.mjs](../engine/tag-space.mjs)　`builtinCatalog`、`builtinSpace`、`checkTagTerms()`、`createTagSpace()`、`publicTagDefinition()` ← `publicTagDefinition` TAG [engine/tag-vocabulary.mjs](../engine/tag-vocabulary.mjs)、`resolveReadings()` ← `resolveReadings` TAG [engine/tag-vocabulary.mjs](../engine/tag-vocabulary.mjs)、`tagForOwner()`
- [engine/tag-motion.mjs](../engine/tag-motion.mjs)　`graphLayout()`、`graphMotion()`
- [engine/tag-graph.mjs](../engine/tag-graph.mjs)　`compileTagGraph()`、`profileReader()`
- [engine/tag-journey.mjs](../engine/tag-journey.mjs)　`compileJourney()`
- [engine/tag-system.mjs](../engine/tag-system.mjs)　`buildWorldTagPack()`、`characterCoordinates()`、`compileTagProjection()`、`coordinateMatch()`、`createTagRegistry()`、`evaluateTagConditions()`、`legacyTagPack()`、`preferenceExtensionPacks()`、`preferenceProjectionTier()`、`preferenceStrength()`、`readingOffsets()`、`tagConditionReferences()`、`tagProjectionInput()`、`tagRegistryFor()`、`validateExtensionPack()`、`worldTagChanges()`
- [engine/tags.mjs](../engine/tags.mjs)　`DEFAULT_TAGS`、`configureTags()`、`currentTags()`、`envelope()`、`envelopeTags()`、`hasEnvelopeMarkers()`、`isMatrixReply()`、`normalizeEnvelope()`、`replyEnding()`、`rewriteTagReferences()`、`tagConfiguration()`、`tagRevision()`、`validateTags()`

## PREF

[偏好、提案与审阅](../docs/module-files.md#pref)

- [engine/main-proposals.mjs](../engine/main-proposals.mjs)　`MAIN_PROPOSAL_INTERNAL_FIELDS`、`MAIN_PROPOSAL_PACK_OWNER`、`MAIN_PROPOSAL_TABLE_IDS`、`MAIN_PROPOSAL_VERSION`、`THREE_SYSTEM_MAPPING`、`acceptMainProposalRedraw()`、`extendMainProposalCatalog()`、`mainProposalReviewChanges()`、`mainProposalRows()`、`pendingMainProposalText()`、`pendingRedrawRows()`、`prepareMainProposalRedraw()`、`proposalPackId()`、`stageMainProposals()`
- [engine/proposal-presentation.mjs](../engine/proposal-presentation.mjs)　`presentMainProposal()`、`proposalCoreFields()`
- [engine/preference-assistant-ui.mjs](../engine/preference-assistant-ui.mjs)　`renderPreferenceAssistant()`
- [engine/preference-assistant.mjs](../engine/preference-assistant.mjs)　`createPreferenceAssistant()`
- [engine/preference-audit.mjs](../engine/preference-audit.mjs)　`mountPreferenceAudit()`、`readPreferenceAudit()`
- [engine/preference-editor.mjs](../engine/preference-editor.mjs)　`PREFERENCE_TEXT_TABLE`、`PREFERENCE_TEXT_VERSION`、`STYLE_PROFILE_VERSION`、`collectStyleProfile()`、`copyStyleItems()`、`extendPreferenceCatalog()`、`planningPreferenceDirections()`、`preferenceFormValues()`、`preferenceTextChanges()`、`preferenceTextFields`、`preferenceTextRows()`、`previewPreferenceText()`、`styleProfileChange()`、`styleProfileList()`、`styleTag()`
- [engine/preference-identity.mjs](../engine/preference-identity.mjs)　`PREFERENCE_GROUPS`、`USER_PREFERENCE_GROUP`、`normalizeSinglePreferenceChoiceArrays()`、`preferenceGroup()`、`preferenceTextKey()`
- [engine/preference-packages.mjs](../engine/preference-packages.mjs)　`PREFERENCE_PACKAGE_FORMAT`、`applyPreferenceImport()`、`makePreferencePackage()`、`packageEntries()`、`planPreferenceImport()`、`validatePreferencePackage()`
- [engine/preference-styles.mjs](../engine/preference-styles.mjs)　`preferenceStyles`
- [engine/scene-preferences.mjs](../engine/scene-preferences.mjs)　`sceneLength()`、`scenePreferences()`
- [engine/preference-text-ui.mjs](../engine/preference-text-ui.mjs)　`renderPreferenceText()`
- [engine/preferences-ui.mjs](../engine/preferences-ui.mjs)　`renderPreferences()`、`renderResources()`
- [engine/preferences.mjs](../engine/preferences.mjs)　`PREFERENCE_GROUPS` ← `PREFERENCE_GROUPS` PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs)、`USER_PREFERENCE_GROUP` ← `USER_PREFERENCE_GROUP` PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs)、`applyPreferences()`、`defaultPreferenceSelection()`、`effectivePreferences()`、`expandPreferenceText()`、`groupOriginalText()`、`preferenceGroup()` ← `preferenceGroup` PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs)、`preferenceOptions()`、`preferenceTextKey()` ← `preferenceTextKey` PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs)、`preferenceWishSlot()`、`replaceDirective()` ← `replaceDirective` MATERIAL [engine/directive-text.mjs](../engine/directive-text.mjs)、`resolvedPreferenceSelection()`、`selectedPreferenceText()`、`userPreferenceMaterial()`、`validatePreferenceTexts()`、`validatePreferences()`、`wishPreferences()`
- [engine/global-preferences.mjs](../engine/global-preferences.mjs)　`GLOBAL_PREFERENCE_CONTEXT`、`createGlobalPreferenceStore()`、`stageRouteFork()`
- [engine/user-preferences-ui.mjs](../engine/user-preferences-ui.mjs)　`renderStyleProfiles()`、`renderUserPreferences()`
- [tables/preferences.js](../tables/preferences.js)　`confirmedPreferenceDraft()`、`preferenceBatches()`、`preferenceMatches()`、`validateGlobalPreferences()`、`withGlobalPreferences()`

## PRESET

[预设与身份槽](../docs/module-files.md#preset)

- [engine/config.mjs](../engine/config.mjs)　`CONFIG_KEY`、`MATRIX_REVISION`、`REPLY_ENVELOPE_RULE`、`applyCompiledMessages()`、`baseline`、`compilePromptText()`、`compilePrompts()`、`configuration`、`createConfiguration()`、`identitySlots()`、`isMatrixPreset()`、`materialNames`、`matrixPreset()`、`preparePromptPlan()`
- [engine/native-preset-layers.mjs](../engine/native-preset-layers.mjs)　`createNativePresetLayers()`
- [engine/native-source-layers.mjs](../engine/native-source-layers.mjs)　`NATIVE_CARD_MACROS`、`createNativeSourceLayers()`、`wrapNativeSource()`
- [engine/native-source-placement.mjs](../engine/native-source-placement.mjs)　`NATIVE_DREAM_CLOSE`、`NATIVE_DREAM_OPEN`、`createNativeSourcePlacement()`、`insertNativeDreamSources()`
- [engine/parameter-registry.mjs](../engine/parameter-registry.mjs)　`bookTerms()`、`compileTerms()`、`createParameterRegistry()`、`gaugeTerms()`、`prepareCatalogParameters()`、`registerCatalogParameters()`、`registerWorkParameters()`、`stateTerms()`、`termQuery()`、`workContract`
- [preset-connection.js](../preset-connection.js)　`initializePresetConnection()`、`keepPresetConnection()`
- [preset-fields.js](../preset-fields.js)　`BLANK_HOST_PROMPT_FIELDS`、`LEGACY_HOST_NEW_CHAT_PROMPT`、`REASONING_SETTING_FIELDS`
- [preset-load-check.js](../preset-load-check.js)　`presetLoadMismatch()`
- [preset.js](../preset.js)　`DELIVERY_WARNING`、`heartSelection()`、`outputEnabled()`、`registerPresetProtocol()`
- [builtin-preset-controls.js](../builtin-preset-controls.js)　`createPresetUpdateController()`、`mountPresetUpdateControl()`、`presetUpdateMessage()`、`showPresetUpdateError()`
- [builtin-preset.js](../builtin-preset.js)　`BUILTIN_PRESET_NAME`、`BUILTIN_PRESET_REVISION`、`installBuiltInPreset()`
- [config/compiler.js](../config/compiler.js)　`currentConfiguration()`、`modularSource()`、`refineCompiled()`
- [config/contracts.js](../config/contracts.js)　`ARCHIVE_CONTRACT`、`GENERATION_CONTRACTS`、`MODE_CONTRACT`、`validateGeneratedTask()`
- [config/host.js](../config/host.js)　`blockPayload()`、`buildMessages()`、`createHost()`、`sealPayload()`、`validateBodyOverrides()`

## MATERIAL

[资料权限与提示词](../docs/module-files.md#material)

- [engine/materials.mjs](../engine/materials.mjs)　`extendMatrixCatalog()`、`historyArchives()`、`initializeState()`、`inspectMaterials()`、`materialFormTables()`、`materials()`、`storyPacket()`
- [engine/record-composition.mjs](../engine/record-composition.mjs)　`compileRecordComposition()`、`escapeCompositionText()`
- [engine/record-formats.mjs](../engine/record-formats.mjs)　`FORMAT_TABLE`、`bindRecordFormat()`、`checkFormatChange()`、`composeRecordView()`、`formatChange()`、`formatSchema()`、`formatsFor()`
- [engine/record-source.mjs](../engine/record-source.mjs)　`createRecordSource()`
- [engine/record-subjects.mjs](../engine/record-subjects.mjs)　`numericType()`、`recordSubjects()`、`singleSubject()`、`subjectProjection()`
- [engine/record-parameters.mjs](../engine/record-parameters.mjs)　`comparisonType()`、`defineParameter()`、`parameterSlots`
- [engine/object-types.mjs](../engine/object-types.mjs)　`compileObjectTypes()`、`validateRequirements()`
- [engine/object-registry.mjs](../engine/object-registry.mjs)　`TYPE_TABLE`、`assignmentId()`、`bookTypeView()`、`typeOptions()`、`typePatch()`、`typeRegistry()`、`typeSchema()`
- [engine/object-type-service.mjs](../engine/object-type-service.mjs)　`createObjectTypeService()`
- [engine/object-types-ui.mjs](../engine/object-types-ui.mjs)　`mountObjectTypes()`
- [engine/record-macros.mjs](../engine/record-macros.mjs)　`ROUTES`、`calendarUnit()`、`checkBookProgram()`、`checkProgram()`、`checkRouteChange()`、`compileRecordRoutes()`、`evaluateRecordRules()`、`isRecordValue()`、`parseRecordTemplate()`、`programFor()`、`readConditionFrame()`、`readDefinitions()`、`readRecordSelection()`、`readTriggerInputs()`、`recordFrameCache()`、`renderRecordRoutes()`、`routeAtPrefix()`、`routeChange()`、`routeHistoryFor()`、`routeSchema()`、`validMacroName()` ← `validName`
- [engine/record-effective.mjs](../engine/record-effective.mjs)　`effectiveIndex()`、`effectiveOps`、`numeric()`、`renameEffective()`
- [engine/record-versions.mjs](../engine/record-versions.mjs)　`addEdition()`、`editionProgram()`、`prefixEditions()`
- [engine/record-pulses.mjs](../engine/record-pulses.mjs)　`createPulsePlan()`
- [engine/record-macro-session.mjs](../engine/record-macro-session.mjs)　`createRecordMacroService()`
- [engine/record-macro-ui.mjs](../engine/record-macro-ui.mjs)　`mountRecordMacros()`
- [engine/record-commands.mjs](../engine/record-commands.mjs)　`bindTurnCommands()`、`commandOptions()`、`createNativeBookAccess()`、`invalidSource()`、`nativeBookScalar()`、`numericType()` ← `numericType` MATERIAL [engine/record-subjects.mjs](../engine/record-subjects.mjs)、`runRecordCommand()`、`validateCommand()`、`validateOperand()`、`validateStateValues()`
- [engine/record-triggers.mjs](../engine/record-triggers.mjs)　`checkComparison()`、`commandKeys()`、`comparisonType()` ← `comparisonType` MATERIAL [engine/record-parameters.mjs](../engine/record-parameters.mjs)、`compatibleComparison()`、`compileTriggerCondition()`、`conditionLimits`、`evaluateTrigger()`、`guardEventTarget()`、`matchCondition()`、`pulseAction()`、`rollTriggerDie()`、`ruleGraph()`、`ruleProjector()`、`stateActions`、`timeKeys`、`triggerCommands()`、`triggerLeaves()`、`triggerSources()`、`validRuleId()`、`validateRule()`、`validateStateTriggers()`、`validateTrigger()`
- [engine/record-turn.mjs](../engine/record-turn.mjs)　`runRecordTurn()`、`turnReference()`
- [engine/prompt-boundary.mjs](../engine/prompt-boundary.mjs)　`EXECUTOR_FIELDS`、`EXECUTOR_TABLES`、`MODEL_CONFIGURATION_TABLES`、`PROGRAM_TABLE_IDS`、`compactCreationSchema()`、`creationFieldAllowed()`、`hasBuiltinPartition()`、`materialFieldAllowed()`、`matrixFieldVisible()`、`matrixRecordIndex()`、`matrixRecordVisible()`、`modelFieldAllowed()`、`modelTableAllowed()`、`modelWriteFieldAllowed()`、`programOwnedTable()`、`promptFieldAllowed()`
- [engine/prompt-layers.mjs](../engine/prompt-layers.mjs)　`LAYER_AUTHORITY_IDENTIFIER`、`PROMPT_LAYER_PRIORITY`、`compilePromptLayerPlan()`、`isStockPrompt()`、`promptLayerOf()`、`resolvePromptLayerText()`
- [engine/prompt-sections.mjs](../engine/prompt-sections.mjs)　`appendXmlSection()`、`xmlSection()`、`xmlText()`
- [engine/prompt-selection.mjs](../engine/prompt-selection.mjs)　`enabledNarrativePrompts()`、`enabledPresetPrompts()`
- [engine/material-render.mjs](../engine/material-render.mjs)　`materialText()`、`renderBlocks()`
- [engine/narrative-material.mjs](../engine/narrative-material.mjs)　`calculationMaterial()`、`castIndex()`、`currentSceneId()`、`materialKnown()`、`narrativeRoster()`、`narrativeSection()`、`routeNarrativeRecord()`、`tagNames`
- [engine/narrative-source-policy.mjs](../engine/narrative-source-policy.mjs)　`NARRATIVE_SOURCE_ROUTING`、`narrativeSourceFragments()`、`projectNarrativeSourceDefaults()`、`resolveNarrativeIntakeText()`
- [engine/narrative-templates.mjs](../engine/narrative-templates.mjs)　`narrativeTimeCode()`、`renderNarrativeRecord()`
- [engine/narrative-values.mjs](../engine/narrative-values.mjs)　`labeledNarrativeField()`、`narrativeFieldValue()`、`narrativeValue()`
- [engine/request-layers.mjs](../engine/request-layers.mjs)　`applyRequestLayers()`、`createPromptSourceMap()`、`mergeConfigurationIntoGuide()`、`wrapRequestLayer()`
- [engine/system-authority.mjs](../engine/system-authority.mjs)　`projectSystemAuthority()`
- [engine/directive-text.mjs](../engine/directive-text.mjs)　`expandOutputPlaceholders()`、`replaceDirective()`
- [engine/output-config.mjs](../engine/output-config.mjs)　`applyOutputConfiguration()`
- [engine/contractor.mjs](../engine/contractor.mjs)　`contractorMessages()`
- [narrative-bridge.js](../narrative-bridge.js)　`LIVE_PREFIX`、`NARRATIVE_DEFAULTS`、`compileNarrative()`、`createNarrativeBridge()`、`isLivePreset()`、`nativeSelection()`、`readNarrative()`、`registerLivePreset()`

## DELIVER

[生成、传输与分区](../docs/module-files.md#deliver)

- [engine/generation.mjs](../engine/generation.mjs)　`applyGeneration()`、`assertGeneration()`、`generationDefaults`、`generationValues()`、`validateGeneration()`
- [engine/section-delivery.mjs](../engine/section-delivery.mjs)　`prepareSections()`、`safeSectionDelivery()`
- [engine/section-prompt.mjs](../engine/section-prompt.mjs)　`sectionKeys`、`sectionPrompt()`
- [generation-idle-guard.js](../generation-idle-guard.js)　`mountGenerationIdleGuard()`
- [generation-operation.js](../generation-operation.js)　`createGenerationOperations()`
- [generation-visuals.js](../generation-visuals.js)　`createGenerationVisuals()`
- [config/text-transport.js](../config/text-transport.js)　`TRANSPORT_MODES` ← `TRANSPORT_MODES` DELIVER [config/transport-modes.js](../config/transport-modes.js)、`createTextTransport()`、`prepareTextTransport()`、`transportReason()`
- [config/transport-modes.js](../config/transport-modes.js)　`LEGACY_TRANSPORT_MODES`、`TRANSPORT_MODES`、`normalizeTransportMode()`
- [config/transport-response.js](../config/transport-response.js)　`bufferedResponse()`、`geminiTextStream()`、`hasImageContent()`、`observeResponse()`、`transportFailure()`
- [config/universal-transport.js](../config/universal-transport.js)　`prepareUniversalTransport()`
- [config/main-response.js](../config/main-response.js)　`formHeadingCounts()`、`observeMainResponse()`、`responseNotice()`、`safeMainResponse()`
- [config/private-response.js](../config/private-response.js)　`captureResponse()`、`privateCapture()`、`responseParts()`
- [config/stream-response.js](../config/stream-response.js)　`readTaskResponse()`、`readToolResponse()`、`safeDiagnostic()`
- [config/tool-response-state.js](../config/tool-response-state.js)　`toolResponseState()`
- [config/tool-history.js](../config/tool-history.js)　`hasToolMetadata()`、`historyGroups()`
- [config/tool-text-mode.js](../config/tool-text-mode.js)　`classifyToolTurn()`、`hasOutsideToolText()`、`prepareToolTextMode()`、`selectToolTextStream()`、`verifyBufferedToolMirrors()`
- [config/wire-contract.js](../config/wire-contract.js)　`applyWireContract()`
- [streaming-message.js](../streaming-message.js)　`mountStreamingMessage()`、`readStreamingReply()`、`streamingMessageSource()`
- [task-envelope.js](../task-envelope.js)　`TASK_HEAD`、`TASK_TAIL`、`TEXT_TASKS`、`textTaskMessages()`、`textTaskPreset()`、`validateTaskPreset()`
- [native-mvu-wire.js](../native-mvu-wire.js)　`collapseEmptyReplySlots()`、`groupedExtraSlots()`、`nativeStatusInVars()`、`nativeStatusTail()`、`nativeUpdateTail()`、`nativeVarsJSON()`、`opaqueBlockEnd()`、`sourceVarsJSON()`

## CHECK

[回稿、核对与恢复](../docs/module-files.md#check)

- [engine/reply.mjs](../engine/reply.mjs)　`acceptReply()`、`archivalText()`、`envelope()` ← `envelope` TAG [engine/tags.mjs](../engine/tags.mjs)、`historyEvidence()`、`paragraphs()`、`parseReply()`、`recall()`、`routeReplyForms()`
- [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)　`ARCHIVE_PROTOCOL`、`ARCHIVE_ROUTES`、`ARCHIVE_TABLE_IDS`、`CELLS_BOOTSTRAP_TABLE_IDS`、`CELLS_PROTOCOL`、`PROPOSALS_PROTOCOL`、`PROPOSAL_TABLE_IDS`、`REPLY_FORM_OWNERSHIP_VERSION`、`REPLY_FORM_PROTOCOL`、`assertReplyFormOwnership()`、`assertReplyFormVersion()`、`formDeliveryCheck()`、`replyFormOwner()`、`replyFormTableIds()`
- [engine/reply-recovery.mjs](../engine/reply-recovery.mjs)　`readingMessage()`、`readingProjection()`、`savedThoughtEvidence()`
- [engine/review-form-document.mjs](../engine/review-form-document.mjs)　`describeReviewForms()`、`editReviewDocument()`
- [engine/review-form-ui.mjs](../engine/review-form-ui.mjs)　`mountReviewFormEditor()`
- [engine/review-host-actions.mjs](../engine/review-host-actions.mjs)　`applyReviewAction()`
- [engine/review-preview.mjs](../engine/review-preview.mjs)　`reviewPreview()`、`reviewPreviewInput()`
- [engine/review-workbench-ui.mjs](../engine/review-workbench-ui.mjs)　`mountReviewWorkbench()`
- [engine/review-workflow.mjs](../engine/review-workflow.mjs)　`activeBackfillReceipts()`、`backfillForm()`、`backfillValuesFromReply()`、`commitReviewBackfill()`、`historyMessages()`、`planReviewBackfill()`、`projectReviewSchema()`、`requiredMaterial()`、`requirementKey()`、`reviewCatalog()`、`reviewRequirements()`、`reviewRows()`、`validateReviewSettings()`
- [engine/turn-review-ui.mjs](../engine/turn-review-ui.mjs)　`mountTurnReview()`
- [engine/turn-review.mjs](../engine/turn-review.mjs)　`addTurnDecision()`、`enableTurnReview()`、`reviewBlocks()`、`reviewProjection()`
- [engine/draft-workflow.mjs](../engine/draft-workflow.mjs)　`createDraftWorkflow()`
- [engine/paragraph-evidence.mjs](../engine/paragraph-evidence.mjs)　`paragraphEvidence()`、`stripParagraphEvidence()`
- [engine/paragraph-quotes.mjs](../engine/paragraph-quotes.mjs)　`displayParagraphQuote()`、`paragraphQuoteReport()`、`quoteField()`、`quotePointer()`、`quoteValue()`
- [engine/thought-evidence.mjs](../engine/thought-evidence.mjs)　`createThoughtEvidence()`、`safeThoughtEvidence()`、`thoughtEvidenceNote()`
- [engine/anchor-display.mjs](../engine/anchor-display.mjs)　`anchorDisplayDiagnostic()`、`anchorDisplaySource()`
- [reply-details.js](../reply-details.js)　`mountAuditBlock()`、`mountHeartBlock()`、`readReplyDetails()`、`replyControlsCSS`
- [reply-formats.js](../reply-formats.js)　`configureReplyFormats()`、`readPublicReplyEnvelope()`、`readReplyBlock()`、`readReplyMemory()`、`replyFormatRevision()`
- [reply-protocol.js](../reply-protocol.js)　`runReplyDisplay()`、`usesV3Reply()`
- [reply-records.js](../reply-records.js)　`readJourney()`
- [revision-ui.js](../revision-ui.js)　`mountRevisionEditor()`
- [revision.js](../revision.js)　`candidatePosition()`、`createRevisionController()`、`makeRevision()`、`mergeRevisionParts()`、`revisionBans()`、`revisionBody()`、`revisionInspection()`、`revisionMessages()`、`revisionParagraphs()`、`revisionPreferenceChanges()`、`revisionTargets()`、`savedRevisionBans()`、`selectedTargets()`、`selectionParagraphs()`、`specializeRevision()`、`styleOptions()`、`validateRevision()`
- [user-revision.js](../user-revision.js)　`createUserEditHistory()`、`installUserEditHistory()`、`userRerollTarget()`、`userRevisionMaterial()`、`userRevisionMessages()`

## PROOF

[叙事来源核验](../docs/module-files.md#proof)

- [engine/narrative-evidence.mjs](../engine/narrative-evidence.mjs)　`archiveEvidence()`、`formalReceipts()`、`settledSource()`、`verifiedBody()`

## MEM

[记忆、档案书与图鉴](../docs/module-files.md#mem)

- [engine/event-memory.mjs](../engine/event-memory.mjs)　`bindEventMemory()`、`eventMemoryDataReader()`、`memoryDiagnostics()`
- [engine/archive-lifecycle.mjs](../engine/archive-lifecycle.mjs)　`deleteChatArchiveBooks()`、`planChatArchiveCleanup()`
- [engine/archive-shelf.mjs](../engine/archive-shelf.mjs)　`createArchiveShelf()`
- [engine/archive-shelf-ui.mjs](../engine/archive-shelf-ui.mjs)　`mountArchiveShelf()`、`shelfControls()`、`shelfStyle`
- [engine/archive-shelf-records.mjs](../engine/archive-shelf-records.mjs)　`createArchiveShelfRecords()`、`findShelfPeople()`
- [engine/archive-reader.mjs](../engine/archive-reader.mjs)　`readablePreferences()`、`readerAccess()`、`readerAuxiliary()`、`readerFieldAllowed()`、`readerTableAllowed()`、`readerTitleKeys`
- [engine/archive-record-projector.mjs](../engine/archive-record-projector.mjs)　`ARCHIVE_RECORD_FORMAT`、`ARCHIVE_RECORD_MARKER`、`ARCHIVE_RECORD_PROJECTION`、`GLOBAL_ARCHIVE_RECORD_MARKER`、`archiveRecordDigest()`、`copyArchiveRecordToGlobal()`、`decodeArchiveRecordBook()`、`materializeArchiveRecordBook()`、`projectArchiveRecordBook()`
- [engine/archive.mjs](../engine/archive.mjs)　`ARCHIVE_PROTOCOL` ← `ARCHIVE_PROTOCOL` CHECK [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)、`ARCHIVE_ROUTES` ← `ARCHIVE_ROUTES` CHECK [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)、`ARCHIVE_TABLE_IDS` ← `ARCHIVE_TABLE_IDS` CHECK [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)、`formalizeArchives()`、`stageArchive()`、`stagedArchiveReferences()`
- [engine/object-archive-book.mjs](../engine/object-archive-book.mjs)　`OBJECT_ARCHIVE_MARKER`、`syncObjectArchiveBooks()`
- [engine/object-archive.mjs](../engine/object-archive.mjs)　`OBJECT_ARCHIVE_FORMAT`、`OBJECT_ARCHIVE_TABLES`、`advanceObjectArchive()`、`archiveFieldReader()`、`archiveStoryTime()`、`objectArchiveIdentity()`、`projectArchiveVersion()`
- [engine/chat-archive-book.mjs](../engine/chat-archive-book.mjs)　`createChatArchiveStorage()`、`createNativeChatArchiveBooks()`、`readDossierCheckpoint()`
- [engine/field-history.mjs](../engine/field-history.mjs)　`decodeHistoryValue()`、`encodeHistoryValue()`、`extendFieldHistoryCatalog()`、`extendFieldHistorySchema()`、`finalizeFieldHistory()`、`historyStorageTables()`、`historySummary()`、`isFieldHistoryRecord()`、`readFieldHistory()`、`recordFieldHistory()`
- [engine/memory-status.mjs](../engine/memory-status.mjs)　`MEMORY_STATUS_LABELS`、`archiveSupplemented()`、`memoryCoverage()`、`memoryImports()`、`memoryMessageRows()`
- [engine/codex-character-view.mjs](../engine/codex-character-view.mjs)　`BASIC_AXES`、`PERSONA_GROUPS`、`PERSONA_PATHS`、`characterCodexView()`、`sharedPhoneThreads()`
- [archive-link-diagnostic.js](../archive-link-diagnostic.js)　`archiveLinkDiagnosticSummary()`、`collectArchiveLinkDiagnostic()`
- [archive-links.mjs](../archive-links.mjs)　`archiveLinkTextIndex()`、`matrixArchiveLinkIndex()`
- [tables/archive-access.js](../tables/archive-access.js)　`projectArchiveAccess()`
- [tables/archive-book-entries.js](../tables/archive-book-entries.js)　`archiveBookEntries()`
- [tables/archive-prefix.js](../tables/archive-prefix.js)　`archivePrefixRole()`
- [tables/atlas-style.js](../tables/atlas-style.js)　`ATLAS_STYLE`
- [tables/atlas-ui.js](../tables/atlas-ui.js)　`mountArchiveAtlas()`
- [tables/atlas.js](../tables/atlas.js)　`ATLAS_LAYOUT`、`createAtlas()`、`validateAtlasLayout()`
- [tables/matrix-atlas.js](../tables/matrix-atlas.js)　`createMatrixAtlas()`、`projectMatrixAtlasRecord()`、`readMatrixAtlasSnapshot()`
- [tables/atlas-index-catalog.mjs](../tables/atlas-index-catalog.mjs)　`ATLAS_INDEX_TABLES`、`ensureAtlasIndexSchema()`、`extendAtlasIndexCatalog()`
- [tables/matrix-atlas-index.mjs](../tables/matrix-atlas-index.mjs)　`atlasEntityOrigins()`、`indexedAtlas()`、`readPersistentMatrixAtlas()`、`updateMatrixAtlasIndex()`

## HISTORY

[历史与正文接续](../docs/module-files.md#history)

- [engine/history-backfill.mjs](../engine/history-backfill.mjs)　`backfillAddress()`、`backfillReceiptKey()`、`backfillSelection()`、`confirmBackfillFloor()`、`fillBackfillFloor()`、`prepareBackfill()`
- [engine/history-layers.mjs](../engine/history-layers.mjs)　`historyBody()`、`historyHeadings`、`memoryMarkers`、`projectHistoryLayers()`、`quotedHistory()`、`selectedMessages()`、`sourceVersion()`、`versionEvidence()`
- [engine/history-notice.mjs](../engine/history-notice.mjs)　`historyIssue()`、`historyNoticeText()`、`safeHistoryIssue()`
- [engine/review-history.mjs](../engine/review-history.mjs)　`applyReviewHistory()`、`collectReviewHistoryArchives()`、`ensureReviewHistoryPayload()`、`historyHeadCurrent()`、`prepareReviewHistory()`、`prepareReviewHistoryAsync()`
- [engine/message-identity.mjs](../engine/message-identity.mjs)　`acceptedMessageSource()`、`messageSignature()`
- [engine/chat-transcript.mjs](../engine/chat-transcript.mjs)　`indexChatTranscripts()`、`renderChatTranscript()`、`transcriptMessage()`
- [engine/narrative-recall.mjs](../engine/narrative-recall.mjs)　`createHistoryEvidence()`、`recallNarrativePassages()`
- [engine/recall-ranking.mjs](../engine/recall-ranking.mjs)　`createRecallRanker()`
- [tables/history-batch-ui.js](../tables/history-batch-ui.js)　`mountHistoryBatch()`
- [tables/history-batch.js](../tables/history-batch.js)　`createHistoryBatch()`
- [config/history-context.js](../config/history-context.js)　`historySignature()`、`historyWindow()`、`limitNativeHistory()`、`selectedHistory()`

## MIND

[角色知情与关系](../docs/module-files.md#mind)

- [engine/knowledge-evidence.mjs](../engine/knowledge-evidence.mjs)　`bindKnowledge()`、`knowledgeDataReader()`、`knowledgeDiagnostics()`
- [engine/knowledge-retrieval.mjs](../engine/knowledge-retrieval.mjs)　`bindKnowledgeRetrieval()`、`knowledgeConditionValue()` ← `evidenceValue` RULE [engine/condition-engine.mjs](../engine/condition-engine.mjs)、`retrievalDataReader()`
- [engine/knowledge-disclosure.mjs](../engine/knowledge-disclosure.mjs)　`bindDisclosure()`、`disclosureDataReader()`、`disclosureDiagnostics()`
- [engine/knowledge-atlas.mjs](../engine/knowledge-atlas.mjs)　`bindKnowledgeAtlas()`、`knowledgeAtlasDataReader()`
- [engine/character-knowledge.mjs](../engine/character-knowledge.mjs)　`COGNITION_PHASE`、`PRIVATE_EVIDENCE_TABLES`、`characterCognitionProjection()`、`characterFieldVisible()`、`characterRecordVisible()`、`characterSubject()`、`cognitionEvidenceSummary()`、`cognitionPhase()`、`cognitionRecallMatch()`、`inKnowledgeScope()`、`indexedKnowledgeScope()`、`recallCharacterFragments()`、`subjectIdentities()`
- [engine/relation-attitudes.mjs](../engine/relation-attitudes.mjs)　`ATTITUDE_FIELDS`、`RELATION_AXES`、`advanceAttitudes()`、`extendAttitudeCatalog()`、`extendAttitudeSchema()`
- [engine/character-age.mjs](../engine/character-age.mjs)　`characterAge()`
- [engine/character-agenda.mjs](../engine/character-agenda.mjs)　`agendaForCharacter()`、`agendaOwner()`、`agendaTaskOpen()`、`agendaValue()`、`indexCharacterAgenda()`

## LIFE

[场外推进与时间](../docs/module-files.md#life)

- [engine/activity-pools.mjs](../engine/activity-pools.mjs)　`compileActivities()`
- [engine/event-pools.mjs](../engine/event-pools.mjs)　`compilePools()`、`poolDataReader()`、`poolDiagnostics()`、`weightedIndex()`
- [engine/quest-events.mjs](../engine/quest-events.mjs)　`compileQuestEvent()`、`questEventDataReader()`、`questEventDiagnostics()`
- [engine/offstage-life.mjs](../engine/offstage-life.mjs)　`OFFSTAGE_RULES`、`advanceOffstage()`、`applyOffstageDelta()`、`closeEventCognitions()`、`departCharacter()`、`extendOffstageCatalog()`、`extendOffstageSchema()`、`installOffstage()`、`offstageDiagnostics()`、`offstageEligible()`、`offstageMaterialFields()`、`personaRuleTemplates()`、`projectOffstageSlots()`、`registerOffstageRule()`、`routineTime()`、`synchronizeCognitionLifecycle()`
- [engine/fate-effects.mjs](../engine/fate-effects.mjs)　`FATE_FIELD_ALIASES`、`FATE_TASK_PRESETS`、`applyFateTagEffects()`、`fateEffectChanges()`、`fateEffectLibrary()`、`fateFieldLabel()`、`installFateEffects()`
- [engine/physiology-clocks.mjs](../engine/physiology-clocks.mjs)　`PHYSIOLOGY_CLOCK_FIELDS`、`advancePhysiologyClockState()`、`advancePhysiologyClocks()`
- [engine/physiology-features.mjs](../engine/physiology-features.mjs)　`PHYSIOLOGY_GATES`、`PHYSIOLOGY_SETTINGS`、`isPhysiologyGate()`、`physiologyGateEnabled()`、`physiologySlotEnabled()`、`worldPhysiologyGates()`
- [tables/progression-prompt.js](../tables/progression-prompt.js)　`EXPERIENCE_RULES`、`WORLD_RULES`
- [engine/world-clock.mjs](../engine/world-clock.mjs)　`compileCalendarFields()`、`compileCalendarRegistry()`、`worldClockConfiguration()`、`worldMinute()`

## PLAN

[设计规划与长篇](../docs/module-files.md#plan)

- [engine/arc-design.mjs](../engine/arc-design.mjs)　`activeOutline()`、`closedTopics()`、`closesTopic()`、`designContext()`、`parseDesign()`、`parseProgress()`、`playerInput()`、`progressEvidence()`、`readProgress()`、`states`、`storyTime()`
- [engine/arc-writing.mjs](../engine/arc-writing.mjs)　`authorCopy`、`writerCopy`
- [engine/story-index.mjs](../engine/story-index.mjs)　`checkClueClosures()`、`planningMemory()`、`storyIndex()`、`storyIndexInspection()`
- [engine/companion-policy.mjs](../engine/companion-policy.mjs)　`activity()`、`anchor()`、`belongs()`、`companionKey()`、`companionRecord()`、`defaults()`、`destinations`、`due()`、`inlineHandset()`、`mainProjection()`、`parsePlan()`、`readHandset()`、`scene()`、`validateOptions()`
- [engine/companion-prompt.mjs](../engine/companion-prompt.mjs)　`arcDirection()`、`arcMessages()`、`companionDirection()`、`companionMessages()`、`designDirection()`、`planMailDelivery()`
- [engine/companion-service.mjs](../engine/companion-service.mjs)　`acceptedSceneStamp()`、`createCompanion()`
- [phone-companion.js](../phone-companion.js)　`companionPages()`

## AUX

[论坛、弹幕和小剧场](../docs/module-files.md#aux)

- [engine/extension-topics.mjs](../engine/extension-topics.mjs)　`batchColumnRules`、`batchRoster()`、`checkCapacity()`、`columnCounts()`、`columnPlan()`、`columnRules`、`columnSeed()`、`flavorPlan()`、`flavorRule`、`hasStoryMacro()`、`localChoices()`、`macroText()`、`nightScope()`、`normalizeColumns()`、`normalizeFlavors()`、`pickedFlavors()`、`projectSource()`、`stageRule`、`storyMacros()`、`topicBatch()`
- [extension-topic-editor.js](../extension-topic-editor.js)　`classicPicker()`、`classicSource()`、`topicEditor()`、`topicLibrary`
- [engine/extension-generation.mjs](../engine/extension-generation.mjs)　`audienceDirections()`、`auxiliaryAudienceRules`、`compileSourceGroups()`、`resolveSourceGroup()`、`sourceEvidence()`、`stampSourceGroups()`
- [engine/extension-source-book.mjs](../engine/extension-source-book.mjs)　`addSourceBook()`、`asWorldbook()`、`builtinSourceBook()`、`parseSourceBook()`、`readSourceFile()`、`scanSourceBooks()`、`serializeSourceBook()`、`sourceBookPicker()`
- [engine/extension-source-defaults.mjs](../engine/extension-source-defaults.mjs)　`SOURCE_PACK_ENTRY`、`SOURCE_PACK_YAML`
- [engine/extension-sources.mjs](../engine/extension-sources.mjs)　`audienceField()`、`audienceScope()`、`channels`、`createExtensionSources()`、`createSource()`、`duplicateSource()`、`emptyPlan()`、`extensionSourceInspection()`、`levels`、`measurePlan()`、`measureSource()`、`memberKinds`、`normalizePlan()`、`normalizeSource()`、`realms`、`selectEvidence()`、`selectTheater()`、`setAudience()`、`sourceDetail()`、`sourceFields`、`sourcePlanOf()`、`sourcePresets()`、`theaterConfig()`、`viewLabels`、`views`、`visibleLength()`
- [engine/extension-world.mjs](../engine/extension-world.mjs)　`characterWorld()`、`extensionWorld()`、`initialWorldChanges()`
- [engine/forum-interactions.mjs](../engine/forum-interactions.mjs)　`FORUM_TABLE`、`createForumInteractions()`、`createForumProjector()`、`forumIdentity()`、`forumTopics()`
- [engine/theater.mjs](../engine/theater.mjs)　`DEFAULT_THEATER`、`THEATER_CAST`、`THEATER_TIMELINES`、`normalizeTheater()`、`theaterPrompt()`
- [extension-host.mjs](../extension-host.mjs)　`PRESENTATION_PROMPT_CONTRACT`、`SOURCE_PRESENTATION_CONTRACT`、`audienceEntries()`、`createExtensionPresentationService()`、`matrixPresentationProjections()`、`phonePresentationProjections()`、`publicExtraInstructions()`、`publicPresentationRequests()`
- [extension-preferences-ui.mjs](../extension-preferences-ui.mjs)　`mountExtensionPreferences()`
- [extension-preferences.mjs](../extension-preferences.mjs)　`AUDIENCE_KINDS`、`EXTENSION_KINDS`、`EXTENSION_PREFERENCE_SCHEMA`、`EXTENSION_PREFERENCE_TABLE`、`EXTENSION_VIEWS`、`MESSAGE_SUBTYPES`、`builtinExtensionDefinitions()`、`builtinPresentationDefinitions()`、`compileExtensionPreferences()`、`extensionPreferenceRecordId()`、`normalizeDefinitionReference()`、`normalizeExtensionPreferences()`、`normalizeRecordReference()`、`validateExtensionDefinition()`
- [extension-presentation.mjs](../extension-presentation.mjs)　`ARCHIVE_LINK_CSS`、`EXTENSION_BLOCK_SCHEMA`、`EXTENSION_ITEM_SCHEMA`、`PRESENTATION_CSS`、`PRESENTATION_KINDS`、`PRESENTATION_RECORD_SCHEMA`、`PRESENTATION_SCHEMAS`、`compilePresentation()`、`forumRows()`、`parsePresentationReference()`、`presentationErrorNotice()`、`presentationName()`、`presentationReferenceParameter()`、`projectArchiveLinks()`、`projectPresentationMarks()`、`renderPresentation()`、`resolveRecordReference()`
- [extension-source-settings.js](../extension-source-settings.js)　`mountExtensionSources()`
- [forum-interactions.js](../forum-interactions.js)　`mountForumInteractions()`、`mountPublicForum()`、`publicForum()`
- [danmaku-replay.js](../danmaku-replay.js)　`mountDanmakuReplay()`、`replayFeeds()`、`visibleDanmaku()`
- [theater-fabric.js](../theater-fabric.js)　`registerTheaterFabric()`
- [theater-view.js](../theater-view.js)　`mountTheater()`、`theaterText()`
- [floor-extensions.js](../floor-extensions.js)　`mountFloorExtensions()`

## MAIL

[旅途通讯](../docs/module-files.md#mail)

- [engine/journey-mail-receipt.mjs](../engine/journey-mail-receipt.mjs)　`journeyEnvelopeReceipt()`、`readJourneyEnvelope()`
- [engine/journey-mail-reviewed.mjs](../engine/journey-mail-reviewed.mjs)　`earlyParcelHolding()`、`journeyCandidateKey()`、`journeyClaimId()`、`journeyClaimSchema`、`journeyHistoryHash()`、`reviewedMailCandidate()`、`settleReviewedMail()`
- [engine/journey-mail-roll.mjs](../engine/journey-mail-roll.mjs)　`journeyLetterRoll()`、`journeyMailPlan()`、`journeyMailTurn()`
- [engine/journey-mail-store.mjs](../engine/journey-mail-store.mjs)　`DEFAULT_JOURNEY_MAIL_PREFS`、`carriedItemChanges()`、`createJourneyMailService()`、`journeyWorldId()`、`mailExtensionSettings()`、`readJourneyMailPrefs()`
- [journey-mail-source.js](../journey-mail-source.js)　`createJourneyMailSource()`
- [journey-mail-turn.js](../journey-mail-turn.js)　`acceptedJourneyMail()`、`createJourneyMailTurn()`
- [journey-mail/fields.mjs](../journey-mail/fields.mjs)　`journeyMailFields()`
- [journey-mail/item-icons.mjs](../journey-mail/item-icons.mjs)　`paintJourneyItem()`
- [journey-mail/media.mjs](../journey-mail/media.mjs)　`mailArtwork()`
- [journey-mail/view.mjs](../journey-mail/view.mjs)　`mountJourneyMailbox()`

## PHONE

[手机工作区与联络](../docs/module-files.md#phone)

- [engine/phone-multimedia.mjs](../engine/phone-multimedia.mjs)　`allowedStickers()`、`blankMedia()`、`checkMedia()`、`chooseDevice()`、`devices`、`mediaThread()`、`smsMediaRules`、`smsParts()`、`stickerRoster()`
- [phone-charm.js](../phone-charm.js)　`bindPhoneCharm()`、`phoneCharm()`
- [phone-media-ui.js](../phone-media-ui.js)　`deskMediaCSS`、`displayPhone()`、`mediaFace()`、`phoneGallery()`、`phoneImages()`、`playTavernVoice()`、`renderSms()`
- [engine/phone-archive-ui.mjs](../engine/phone-archive-ui.mjs)　`mountPhoneArchive()`
- [engine/phone-bootstrap.mjs](../engine/phone-bootstrap.mjs)　`reconcilePhoneBundle()`
- [engine/phone-database.mjs](../engine/phone-database.mjs)　`PHONE_BINDING_TABLE`、`PHONE_DATABASE_ENTITY_TABLES`、`PHONE_DATABASE_SCHEMAS`、`createPhoneDatabaseStorage()`、`decodePhoneDatabase()`、`encodePhoneDatabase()`、`phoneDatabaseRecordId()`、`phoneDatabaseReference()`、`phoneDatabaseRows()`、`readPhoneDatabaseProfile()`、`restorePhoneDatabaseHistory()`
- [engine/phone-directory.mjs](../engine/phone-directory.mjs)　`DIRECTORY_FIELDS`、`DIRECTORY_LIMITS`、`DIRECTORY_TABLE`、`directoryChange()`、`directoryId()`、`directorySchema`、`editContact()`、`projectDirectory()`、`publicPhoneEra()`、`savedContact()`
- [engine/phone-form-contract.mjs](../engine/phone-form-contract.mjs)　`PHONE_FORM_FIELDS`、`PHONE_FORM_INTERNAL_FIELDS`、`PHONE_FORM_LIST_REFERENCES`、`PHONE_FORM_SCHEMAS`、`extendPhoneFormCatalog()`、`normalizePhoneFormValue()`、`phoneFormReference()`、`phoneFormReferenceCandidates()`
- [engine/phone-form-profile.mjs](../engine/phone-form-profile.mjs)　`phoneProfileFromForms()`
- [engine/phone-origin-status.mjs](../engine/phone-origin-status.mjs)　`phoneOriginStatus()`
- [engine/phone-prompt.mjs](../engine/phone-prompt.mjs)　`directoryMessages()`、`phoneMessages()`、`phonePersona()`、`phonePlanningContext()`、`smsMessages()`
- [engine/phone-sheet.mjs](../engine/phone-sheet.mjs)　`PHONE_MEMO_LIMIT`、`PHONE_SHEET_BATCH`、`auxiliaryFields()`、`openFields()`、`phoneHeading()`、`phoneMemoTemplate`、`phoneTemplate`、`previewSheet()`、`readPhoneSheet()`、`readPhoneTurn()`
- [engine/phone-targets.mjs](../engine/phone-targets.mjs)　`phoneTargets()`
- [engine/phone-workspace.mjs](../engine/phone-workspace.mjs)　`PHONE_APP_FORMAT`、`PHONE_PAGE_SIZE`、`PHONE_PRIVATE_TABLE`、`createPhoneWorkspace()`、`parsePhoneApps()`、`phoneCards()`、`phoneDeskInspection()`、`phoneIndicator()`、`templateDelivery()`
- [phone-app.mjs](../phone-app.mjs)　`bootPhone()`、`createPhoneApp()`、`createPhoneLocalStorage()`、`phoneSeed`、`phoneSnapshotBody()`、`renderPhoneFrozen()`
- [phone-core.mjs](../phone-core.mjs)　`PHONE_FORMAT`、`acceptPhoneTurn()`、`attachPhoneDatabaseSnapshot()`、`createPhoneService()`、`createPhoneState()`、`exportPhone()`、`importPhone()`、`mergePhoneHistory()`、`phoneLifeBindingKey()`、`phoneLifeBoundary()`、`phoneSnapshot()`、`preparePhoneTurn()`、`queuePhoneAction()`、`reconcilePhone()`、`searchPhone()`
- [phone-life-config.mjs](../phone-life-config.mjs)　`PHONE_APP_LABELS`、`PHONE_CHARACTER_FORMAT`、`PHONE_LIFE_FORMAT`、`PHONE_WORLD_FORMAT`、`createInitialPhoneLife()`、`phoneLifeCapabilities()`、`validatePhoneLife()`
- [phone-life/assets.mjs](../phone-life/assets.mjs)　`art()`、`icon()`、`illustrationKinds`
- [phone-life/business-ui.mjs](../phone-life/business-ui.mjs)　`renderBusinessExtras()`、`renderBusinessView()`
- [phone-life/core.mjs](../phone-life/core.mjs)　`assertLifeActionAvailable()`、`money()`、`quoteCommerce()` ← `quoteCommerce` PHONE [phone-life/life-extended.mjs](../phone-life/life-extended.mjs)、`quoteJourney()`、`quoteLoan()`、`reduce()`、`refreshState()`、`validateState()`
- [phone-life/display.mjs](../phone-life/display.mjs)　`accountDisplayName()`、`accountMention()`、`displayText()`
- [phone-life/host-app.mjs](../phone-life/host-app.mjs)　`mountPhoneLife()`
- [phone-life/life-extended.mjs](../phone-life/life-extended.mjs)　`LIFE_EXTENDED_WORLD_ACTIONS`、`pendingMoney()`、`performLifeExtension()`、`quoteCommerce()`、`refreshExtended()`、`validateLifeExtensions()`
- [phone-life/media-archive.mjs](../phone-life/media-archive.mjs)　`phoneArchiveMediaIds()`
- [phone-life/media-rules.mjs](../phone-life/media-rules.mjs)　`performMediaExtension()`、`validateMediaExtensions()`
- [phone-life/media-ui.mjs](../phone-life/media-ui.mjs)　`phoneLyrics()`、`photoAvailable()`、`photoOwned()`、`renderPhoneAlbum()`、`renderPhoneMusic()`、`songPlayAccess()`
- [phone-life/photo-editor.mjs](../phone-life/photo-editor.mjs)　`createPhotoDerivative()`、`normalizePhotoEdit()`、`photoEditPixels()`、`refreshPhotoEditPreview()`、`renderPhotoEditor()`
- [phone-life/playback.mjs](../phone-life/playback.mjs)　`createPhonePlayback()`
- [phone-life/presentation-media.mjs](../phone-life/presentation-media.mjs)　`createPhonePresentationMedia()`
- [phone-life/record-id.mjs](../phone-life/record-id.mjs)　`nextRecordId()`
- [phone-life/social-rules.mjs](../phone-life/social-rules.mjs)　`SOCIAL_WORLD_ACTIONS`、`performSocialExtension()`、`postCounts()`、`socialHeat()`、`topicsOf()`、`trendingTopics()`、`validateSocialExtensions()`、`visibleSocialFeed()`
- [phone-life/social.mjs](../phone-life/social.mjs)　`canReadPost()`、`canReadSong()`、`postCounts()` ← `postCounts` PHONE [phone-life/social-rules.mjs](../phone-life/social-rules.mjs)、`reduceSocial()`、`renderSocial()`、`trendingTopics()` ← `trendingTopics` PHONE [phone-life/social-rules.mjs](../phone-life/social-rules.mjs)、`validateSocialState()`、`visibleSocialFeed()` ← `visibleSocialFeed` PHONE [phone-life/social-rules.mjs](../phone-life/social-rules.mjs)
- [phone-life/theme-ui.mjs](../phone-life/theme-ui.mjs)　`PHONE_THEMES`、`applyPhoneTheme()`、`phoneThemeTokens()`、`renderPhoneTheme()`
- [phone-life/time-view.mjs](../phone-life/time-view.mjs)　`phoneCalendarPage()`、`phoneDateParts()`、`phoneTimeText()`
- [phone-life/utility-views.mjs](../phone-life/utility-views.mjs)　`renderUtility()`
- [phone-origin-navigation.mjs](../phone-origin-navigation.mjs)　`revealPhoneOrigin()`
- [phone-protocol.mjs](../phone-protocol.mjs)　`extractPhonePayload()`、`findPhoneMarkers()`、`phonePromptSignature()`、`stripPhonePayload()`
- [phone-shell.mjs](../phone-shell.mjs)　`renderPhoneShell()`、`renderPhoneSnapshot()`
- [phone-desk.js](../phone-desk.js)　`mountPhoneDesk()`、`phoneSurface()`
- [phone-turn-host.js](../phone-turn-host.js)　`PHONE_SOURCE_KEY`、`PHONE_TURN_KEY`、`createPhoneTurnHost()`、`mountPhoneMarkers()`、`phoneSource()`、`readPhoneRequestId()`

## APPS

[生活应用与社交](../docs/module-files.md#apps)

- [social-communication.mjs](../social-communication.mjs)　`COMMUNICATION_KINDS`、`communicationAccounts`、`communicationDocuments`、`renderCommunication()`
- [social-core.mjs](../social-core.mjs)　`class SocialError`、`applyBatch()`、`createState()`、`getMessage()`、`getMessages()`、`snapshot()`
- [social-media.mjs](../social-media.mjs)　`MEDIA_KINDS`、`mediaAccounts`、`mediaDocuments`、`renderMedia()`
- [social-public.mjs](../social-public.mjs)　`PUBLIC_KINDS`、`publicAccounts`、`publicDocuments`、`renderPublic()`
- [social-suite-core.mjs](../social-suite-core.mjs)　`DOCUMENT_KINDS`、`class SuiteError`、`applyEnvelope()`、`createStorageAdapter()`、`createSuite()`、`exportSuite()`、`forkSuite()`、`forkSuiteAt()`、`getAccounts()`、`getDoc()`、`getVisibleDocuments()`、`importSuite()`、`projectSuiteAt()`、`switchBranch()`、`undoEnvelope()`

## JOURNEY

[旅程与命途](../docs/module-files.md#journey)

- [engine/journey-orbs.mjs](../engine/journey-orbs.mjs)　`JOURNEY_ORB_CSS`、`createJourneyOrbRegistry()`、`mountJourneyOrbs()`
- [engine/journey-panels.mjs](../engine/journey-panels.mjs)　`mountCharactersJourneyPanel()`、`mountJourneyField()`、`mountOffstageJourneyPanel()`、`mountRelationsJourneyPanel()`、`mountTimelineJourneyPanel()`、`mountUserJourneyPanel()`
- [engine/journey-projection.mjs](../engine/journey-projection.mjs)　`displayJourneyReference()`、`journeyFieldLabel()`、`journeyFieldVisible()`、`journeyHoldingOwnedBy()`、`projectJourneyCharacters()`、`projectJourneyConditions()`、`projectJourneyInventory()`、`projectJourneyOffstage()`、`projectJourneyRelations()`、`projectJourneyTimeline()`
- [engine/journey-status.mjs](../engine/journey-status.mjs)　`DEFAULT_JOURNEY_PROFILE`、`JOURNEY_STATUS_CSS`、`journeyWorldName()`、`mountJourneyStatus()`、`normalizeJourneyStatusProfile()`、`projectJourneyStatus()`
- [engine/journey-tooltip.mjs](../engine/journey-tooltip.mjs)　`bindJourneyTooltip()`、`closeJourneyTooltip()`
- [engine/fate-atlas.mjs](../engine/fate-atlas.mjs)　`FATE_REFERENCE_LABELS`、`FATE_VALUE_MAPPING`、`fateDetailFields()`、`fateDossierCoverage()`、`fateSeedFromProjection()`、`mapFateDossier()`、`mapFateGauges()`、`mapFateSubarchive()`、`projectFateCharacter()`
- [engine/worldline-panel-runtime.mjs](../engine/worldline-panel-runtime.mjs)　`createWorldlinePanelRuntime()`
- [engine/worldline-ui.mjs](../engine/worldline-ui.mjs)　`renderWorldlineConfiguration()`
- [engine/fate-turn.mjs](../engine/fate-turn.mjs)　`applyFate()`、`fateGroups()`、`fateHeading`、`fateMessages()`、`fatePromptStatus()`、`fateRow`、`separateFate()`
- [status/chapters.js](../status/chapters.js)　`awareness`、`beats`、`blankChapter()`、`chances`、`chapterFields`、`chapterLines()`、`chapterRule`、`witness`
- [status/fate-guide.js](../status/fate-guide.js)　`adjust`、`draftMessages()`、`fill`、`formatRow()`、`narration()`、`outline`、`privateFormat`、`scale()`、`scene`、`weave()`
- [status/field-bank.js](../status/field-bank.js)　`bucket17`、`darkFieldIds`、`diaryIds`、`localFields`、`recognition`
- [status/folio-art.js](../status/folio-art.js)　`beats()`、`blockPress()`、`drama()`、`faceplate()`、`faceplate2()`、`lineIn()`、`nib()`、`openDoors()`、`paperFlight()`、`postage()`、`proofHand()`、`seal()`、`seal2()`、`shadowLine()`、`shore()`、`slipBook()`、`stairs()`、`threshold()`、`trackSteps()`、`twins()`、`wheels()`
- [status/folio-reader.js](../status/folio-reader.js)　`mountFate()`
- [status/folio-state.js](../status/folio-state.js)　`applyDraft()`、`blankFolio()`、`currentChapter()`、`draftSlot()`、`entryKey()`、`folioPages()`、`newPage()`、`pageDraft()`、`proposal()`、`unknown()`、`validEdit()`、`validatePage()`
- [status/folio.js](../status/folio.js)　`createFolio()`
- [status/volumes.js](../status/volumes.js)　`decks`、`volumes`
- [engine/heart-host.mjs](../engine/heart-host.mjs)　`mountHeartHost()`
- [engine/heart-store.mjs](../engine/heart-store.mjs)　`HEART_DEFAULT`、`HEART_WORLD`、`checkHeartDefault()`、`fateStatus()`、`heartId()`、`heartPrivacyStatus()`、`heartSchema()`、`heartScope()`、`heartStatus()`、`openHeartStore()`
- [status/view.js](../status/view.js)　`mountStatus()`
- [status/editor.js](../status/editor.js)　`createEditor()`
- [status/config.js](../status/config.js)　`archiveAxis()`、`checkLayout()`、`defaults()`、`enabled()`、`layoutOf()`、`pages`、`themes`
- [status/art.js](../status/art.js)　`I()`、`corner`、`gleam`、`sprig`
- [status/catalog.js](../status/catalog.js)　`F`、`extra`、`kits`

## MEDIA

[素材、媒体与音频](../docs/module-files.md#media)

- [engine/kokoro-layout.mjs](../engine/kokoro-layout.mjs)　`layout`
- [engine/kokoro-ort.mjs](../engine/kokoro-ort.mjs)　`kernel`
- [engine/kokoro-worker.mjs](../engine/kokoro-worker.mjs)　`kokoroWorker()`
- [engine/local-voice.mjs](../engine/local-voice.mjs)　`readAs()`、`readings()`、`voiceAssignments()`
- [engine/media-reader.mjs](../engine/media-reader.mjs)　`createMediaReader()`、`localVoices()`、`spokenLine()`
- [engine/offline-voice.mjs](../engine/offline-voice.mjs)　`offlineVoice()`、`voiceWav()`
- [engine/synthesis-net.mjs](../engine/synthesis-net.mjs)　`codes`、`credential()`、`portNo()`、`problem()`、`safeCode()`、`services`、`synthesisNet()`
- [engine/synthesis-profiles.mjs](../engine/synthesis-profiles.mjs)　`forSpeaker()`、`isActor()`、`normalizeProfile()`、`profileAt()`、`profileChange()`、`profileId()`、`profileSchema`、`voiceTargets()`
- [engine/synthesis-ui.mjs](../engine/synthesis-ui.mjs)　`mountSynthesis()`、`picturePrompt()`
- [engine/voice-recipe.mjs](../engine/voice-recipe.mjs)　`bank`、`importRecipe()`、`model`、`normalizeMix()`、`recipe()`
- [engine/media-cache.mjs](../engine/media-cache.mjs)　`createMediaCache()`
- [engine/media-database.mjs](../engine/media-database.mjs)　`MEDIA_DATABASE`、`MEDIA_DATABASE_VERSION`、`MEDIA_STORES`、`mediaDatabaseSchema()`、`openExistingMediaDatabase()`、`openMediaDatabase()`、`relocateLegacyMediaDatabases()`
- [engine/media-form-contract.mjs](../engine/media-form-contract.mjs)　`MEDIA_FORM_FIELDS`、`PRESENTATION_MEDIA_FIELDS`、`extendMediaCatalog()`
- [engine/media-manager-ui.mjs](../engine/media-manager-ui.mjs)　`renderMediaSourceManager()`
- [engine/media-sources.mjs](../engine/media-sources.mjs)　`MEDIA_SOURCE_LIMITS`、`gitAssetUrl()`、`listGitAssets()`、`mediaKindFromPath()`、`parseGitSource()`、`resolveGitCommit()`、`validateDownloadedAsset()`
- [engine/music-sources.mjs](../engine/music-sources.mjs)　`lineAt()`、`musicSources()`、`timedLyrics()`
- [engine/world-sound.mjs](../engine/world-sound.mjs)　`isSoundRule()`、`isSoundSlot()`、`soundLabel()`、`soundUses`、`worldSoundBank()`
- [engine/music-player.mjs](../engine/music-player.mjs)　`mountMusic()`、`mountTopPlayer()`
- [engine/management-style.mjs](../engine/management-style.mjs)　`managementStyle`
- [engine/audio-controller.mjs](../engine/audio-controller.mjs)　`AUDIO_DEFAULTS`、`createAudioController()`
- [media-atlas-ui.js](../media-atlas-ui.js)　`renderMediaAtlas()`
- [media-atlas.js](../media-atlas.js)　`MEDIA_LOCATOR_PREFIX`、`MEDIA_SCOPE_LABELS` ← `MEDIA_SCOPE_LABELS` MEDIA [media-contract.js](../media-contract.js)、`MEDIA_TABLE` ← `MEDIA_TABLE` MEDIA [media-contract.js](../media-contract.js)、`MEDIA_USE_LABELS` ← `MEDIA_USE_LABELS` MEDIA [media-contract.js](../media-contract.js)、`createAtlasMediaProjection()`、`createChatMediaAtlas()`、`createMediaAssetStore()`、`mediaAspectFrame()` ← `mediaAspectFrame` MEDIA [media-contract.js](../media-contract.js)、`mediaTargets()`、`projectMediaBundle()`
- [media-contract.js](../media-contract.js)　`MEDIA_CALL_TABLE`、`MEDIA_PROMPT_CONTRACT`、`MEDIA_SCOPE_LABELS`、`MEDIA_TABLE`、`MEDIA_USE_LABELS`、`mediaAspectFrame()`、`mediaTargetCandidates()`、`mediaUse()`、`resolveMediaTarget()`、`selectBoundMedia()`
- [bubble-audio.js](../bubble-audio.js)　`createBubbleAudio()`
- [touch-audio.js](../touch-audio.js)　`SOUNDS`、`createTouchAudio()`、`synthesizeTouch()`
- [rendering-resources.js](../rendering-resources.js)　`BOUND_MEDIA_CSS`、`BUILTIN_RESOURCES`、`RENDERING_CONTRACT`、`RESOURCE_SLOTS`、`configureRenderingMedia()`、`configureRenderingResources()`、`getRenderingResources()`、`projectRendering()`、`renderingIds()`、`renderingResources()`、`resolveBoundHeart()`、`resolveRendering()`、`resourcePromptSlots()`

## READ

[阅读、书签与区块](../docs/module-files.md#read)

- [chapter-gallery.js](../chapter-gallery.js)　`mountChapterGallery()`
- [chapter-library.js](../chapter-library.js)　`chapterHeading()`、`chapterNames()`、`chapterNav()`、`chapterReadable()`、`chapterRecords()`、`chapterStyle`、`createChapterShelf()`、`historyHints()`、`mountChapterDirectory()`
- [engine/reading-bookmarks.mjs](../engine/reading-bookmarks.mjs)　`editBookmarks()`
- [engine/story-block-renderer.mjs](../engine/story-block-renderer.mjs)　`STORY_BLOCK_CSS`、`mountStoryBlockDocument()`
- [engine/story-blocks.mjs](../engine/story-blocks.mjs)　`BLOCK_ALIASES`、`displayStoryBlocks()`、`hasStoryBlockHeaders()`、`parseStoryBlocks()`、`storyBlockLayout()`、`storyBlockText()`
- [engine/display-format.mjs](../engine/display-format.mjs)　`displayFormatGroups()`、`displayFormatMaterial()`、`restoreDisplayFormatEntities()`
- [engine/display.mjs](../engine/display.mjs)　`displayProjection()`、`inspectMatrix()`、`readMatrixDetails()`、`readMatrixPublic()`、`runMatrixDisplay()`
- [reading-blocks.js](../reading-blocks.js)　`readerStyles`、`readingStyles`
- [reading-frame.js](../reading-frame.js)　`readingFrameStyle()`
- [reading-light.js](../reading-light.js)　`illuminate()`、`sky()`、`trace()`
- [reading-palette.js](../reading-palette.js)　`readingPalette()`、`setReadingPalette()`
- [reading-scene.js](../reading-scene.js)　`mountReadingTouch()`、`mountSky()`、`readingScene()`、`skyImage()`、`tapScene()`
- [reader-compat.js](../reader-compat.js)　`adaptReaderModule()`、`expandPermission()`
- [reader-layer.js](../reader-layer.js)　`projectReaderLayer()`
- [reader-library.js](../reader-library.js)　`readingLibrary()`
- [reader.js](../reader.js)　`clearReaderCache()`、`inspectMessage()`、`journeyCompatibilityText()`、`journeyEmptyText`、`messageCacheReport()`、`mountMessageReader()`、`prepareMessageProjection()`、`prepareReaderMessage()`、`readerCacheGeneration()`、`readerCacheState()`、`readerErrorCode()`、`readerErrorText()`、`reconcileReaderCache()`、`startReaderCache()`
- [prose-asides.js](../prose-asides.js)　`ASIDE_CSS`、`makeProseAside()`
- [prose-dialogue-style.js](../prose-dialogue-style.js)　`DIALOGUE_CSS`
- [prose-dialogue.js](../prose-dialogue.js)　`dialogueBlocks`
- [prose.js](../prose.js)　`formatProse()`、`proseCSS`、`proseStyles()`
- [body-content.js](../body-content.js)　`mountBodyContent()`
- [body-display-runs.js](../body-display-runs.js)　`projectBodyRuns()`
- [paragraph-actions.js](../paragraph-actions.js)　`LONG_PRESS_TOOLS`、`longPressSlots()`、`mountParagraphActions()`、`paragraphInteractionCSS`、`paragraphTargets()`
- [display-cache.js](../display-cache.js)　`createDisplayCache()`
- [display-records.js](../display-records.js)　`displayRecordSource()`
- [display-repair.js](../display-repair.js)　`displayReplySource()`
- [display-settings.js](../display-settings.js)　`DISPLAY_DEFAULTS`、`DISPLAY_FIELDS`、`DISPLAY_NUMBER_FIELDS`、`displayFieldValid()`、`displayOverrides()`、`displayValues()`、`mountDisplaySettings()`、`withDisplayOverrides()`
- [display-start-prefix.js](../display-start-prefix.js)　`displayStartReplySource()`
- [markdown-code.js](../markdown-code.js)　`protectCode()`

## NATIVE

[原生卡和侧栏](../docs/module-files.md#native)

- [native-beauty.js](../native-beauty.js)　`createNativeBodyFormatter()`、`preferNativeBeauty()`
- [native-body.js](../native-body.js)　`bodyDisplayParts()`、`canonicalNativeSource()`、`nativeBodyParts()`、`nativePanelSourceIdentities()`、`prepareNativeBodyMarkdown()`、`requiresNativePanel()`
- [native-display.js](../native-display.js)　`createNativeDisplayPipeline()`
- [native-panel-formatting.js](../native-panel-formatting.js)　`installNativePanelFormatting()`
- [native-panel-source.js](../native-panel-source.js)　`nativePanelContentProcessor()`、`prepareNativePanelSource()`
- [native-panels.js](../native-panels.js)　`captureNativePanelSources()`、`preserveNativePanels()`、`requiresNativePanel()` ← `requiresNativePanel` NATIVE [native-body.js](../native-body.js)、`resetNativePanelSources()`
- [native-regex-diagnostic.js](../native-regex-diagnostic.js)　`collectNativeRegexDiagnostic()`
- [native-render-diagnostic.js](../native-render-diagnostic.js)　`inspectJourneyFrame()`、`inspectNativeRender()`
- [native-runtime-diagnostic.js](../native-runtime-diagnostic.js)　`collectNativeRuntimeDiagnostic()`、`nativeRuntimeDiagnosticSummary()`
- [panel-surface.js](../panel-surface.js)　`createPanelSurface()`、`hideAllPanels()`、`hideFullPanels()`、`refreshPanelFonts()`
- [round-panels.js](../round-panels.js)　`WATER_CONTROL_CSS` ← `WATER_CONTROL_CSS` 索引范围外、`mountRoundPanel()`

## HOME

[主页、主题与动效](../docs/module-files.md#home)

- [home-art.js](../home-art.js)　`homeAsset()`、`mountHomeArt()`
- [home-directory.js](../home-directory.js)　`changeDirectory()`、`directoryEntry()`、`directoryState()`、`directoryToken()`、`mountDirectoryHold()`
- [home-hair-motion.js](../home-hair-motion.js)　`HAIR_GROUPS`、`hairPose()`、`prepareHair()`
- [home-water-renderer.js](../home-water-renderer.js)　`blinkAmount()`、`controller()`、`createBubbleField()`、`draw()`、`shift()`、`shiftY()`
- [home.js](../home.js)　`mountHome()`、`waterForm()`
- [engine/global-theme.mjs](../engine/global-theme.mjs)　`applyWorldTheme()`、`isThemeToken()`、`normalizeWorldTheme()`、`worldThemeVariant()`
- [engine/theme-pack.mjs](../engine/theme-pack.mjs)　`validateEffectPreset()`、`validateFontAsset()`、`validateThemeFamily()`
- [appearance-settings.js](../appearance-settings.js)　`APPEARANCE_OWNERS`、`COMMON_FIELDS`、`appearanceFields()`、`appearanceOverrides()`、`appearanceValues()`、`mountAppearanceSettings()`、`withAppearanceOverrides()`
- [visual-assets.js](../visual-assets.js)　`characterFrames`、`journeyArt`、`journeyIcons`、`motionManifest`、`phoneResources`、`visualAssets`
- [visual-theme.js](../visual-theme.js)　`waterStyle`
- [font-library.js](../font-library.js)　`FONT_LIMIT`、`downloadGoogleFont()`、`fetchBytes()`、`fontURL()`、`inspectFont()`、`prepareFont()`
- [font.js](../font.js)　`loadReadingFont()`
- [global-fonts.js](../global-fonts.js)　`createGlobalFonts()`、`fontPreferences()`、`refreshFontDocuments()`
- [theme-workbench.js](../theme-workbench.js)　`mountThemeWorkbench()`
- [atmosphere-engine.js](../atmosphere-engine.js)　`createAtmosphere()` ← `create`
- [atmosphere-scene.js](../atmosphere-scene.js)　`mountAtmosphere()`
- [atmosphere-weather.js](../atmosphere-weather.js)　`createWeather()`
- [ocean-material.js](../ocean-material.js)　`oceanMaterial`
- [lower-water-motion.js](../lower-water-motion.js)　`warpLowerWater()`、`waterOffset()`
- [emotion-catalog.js](../emotion-catalog.js)　`EMOTIONS`、`emotionCatalog()`、`mountEmotionAtlas()`
- [touch-feedback.js](../touch-feedback.js)　`mountTouchFeedback()`
- [control-tap-feedback.js](../control-tap-feedback.js)　`TAP_CONTROLS`、`mountControlTapFeedback()`、`registerTapFrame()`

## SETTING

[导航与设置](../docs/module-files.md#setting)

- [settings-app.js](../settings-app.js)　`mountSettingsApp()`
- [settings-home.js](../settings-home.js)　`mountSettingsHome()`
- [settings-navigation.js](../settings-navigation.js)　`KNOWN_DRAWERS`、`SETTINGS_DESTINATIONS`、`SETTINGS_GROUP`、`filterSettingsDestinations()`、`settingsDestinations()`
- [settings-unsaved.js](../settings-unsaved.js)　`mountUnsavedPrompt()`
- [navigation.js](../navigation.js)　`mountMessageNavigation()`、`readingIndex()`
- [engine/ui.mjs](../engine/ui.mjs)　`matrixConfigurationService()`、`mountMatrixConfiguration()`
- [ui-operation.js](../ui-operation.js)　`createUiOperations()`、`messageActionExclusive()`
- [layout.js](../layout.js)　`DRAWERS`、`SECTIONS`、`VERSION`、`chatPreview()`、`chatTitle()`、`drawerEntries()`、`drawerIsOpen()`、`drawerPart()`、`installComposer()`、`mountLayout()`
- [floating-bounds.js](../floating-bounds.js)　`floatingBounds()`
- [fullscreen.js](../fullscreen.js)　`immersiveState()`、`immersiveSupported()`
- [assistant-app.js](../assistant-app.js)　`mountAssistantApp()`
- [notebook.js](../notebook.js)　`mountNotebook()`、`notebookEntry()`、`publicJourneyText()`
- [pet.js](../pet.js)　`mountPet()`、`petBounds`

## CHAT

[消息、输入与行动](../docs/module-files.md#chat)

- [engine/actions.mjs](../engine/actions.mjs)　`applyEventQuest()`、`installActions()`
- [actions.js](../actions.js)　`ACTION_MODES`、`executeAction()`、`mountActionChoice()`
- [chat-loading.js](../chat-loading.js)　`createChatLoadingController()`、`messageLimit()`、`mountChatLoadingSettings()`
- [chat-persistence-error.js](../chat-persistence-error.js)　`describeChatMetadataFailure()`
- [chat-selection.js](../chat-selection.js)　`chatSelectionDiagnostic()`、`chatSelectionSummary()`、`notifySelectedChatContent()`、`selectChatReady()`
- [message-cache-scheduler.js](../message-cache-scheduler.js)　`createMessageCacheScheduler()`
- [message-cache.js](../message-cache.js)　`createMessageCache()`、`messageCacheInventory()`、`messageCacheOwner()`
- [message-cover.js](../message-cover.js)　`messageCardCover()`
- [message-event-scheduler.js](../message-event-scheduler.js)　`createMessageEventScheduler()`、`messageEventId()`
- [message-preparation.js](../message-preparation.js)　`createMessagePreparation()`
- [message-ui.js](../message-ui.js)　`mountChatEffects()`、`mountLiveJourney()`、`mountMessageAppearance()`、`mountMessageVisual()`
- [input-shortcuts.js](../input-shortcuts.js)　`DEFAULT_SLOTS`、`appendPhrase()`、`mountInputShortcuts()`、`shortcutPreferences()`
- [edit-toolbar.js](../edit-toolbar.js)　`createEditToolbarPlacement()`
- [scroll-chain.js](../scroll-chain.js)　`mountScrollChain()`
- [swipe-gestures.js](../swipe-gestures.js)　`createSwipeGestureControl()`、`mountSwipeGestureToggle()`
- [communication.js](../communication.js)　`TURN_DIRECTION_KEY`、`appendContractorMessages()`、`appendDeliveryMaterial()`、`assertDeliveryTail()`、`communicationMessages()`、`communicationScope()`、`contractorMessages()`、`createCommunication()`、`lockDeliveryTail()`、`mountCommunication()`、`readTurnDirection()`、`syncTurnDirectionEditor()`
- [model.js](../model.js)　`capture()`、`groupContacts()`、`validate()`

## TRACE

[诊断与导出](../docs/module-files.md#trace)

- [inspection-report.js](../inspection-report.js)　`INSPECTION_SCHEMA`、`collectInspectionReport()`、`inspectionReportSummary()`、`pendingInspectionReport()`、`safeDanmakuInspection()`、`safeDataInspection()`、`safeForumInspection()`、`safeRuntimeInspection()`
- [runtime-health.js](../runtime-health.js)　`createHealth()`、`createRefreshActions()`、`healthText()`、`safeHealth()`
- [engine/context-recorder.mjs](../engine/context-recorder.mjs)　`createMatrixContextRecorder()`、`sanitizeContextValue()`
- [engine/browser-download.mjs](../engine/browser-download.mjs)　`downloadJson()`、`downloadText()`
- [config/context-export.js](../config/context-export.js)　`contextRecord()`、`copyContextText()`、`exportContextText()`、`transportSummary()`
- [config/context-inspector.js](../config/context-inspector.js)　`contextEntries()`、`contextEntry()`、`contextSnapshotNote()`、`mountContextInspector()`

## SHEETS

[业务任务与表单面板](../docs/module-files.md#sheets)

- [tables/app.js](../tables/app.js)　`mountTableApp()`
- [tables/assistant.js](../tables/assistant.js)　`configurationLabel()`、`configurationView()`、`createTableAssistant()`、`editablePaths()`
- [tables/continuity.js](../tables/continuity.js)　`configureTableContinuity()`、`continuityWorld()`、`isTableContinuity()`
- [tables/interface-config.js](../tables/interface-config.js)　`interfaceSnapshot()`、`validateInterfaceSettings()`
- [tables/modes.js](../tables/modes.js)　`FILL_FLOW`、`IDENTITY_ENTRIES`、`TABLE_MODES`、`addSlotRouting()`、`auxiliaryEntries()`、`auxiliaryWire`、`compileTaskMode()`、`creationEntries()`、`taskWorkflow()`
- [tables/native-config.js](../tables/native-config.js)　`EMPTY_NATIVE`、`NATIVE_CONTRACT`、`NATIVE_PATH`、`createNativeConfiguration()`、`createRegexGate()`、`validateNativeConfig()`
- [tables/paired-preset.js](../tables/paired-preset.js)　`pairedPreset()`、`taskMessages()`
- [tables/panel.js](../tables/panel.js)　`mountTablePanel()`
- [tables/pipes.js](../tables/pipes.js)　`PIPES_GUIDE`、`compactMaterial()`、`pipeCell()`、`registryFromPipes()`、`registryToPipes()`、`rowsFromPipes()`、`rowsToPipes()`
- [tables/prompts.js](../tables/prompts.js)　`ARCHIVE_REVIEW_CONTRACT`、`AUX_TASKS`、`NARRATIVE_TAGS`、`TABLE_TASK_ALIASES`、`archiveInstructions()`、`registerTableTasks()`
- [tables/reconcile.js](../tables/reconcile.js)　`fieldMerge()`、`mergeRegistries()`、`reconcileProposal()`
- [tables/run-view.js](../tables/run-view.js)　`mountRunView()`、`runDiagnostic()`
- [tables/schema.js](../tables/schema.js)　`FORMAT`、`FORM_GROUPS`、`TABLES`、`TABLE_SETTINGS`、`TYPES`、`addTypes()`、`check()`、`copy()`、`defaultRegistry()`、`derive()`、`formula()`、`isObjectType()`、`mapRowReferences()`、`mapValue()`、`normalized()`、`object()`、`references()`、`registryIndex()`、`sameDefinition()`、`tableSettings()`、`typeFields()`、`upgradeRegistry()`、`validateFields()`、`validateFormula()`、`validateReferences()`、`validateRow()`、`validateScale()`、`valueValid()`
- [tables/service.js](../tables/service.js)　`createTableService()`
- [tables/slots.js](../tables/slots.js)　`SLOT_NAMES`、`SLOT_ROUTER`、`SLOT_TARGETS`、`materialSlots()`、`preprocessTask()`、`slotText()`、`taskSlots()`
- [tables/style-rules.js](../tables/style-rules.js)　`BUILTIN_STYLE_RULES`、`STYLE_GUIDANCE`、`compileRule()`、`routeStyleRules()`、`scanStyle()`、`stylePrompt()`、`styleRules()`
- [tables/task-profiles.js](../tables/task-profiles.js)　`SIMPLE_FORM_CONTRACT`、`TASK_PROFILES`、`sheetTaskProfile()`、`taskProfile()`
- [tables/vectors.js](../tables/vectors.js)　`createNativeVectors()`

## PROTOCOL

[写作配置与历史协议边界](../docs/module-files.md#protocol)

- [config/authoring-mode.js](../config/authoring-mode.js)　`applyUtilityAuthoring()`、`utilityAuthoring()`
- [config/composer-draft.js](../config/composer-draft.js)　`isolateComposerDraft()`
- [config/core.js](../config/core.js)　`FEATURES`、`KEY`、`KINDS`、`PREFERENCE_FIELDS`、`TASKS`、`WORKFLOW_DETAILS`、`cleanExport()`、`clone()`、`compileSelected()`、`configuredWorld()`、`contextOwner()`、`createStore()`、`defaultMode()`、`defaultWorld()`、`effectiveResources()`、`emptyConfig()`、`fail()`、`plain()`、`preferenceSettings()`、`register()`、`registry`、`resolveRoute()`、`resourcePromptText()`、`resourceText()`、`resources()`、`validateConfig()`、`validateResource()`、`workflowDetail()`、`worldKey()`
- [config/english-rules.js](../config/english-rules.js)　`CATEGORY_ROWS`、`ENGLISH_RULES`、`FEATURE_RULES`
- [config/initiative.js](../config/initiative.js)　`INITIATIVE_LEVELS`、`LEGACY_INITIATIVE`、`applyInitiative()`、`initiativeBlockers()`、`initiativeNotice()`、`initiativeRule()`、`prepareInitiative()`、`selectedInitiative()`
- [config/language.js](../config/language.js)　`applyDialogueLanguage()`、`deduplicateLanguageDelivery()`、`languageView()`、`setDefaultLanguage()`、`setDialogueLanguage()`、`validateDefaultLanguage()`、`validateDialogueLanguage()`
- [config/memory-output.js](../config/memory-output.js)　`MEMORY_DELIVERY`、`MEMORY_EXAMPLE`、`MEMORY_RULES`、`applyMemoryOutputContract()`、`applyTableArchiveMemory()`
- [config/native-mvu.js](../config/native-mvu.js)　`GROUPED_NATIVE_DISPLAY_EXAMPLE`、`GROUPED_NATIVE_DISPLAY_ROUTE`、`NATIVE_DISPLAY_EXAMPLE`、`NATIVE_DISPLAY_ROUTE`、`applySourceOutputRoutes()`、`nativeMvuDeclaration()`、`nativeMvuFormats()`、`prepareNativeMvu()`
- [config/native-protocol-guard.js](../config/native-protocol-guard.js)　`detectNativeProtocol()`、`guardNativeProtocolStream()`
- [config/panel-style.js](../config/panel-style.js)　`PANEL_CSS`
- [config/rule-text.js](../config/rule-text.js)　`NARRATIVE_RULE_FIELD`、`applyNarrativeRules()`、`narrativeRuleDefault()`、`narrativeRuleRows()`、`resetNarrativeRule()`、`setNarrativeRule()`、`validateNarrativeRules()`
- [config/style-cards.js](../config/style-cards.js)　`AESTHETICS`、`STYLE_CARDS`、`STYLE_CARD_ROLES`、`USER_POSITIONS`、`currentStyleCard()`、`isDirectionCard()`、`styleCardIds()`、`styleProjection()`、`validateStyleCards()`、`viewSelection()`
- [config/user-voice.js](../config/user-voice.js)　`USER_VOICE_FIELDS`、`applyUserVoiceGuidance()`、`userVoiceRules()`、`validateUserVoice()`
- [config/workflow.js](../config/workflow.js)　`condenseWorkflow()`、`selectWorkflow()`
- [onepass/creative.mjs](../onepass/creative.mjs)　`COMPACT_CREATIVE_STAGES`、`CREATIVE_BLOCKS`、`CREATIVE_STAGES`、`applyCreativeRevision()`
- [onepass/injection.mjs](../onepass/injection.mjs)　`applyOnePassSelectedMaterials()`、`applyOnePassSource()`、`assertOnePassInjection()`、`enabledOnePassEntries()`、`resolveOnePassSource()`
- [onepass/pipes.mjs](../onepass/pipes.mjs)　`PIPE_ROWS`、`compilePipeRecords()`、`decodePipeCell()`、`parsePipeBlock()`、`splitPipeRaw()`
- [onepass/preset.mjs](../onepass/preset.mjs)　`ONEPASS_CONTRACT`、`ONEPASS_ID`、`ONEPASS_KEYS`、`isOnePassPreset()`、`onePassEntries()`
- [onepass/reply.mjs](../onepass/reply.mjs)　`ONEPASS_ORDER`、`inspectOnePass()`、`isOnePassReply()` ← `isOnePassReply` PROTOCOL [onepass/source.mjs](../onepass/source.mjs)、`onePassEnvelope()`、`parseOnePassReply()`、`readOnePassDetails()`、`readOnePassPublic()`、`runOnePassDisplay()`
- [onepass/source.mjs](../onepass/source.mjs)　`isOnePassReply()`、`isOnePassRootId()`、`onePassStoryText()`
- [six/host-companion-wire.mjs](../six/host-companion-wire.mjs)　`companionSlots()`
- [six/paragraph-contract.mjs](../six/paragraph-contract.mjs)　`PARAGRAPH_CONTRACT`、`updateParagraphContract()`
- [six/paragraphs.mjs](../six/paragraphs.mjs)　`parseNumberedBody()`、`parseNumberedFragment()`
- [six/preset.mjs](../six/preset.mjs)　`DEFAULT_MOODS`、`FULL_PRESET_VERSION`、`PROTECTED_KEYS`、`SIX_KEYS`、`fullDefaultConfiguration()`、`isSixPreset()`、`renderPreferences()`、`sixEntries()`
- [six/reply.mjs](../six/reply.mjs)　`AFTER_ROWS`、`BEFORE_ROWS`、`V3_REPLY_ORDER`、`extractV3Body()`、`inspectV3Message()`、`isV3ReplyCandidate()`、`isV3ReplyMessage()`、`parseV3Envelope()`、`parseV3Reply()`、`readV3Block()`、`readV3Details()`、`readV3Journey()`、`readV3Paragraphs()`、`readV3PublicEnvelope()`、`runV3Display()`、`splitV3Cells()`
- [six/source.mjs](../six/source.mjs)　`W22_ENTRIES`
- [engine/prose-style-policy.mjs](../engine/prose-style-policy.mjs)　`PROSE_STYLE_REVISIONS`、`resolveProseStyleText()`
- [heart-contract.js](../heart-contract.js)　`HEART_DIRECTIONS`、`heartRule()`、`requireMoodNames()`、`selectedHeartDirections()`、`titleRule`
- [protocol-code-literals.js](../protocol-code-literals.js)　`createProtocolLiteralReader()`

## COMMON

[共用工具与构建](../docs/module-files.md#common)

- [engine/common.mjs](../engine/common.mjs)　`class EngineError`、`asError()`、`clone()`、`cloneJson()`、`createSha256()`、`decimal()`、`decimalParts()`、`decode()`、`digest()`、`digestAsync()`、`fail()`、`immutableValue()`、`normalizeIdentityName()`、`own()`、`ratePath()`、`sha256()`、`sha256Async()`、`stable()`、`stableId()`
- [engine/uuid.mjs](../engine/uuid.mjs)　`uuid5()`
- [engine/text-search.mjs](../engine/text-search.mjs)　`occurrences()`
- [engine/public-fragment.mjs](../engine/public-fragment.mjs)　`fragmentNotice()`、`publicFragment()`
- [icons.js](../icons.js)　`iconMarkup()`
- [utility-style.js](../utility-style.js)　`UTILITY_STYLE`、`scopedUtilityStyle()`

## 同名导出

共有 83 个公开名出现在不同文件中。请先跟随来源核对转导出，再比较输入、权限、返回值和副作用。同名本身不足以判定重复。

- `ARCHIVE_PROTOCOL`　MEM [engine/archive.mjs](../engine/archive.mjs) · CHECK [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)
- `ARCHIVE_ROUTES`　MEM [engine/archive.mjs](../engine/archive.mjs) · CHECK [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)
- `ARCHIVE_TABLE_IDS`　MEM [engine/archive.mjs](../engine/archive.mjs) · CHECK [engine/reply-form-ownership.mjs](../engine/reply-form-ownership.mjs)
- `H`　WORLD [engine/atelier/facade.mjs](../engine/atelier/facade.mjs) · WORLD [engine/atelier/isle.mjs](../engine/atelier/isle.mjs)
- `MEDIA_SCOPE_LABELS`　MEDIA [media-atlas.js](../media-atlas.js) · MEDIA [media-contract.js](../media-contract.js)
- `MEDIA_TABLE`　MEDIA [media-atlas.js](../media-atlas.js) · MEDIA [media-contract.js](../media-contract.js)
- `MEDIA_USE_LABELS`　MEDIA [media-atlas.js](../media-atlas.js) · MEDIA [media-contract.js](../media-contract.js)
- `PERSONA_GROUPS`　MEM [engine/codex-character-view.mjs](../engine/codex-character-view.mjs) · USER [engine/persona.mjs](../engine/persona.mjs)
- `PERSONA_PATHS`　MEM [engine/codex-character-view.mjs](../engine/codex-character-view.mjs) · USER [engine/persona.mjs](../engine/persona.mjs)
- `PREFERENCE_GROUPS`　PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs) · PREF [engine/preferences.mjs](../engine/preferences.mjs)
- `TRANSPORT_MODES`　DELIVER [config/text-transport.js](../config/text-transport.js) · DELIVER [config/transport-modes.js](../config/transport-modes.js)
- `USER_PREFERENCE_GROUP`　PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs) · PREF [engine/preferences.mjs](../engine/preferences.mjs)
- `W`　WORLD [engine/atelier/facade.mjs](../engine/atelier/facade.mjs) · WORLD [engine/atelier/isle.mjs](../engine/atelier/isle.mjs)
- `appearanceFields`　HOME [appearance-settings.js](../appearance-settings.js) · WORLD [engine/atelier/design.mjs](../engine/atelier/design.mjs)
- `at`　WORLD [engine/atelier/atlas.mjs](../engine/atelier/atlas.mjs) · WORLD [engine/atelier/grid.mjs](../engine/atelier/grid.mjs)
- `beats`　JOURNEY [status/chapters.js](../status/chapters.js) · JOURNEY [status/folio-art.js](../status/folio-art.js)
- `building`　WORLD [engine/atelier/facade.mjs](../engine/atelier/facade.mjs) · WORLD [engine/atelier/pixel-spec.mjs](../engine/atelier/pixel-spec.mjs)
- `calendar`　WORLD [engine/atelier/genesis-cast.mjs](../engine/atelier/genesis-cast.mjs) · WORLD [engine/atelier/traveler.mjs](../engine/atelier/traveler.mjs)
- `catalog`　WORLD [engine/atelier/catalog.mjs](../engine/atelier/catalog.mjs) · WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/genesis-catalog.mjs](../engine/atelier/genesis-catalog.mjs)
- `channels`　AUX [engine/extension-sources.mjs](../engine/extension-sources.mjs) · WORLD [engine/reading-profile.mjs](../engine/reading-profile.mjs)
- `check`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · SHEETS [tables/schema.js](../tables/schema.js)
- `clone`　CAST [character-group-store.js](../character-group-store.js) · PROTOCOL [config/core.js](../config/core.js) · COMMON [engine/common.mjs](../engine/common.mjs)
- `comparisonType`　MATERIAL [engine/record-parameters.mjs](../engine/record-parameters.mjs) · MATERIAL [engine/record-triggers.mjs](../engine/record-triggers.mjs)
- `contractorMessages`　CHAT [communication.js](../communication.js) · MATERIAL [engine/contractor.mjs](../engine/contractor.mjs)
- `controller`　WORLD [engine/atelier/entry.js](../engine/atelier/entry.js) · HOME [home-water-renderer.js](../home-water-renderer.js)
- `defaults`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/local-art.mjs](../engine/atelier/local-art.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs) · PLAN [engine/companion-policy.mjs](../engine/companion-policy.mjs) · JOURNEY [status/config.js](../status/config.js)
- `digest`　COMMON [engine/common.mjs](../engine/common.mjs) · BOOK [tables/books.js](../tables/books.js)
- `dossier`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `draw`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/isle.mjs](../engine/atelier/isle.mjs) · WORLD [engine/atelier/paint.mjs](../engine/atelier/paint.mjs) · HOME [home-water-renderer.js](../home-water-renderer.js)
- `drawPlan`　WORLD [engine/atelier/layout.mjs](../engine/atelier/layout.mjs) · WORLD [engine/atelier/spaces.mjs](../engine/atelier/spaces.mjs)
- `envelope`　CHECK [engine/reply.mjs](../engine/reply.mjs) · TAG [engine/tags.mjs](../engine/tags.mjs)
- `evaluate`　RULE [engine/condition-engine.mjs](../engine/condition-engine.mjs) · RULE [engine/math.mjs](../engine/math.mjs) · WORLD [engine/world-mechanics.mjs](../engine/world-mechanics.mjs)
- `fail`　PROTOCOL [config/core.js](../config/core.js) · COMMON [engine/common.mjs](../engine/common.mjs)
- `fields`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/story.mjs](../engine/atelier/story.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `fixtures`　WORLD [engine/atelier/actor-world.mjs](../engine/atelier/actor-world.mjs) · WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs)
- `forecast`　WORLD [engine/atelier/duel.mjs](../engine/atelier/duel.mjs) · WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs)
- `goods`　RULE [engine/atelier/loadout.mjs](../engine/atelier/loadout.mjs) · WORLD [engine/atelier/traveler.mjs](../engine/atelier/traveler.mjs)
- `groups`　WORLD [engine/atelier/genesis.mjs](../engine/atelier/genesis.mjs) · WORLD [engine/world-mechanics.mjs](../engine/world-mechanics.mjs)
- `houseLabels`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `isOnePassReply`　PROTOCOL [onepass/reply.mjs](../onepass/reply.mjs) · PROTOCOL [onepass/source.mjs](../onepass/source.mjs)
- `key`　WORLD [engine/atelier/atlas.mjs](../engine/atelier/atlas.mjs) · WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs)
- `legacyTagPack`　TAG [engine/tag-system.mjs](../engine/tag-system.mjs) · TAG [engine/workshop-service.mjs](../engine/workshop-service.mjs)
- `lessons`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/traveler.mjs](../engine/atelier/traveler.mjs)
- `links`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `materialSlots`　RULE [engine/material-slots.mjs](../engine/material-slots.mjs) · SHEETS [tables/slots.js](../tables/slots.js)
- `mediaAspectFrame`　MEDIA [media-atlas.js](../media-atlas.js) · MEDIA [media-contract.js](../media-contract.js)
- `modes`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `names`　WORLD [engine/atelier/design.mjs](../engine/atelier/design.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `normalizeIdentityName`　COMMON [engine/common.mjs](../engine/common.mjs) · ID [engine/object-identity.mjs](../engine/object-identity.mjs)
- `numericType`　MATERIAL [engine/record-commands.mjs](../engine/record-commands.mjs) · MATERIAL [engine/record-subjects.mjs](../engine/record-subjects.mjs)
- `outline`　WORLD [engine/atelier/genesis-cast.mjs](../engine/atelier/genesis-cast.mjs) · JOURNEY [status/fate-guide.js](../status/fate-guide.js)
- `people`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `plots`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `poles`　RULE [engine/condition-engine.mjs](../engine/condition-engine.mjs) · WORLD [engine/world-mechanics.mjs](../engine/world-mechanics.mjs)
- `postCounts`　PHONE [phone-life/social-rules.mjs](../phone-life/social-rules.mjs) · PHONE [phone-life/social.mjs](../phone-life/social.mjs)
- `preferenceGroup`　PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs) · PREF [engine/preferences.mjs](../engine/preferences.mjs)
- `preferenceTextKey`　PREF [engine/preference-identity.mjs](../engine/preference-identity.mjs) · PREF [engine/preferences.mjs](../engine/preferences.mjs)
- `problem`　WORLD [engine/atelier/genesis.mjs](../engine/atelier/genesis.mjs) · MEDIA [engine/synthesis-net.mjs](../engine/synthesis-net.mjs)
- `project`　WORLD [engine/atelier/paint.mjs](../engine/atelier/paint.mjs) · WORLD [engine/genesis-ai.mjs](../engine/genesis-ai.mjs)
- `publicTagDefinition`　TAG [engine/tag-space.mjs](../engine/tag-space.mjs) · TAG [engine/tag-vocabulary.mjs](../engine/tag-vocabulary.mjs)
- `quoteCommerce`　PHONE [phone-life/core.mjs](../phone-life/core.mjs) · PHONE [phone-life/life-extended.mjs](../phone-life/life-extended.mjs)
- `register`　PROTOCOL [config/core.js](../config/core.js) · WORLD [engine/atelier/harbor.mjs](../engine/atelier/harbor.mjs)
- `registry`　PROTOCOL [config/core.js](../config/core.js) · WORLD [engine/atelier/actor-world.mjs](../engine/atelier/actor-world.mjs)
- `renderPreferences`　PREF [engine/preferences-ui.mjs](../engine/preferences-ui.mjs) · PROTOCOL [six/preset.mjs](../six/preset.mjs)
- `repeatedDetails`　WORLD [engine/atelier/genesis-revision.mjs](../engine/atelier/genesis-revision.mjs) · WORLD [engine/creative-variation.mjs](../engine/creative-variation.mjs)
- `replaceDirective`　MATERIAL [engine/directive-text.mjs](../engine/directive-text.mjs) · PREF [engine/preferences.mjs](../engine/preferences.mjs)
- `requiresNativePanel`　NATIVE [native-body.js](../native-body.js) · NATIVE [native-panels.js](../native-panels.js)
- `resolveReadings`　TAG [engine/tag-space.mjs](../engine/tag-space.mjs) · TAG [engine/tag-vocabulary.mjs](../engine/tag-vocabulary.mjs)
- `reviewVariation`　WORLD [engine/atelier/genesis-revision.mjs](../engine/atelier/genesis-revision.mjs) · WORLD [engine/creative-variation.mjs](../engine/creative-variation.mjs)
- `sample`　WORLD [engine/atelier/atlas.mjs](../engine/atelier/atlas.mjs) · WORLD [engine/atelier/genesis-panel.js](../engine/atelier/genesis-panel.js)
- `scene`　WORLD [engine/atelier/art.mjs](../engine/atelier/art.mjs) · PLAN [engine/companion-policy.mjs](../engine/companion-policy.mjs) · JOURNEY [status/fate-guide.js](../status/fate-guide.js)
- `skill`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `snapshot`　WORLD [engine/atelier/ui.js](../engine/atelier/ui.js) · APPS [social-core.mjs](../social-core.mjs)
- `stable`　COMMON [engine/common.mjs](../engine/common.mjs) · BOOK [worldbook-store.js](../worldbook-store.js)
- `stroke`　WORLD [engine/atelier/facade.mjs](../engine/atelier/facade.mjs) · WORLD [engine/atelier/pixel-core.mjs](../engine/atelier/pixel-core.mjs)
- `themes`　WORLD [engine/atelier/design.mjs](../engine/atelier/design.mjs) · JOURNEY [status/config.js](../status/config.js)
- `trendingTopics`　PHONE [phone-life/social-rules.mjs](../phone-life/social-rules.mjs) · PHONE [phone-life/social.mjs](../phone-life/social.mjs)
- `valid`　WORLD [engine/atelier/atlas.mjs](../engine/atelier/atlas.mjs) · WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/grid.mjs](../engine/atelier/grid.mjs)
- `validate`　WORLD [engine/atelier/rules.mjs](../engine/atelier/rules.mjs) · CHAT [model.js](../model.js)
- `validateCondition`　RULE [engine/condition-engine.mjs](../engine/condition-engine.mjs) · RULE [tables/conditions.js](../tables/conditions.js)
- `visibleSocialFeed`　PHONE [phone-life/social-rules.mjs](../phone-life/social-rules.mjs) · PHONE [phone-life/social.mjs](../phone-life/social.mjs)
- `worlds`　WORLD [engine/atelier/game.mjs](../engine/atelier/game.mjs) · WORLD [engine/atelier/worlds.mjs](../engine/atelier/worlds.mjs)
- `wornIds`　RULE [engine/atelier/loadout.mjs](../engine/atelier/loadout.mjs) · WORLD [engine/atelier/pixel-spec.mjs](../engine/atelier/pixel-spec.mjs)
