# 新版设置中心不可回退基线

审计日期：2026-11-30。机器可读明细见 `ui-integration-baseline.json`；该文件从当前工作树权威源提取，不沿用旧摘要数量。

## 审计结论

- Matrix：207 张表，2957 个非别名字段，98 个别名字段。业务／机器／注册／扩展表分类计数分别为 89／19／7／24，与当前扩展后的总表数分别记录，不错误相加冒充全集。
- 偏好：47 组，六个既有分区全部保留。
- 预设：71 个 prompt，69 个启用、2 个停用；完整列表继续由真实预设源驱动。
- 单位：12 个量纲分组，12 个内建单位键。
- 能力：46 个能力族、906 个原生源控件。906 是源控件审计数，不宣称等于独立功能数。

## 五入口归并

| 目标入口 | 能力族数 | 能力 ID |
|---|---:|---|
| play | 12 | persona.identity、persona.binding、persona.backup、config.mode、config.world、config.routes、config.connection、config.format、config.context、config.overview、config.tables、config.play |
| resources | 11 | role.library、role.editor、role.operations、role.chats、group.library、group.members、group.settings、world.books、world.entries、world.scope、world.batch |
| output | 2 | preset.library、preset.prompts |
| appearance | 8 | display.theme、display.cache、display.background、display.atlas、display.pet、display.motion、display.fullscreen、display.font |
| data | 13 | chat.notebook、chat.shortcuts、chat.continue、system.extensions、system.native、system.restore、chat.native、chat.composer、chat.message、chat.reader、home.directory、home.persona、phone.apps |

入口归并只改变导航与视觉组合。`native-delegated` 继续调用既有宿主目标，`tisya-shared-service` 继续调用既有共享服务；不得改写成演示按钮或另建存储。

## 必须保留的生产契约

1. `mountMatrixConfiguration()` 仍是 Matrix 配置唯一组合入口；偏好、媒体、标签、预设、生成参数与表单继续共享同一草稿协调、未保存保护、冲突复核和失败关闭。
2. 表单写入仍经 Runtime／统一服务；媒体仍归 `T_SYS_MEDIA_ASSETS` 与 `tisya-media`；图鉴、存档书、档案书仍为可重建派生投影。
3. 外观继续由 `mountThemeWorkbench()`、`appearance-settings.js` 和 `saveInterfaceSettings()` 持有。夜间模式只扩展现有界面设置，不新建 localStorage 或第二主题库。
4. 用户身份、角色、群聊、世界书、连接、格式、扩展、请求检查、缓存和诊断入口不得因五入口导航而消失。
5. 删除的是静态方案中的“资源总览”页，不删除多媒体、世界书、扩展或任何资源功能。
6. 手机功能与字段保留；本轮明确不运行手机测试。真实宿主、真实模型与 Android 验收不得由合成回归替代。

## 差异口径

仅由预设修改造成的提示词文本、注入片段或纯提示词注入配置差异单独记录，不计为本次 UI 功能回退。字段可写性、表单接纳、持久化、归档、条件、媒体绑定、草稿保护与入口可用性仍全部属于不可回退范围。
