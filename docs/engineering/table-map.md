# 工作区的表与依赖

2026-12-31 · [重构分支 b6acd428](https://github.com/Tisyaofgit/tisya-tavern/commit/b6acd428c3585c6d10e71d3e87067d344d96c274) · [复跑方法](https://github.com/Tisyaofgit/tisya-tavern/blob/b6acd428c3585c6d10e71d3e87067d344d96c274/tools/architecture/README.md) · [先看母版与实际差异](master-forms.md)

从母版选择业务后，用本页定位冷启动原表和维护入口。表间引用只描述数据可能从哪里取，不能据此自动安装其他包、扩展写入权限或把对象复制到另一份仓库。示例见[内置业务基础书](worldbook-foundations.md)。

## 读写路线

- **查询**　通过工作区按字段申请。原表按当前世界、分支、对象、行与栏位判断可见性。玩法书只在已激活范围内选列。
- **提交**　走总调度器和 Matrix 的同一笔事务。核对版本、权限和操作号。图鉴索引随原档增量提交。写入失败时一起回滚。
- **归属**　“现状、归档、随主表、提案”是回包的路由分类。程序、配置、登记和执行器另标。此列不授予主请求、模型或用户写入权。各表的实际开放程度由具体入口再筛选。
- **追踪**　用 `node tools/architecture/table-map.mjs --table T_DYN_TIMERS` 看每一条入向和出向引用及证据。清单合并关系声明、字段、子表、列表元素、手机候选、选择器与派生来源。普通代码中的动态读写仍要结合实际调用者复核。

例如，持有记录的主体可能存入列表，列表元素再指向实体。人物短期计划要经过实体读取场外事务。日程和线索可互相引用，任务也能指向前置任务。这些关系在数据中有效，装配顺序只看包清单。

## 固定业务表与支撑表

原目录 207 表、3065 栏。启动时补入 18 张表，并为 28 张原表补栏。最终共 225 表、3407 栏，按 26 个维护范围列出。47 张表由程序维护。当前 6 张表开放内置简表，共 42 栏。

每行的“指向”列按目标表去重。自己指向自己时写“自身”。“被引用”统计有多少张表指向本表，含自引用。公共坐标、动态目标与注册命名空间单列。栏数右侧的增量已包含在总数内。“档案根”表示对象可按原档身份归档，独立于简表是否启用。维护入口按业务域给出，实际提交仍要通过工作区的权限和事务校验。

### 偏好与演出（12）

按适用范围选取偏好，用户默认与当前故事分别核对。参见 `engine/preference-editor.mjs`、`engine/global-preferences.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 偏好主表 `T_PREF_SCOPES` | 41（+6） | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`M_POLICY_RULES` | 5 |
| 偏好作用域 `T_PREF_SCOPE_TARGETS` | 27 | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`M_WORLD_TIME`、`T_PREF_SCOPES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 1 |
| 偏好双尺 `T_PREF_CONTENT_SCALES` | 12 | 现状 | — | `T_PREF_SCOPES` | 0 |
| 角色演出滤镜 `T_PREF_CHAR_FILTER` | 15 | 现状 | — | `M_CONDITIONS`、`T_CHAR_DOSSIER` | 0 |
| 玩家控制授权 `T_PREF_CONTROL_TELEMETRY` | 21 | 现状 | — | `T_SYS_ENTITIES` | 1 |
| 双输入与重骰 `T_PREF_TURN_INPUTS` | 27 | 现状 | — | `M_LIST_VALUES`、`T_SYS_ENTITIES` | 0 |
| 选项频率遥测 `T_PREF_ACTION_TELEMETRY` | 8 | 现状 | — | `M_POLICY_RULES` | 0 |
| 偏好学习与贡献 `T_PREF_LEARNING_TASKS` | 20 | 现状 | — | `M_CONDITIONS`、`M_QUANTITIES`、`M_TYPED_VALUES`、`T_PREF_SCOPES`、`T_PREF_SCOPE_TARGETS` | 0 |
| 视角文风与输出配置 `T_PREF_OUTPUT_CONFIG` | 23 | 现状 | — | `M_ACCESS_RULES`、`M_EFFECTS`、`M_LIST_VALUES`、`M_POLICY_RULES`、`T_PREF_CONTROL_TELEMETRY`、`T_SYS_ENTITIES` | 1 |
| 偏好选择项 `T_PREF_SELECTION_OPTIONS` | 12（+4） | 现状 | — | `T_PREF_SCOPES` | 0 |
| 偏好作用域与学习 `X_PREFERENCE_POLICIES` | 15 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 扩展排版与来源偏好 `T_PREF_EXTENSION_PRESENTATION` | 21（+2） | 现状 | — | `T_PREF_OUTPUT_CONFIG`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 1 |

### 世界与规则（5）

历法定义与时钟所在位置分开。推进时间走时间线。参见 `engine/world-clock.mjs`、`engine/world-timeline.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 世界与历法身份 `T_STATIC_WORLDS` | 19（+4） | 现状 | — | `M_CALENDAR_RULES`、`T_SYS_SNAPSHOTS` | 84 |
| 历法周期与节庆 `T_STATIC_CALENDAR_CYCLES` | 12 | 现状 | — | `M_CALENDAR_RULES`、`M_EFFECTS`、`M_POLICY_RULES`、`M_UNITS` | 1 |
| 世界法则 `T_STATIC_WORLD_RULES` | 14 | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_LIST_VALUES`、`T_SYS_ENTITIES` | 3 |
| 常量分层速查 `T_STATIC_CONSTANTS` | 13 | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_UNITS`、`T_STATIC_WORLD_RULES` | 0 |
| 世界时钟与历法 `X_WORLD_CLOCKS` | 18 | 配置 | — | `T_STATIC_WORLDS` | 0 |

### 类型与物品（5）

模板与持有实例分开。配方、单位和鉴定后投影沿原关系解析。参见 `engine/world-framework.mjs`、`engine/object-archive.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 公共类型模板 `T_TYPE_ARCHETYPES` | 23（+1） | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_POLICY_RULES`、`M_QUANTITIES`、自身 | 7 |
| 类型属性与专项轴 `T_TYPE_ATTRIBUTES` | 13 | 现状 | — | `M_POLICY_RULES`、`M_TYPED_VALUES`、`M_UNITS`、`T_TYPE_ARCHETYPES` | 1 |
| 类型技能与产出池 `T_TYPE_SHARED_POOLS` | 9 | 现状 | — | `M_CONDITIONS`、`M_UNITS`、`T_STATIC_ITEMS_SKILLS`、`T_TYPE_ARCHETYPES` | 1 |
| 物品技能配方 `T_STATIC_ITEMS_SKILLS` | 37 | 现状 · 档案根 | 物品技能外观（4） | `M_CONDITIONS`、`M_EFFECTS`、`M_LIST_VALUES`、`M_POLICY_RULES`、`M_QUANTITIES`、`M_UNITS`、自身、`T_SYS_ENTITIES`、`T_SYS_FORMULA_AND_SM` | 21 |
| 道具执行规则 `X_ITEM_SPECS` | 14（+3） | 现状 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 1 |

### 地点与交通（3）

地点、单向通行和行程分别归档。参见 `engine/world-atlas-data.mjs`、`engine/world-timeline.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 地点底档 `T_STATIC_PLACES` | 30 | 现状 · 档案根 | 地点速写（14） | `M_CONDITIONS`、`M_EFFECTS`、`M_LIST_VALUES`、`M_POLICY_RULES`、`M_QUANTITIES`、自身、`T_TYPE_SHARED_POOLS` | 19 |
| 空间连接与通行 `T_STATIC_PLACE_LINKS` | 15 | 现状 | — | `M_CONDITIONS`、`M_UNITS`、`T_STATIC_ITEMS_SKILLS`、`T_STATIC_PLACES`、自身 | 2 |
| 出行与交通 `X_JOURNEYS` | 10 | 现状 | — | `T_STATIC_PLACE_LINKS` | 0 |

### 组织与制度（4）

组织、成员任期和声望阶梯分开。参见 `engine/world-atlas-data.mjs`、`engine/object-archive.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 组织势力 `T_STATIC_ORGANIZATIONS` | 20 | 现状 · 档案根 | 组织概览（7） | `M_CONDITIONS`、`M_LIST_VALUES`、`T_STATIC_PLACES`、`T_SYS_ENTITIES` | 5 |
| 组织冲突与分部 `T_STATIC_ORG_RELATIONS` | 9 | 现状 | — | `M_CONDITIONS`、`T_STATIC_ORGANIZATIONS`、`T_STATIC_PLACES` | 0 |
| 声望阶梯待遇 `T_STATIC_REPUTATION_TIERS` | 11 | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`T_STATIC_ORGANIZATIONS` | 0 |
| 组织职位与任期 `X_MEMBERSHIPS` | 9 | 现状 | — | `T_STATIC_ORGANIZATIONS` | 0 |

### 生产与设施（7）

设施模板与升级明细分开，引用材料不转移材料所有权。参见 `engine/world-atlas-data.mjs`、`engine/object-archive.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 设施建筑模板 `T_STATIC_FACILITIES` | 14 | 现状 · 档案根 | 设施概览（7） | `M_EFFECTS`、`M_QUANTITIES` | 2 |
| 设施升级与材料 `T_STATIC_FACILITY_LEVELS` | 14 | 现状 | — | `M_CONDITIONS`、`M_UNITS`、`T_STATIC_FACILITIES`、自身、`T_STATIC_FACILITY_MATERIALS`、`T_STATIC_ITEMS_SKILLS`、`T_SYS_FORMULA_AND_SM` | 2 |
| 配方输入与产物 `T_STATIC_RECIPE_COMPONENTS` | 9 | 现状 | — | `M_CONDITIONS`、`M_UNITS`、`T_STATIC_ITEMS_SKILLS` | 0 |
| 设施建造材料明细 `T_STATIC_FACILITY_MATERIALS` | 8 | 现状 | — | `M_UNITS`、`T_STATIC_FACILITY_LEVELS`、`T_STATIC_ITEMS_SKILLS`、`T_SYS_FORMULA_AND_SM` | 1 |
| 设施升级执行 `X_FACILITY_UPGRADES` | 7 | 现状 | — | — | 0 |
| 通用流程项目 `X_PROCESSES` | 10 | 现状 | — | `T_SYS_ENTITIES` | 1 |
| 流程阶段迁移 `X_PROCESS_EDGES` | 9 | 配置 | — | `X_PROCESSES` | 0 |

### 人物原点（1）

人物原档是名称和外观的来源，实体与图鉴按原引用投影。参见 `engine/object-archive.mjs`、`engine/character-identity.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 人物原点档案 `T_CHAR_DOSSIER` | 110（+4） | 现状 · 档案根 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`M_QUANTITIES`、`M_WORLD_TIME`、`T_CHAR_ANCHORS`、自身、`T_DYN_ACTIVITIES_LIFELINES`、`T_STATIC_ORGANIZATIONS`、`T_STATIC_PLACES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`T_SYS_TIME_ANCHORS`、`T_TYPE_ARCHETYPES` | 12 |

### 人物细节（10）

习惯、成长和心性按人物关联，秘密另受主体知情约束。参见 `engine/form-semantics.mjs`、`engine/character-knowledge.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 人物类型组合 `T_CHAR_TYPE_BINDINGS` | 8 | 现状 | — | `M_CONDITIONS`、`T_CHAR_DOSSIER`、`T_TYPE_ARCHETYPES` | 0 |
| 身体印记与形态 `T_CHAR_MARKS_FORMS` | 12 | 现状 | — | `M_QUANTITIES`、`T_CHAR_DOSSIER`、`T_DYN_EVENTS` | 0 |
| 人物本领掌握 `T_CHAR_SKILLS` | 11 | 现状 | — | `M_QUANTITIES`、`M_WORLD_TIME`、`T_CHAR_DOSSIER`、`T_DYN_EVENTS`、`T_STATIC_ITEMS_SKILLS` | 0 |
| 人物秘密金库 `T_CHAR_SECRETS` | 13 | 归档 | — | `M_ACCESS_RULES`、`M_CONDITIONS`、`M_LIST_VALUES`、`T_CHAR_DOSSIER` | 1 |
| 人物记忆锚点 `T_CHAR_ANCHORS` | 28 | 归档 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`T_CHAR_DOSSIER`、`T_DYN_EVENTS`、`T_SYS_ENTITIES` | 1 |
| 人物关系底稿 `T_CHAR_RELATION_ORIGINS` | 17 | 归档 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`T_SYS_ENTITIES` | 0 |
| 人物成长印记 `T_CHAR_GROWTH` | 14 | 现状 | — | `M_TIME_RANGES`、`M_WORLD_TIME`、`T_CHAR_DOSSIER`、`T_DYN_EVENTS` | 1 |
| 个体节律与专项 `T_CHAR_PHYSIOLOGY` | 18（+2） | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_QUANTITIES`、`T_CHAR_DOSSIER`、`T_STATIC_ITEMS_SKILLS`、`T_TYPE_ARCHETYPES` | 0 |
| 人物习惯 `T_CHAR_HABITS` | 24 新表 | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`T_CHAR_DOSSIER`、`T_DYN_EVENTS`、`T_SYS_ENTITIES` | 0 |
| 人物心性与属性量值 `T_CHAR_MEASURES` | 12 新表 | 现状 | — | `M_WORLD_TIME`、`T_CHAR_DOSSIER`、`T_DYN_EVENTS`、`T_TYPE_ATTRIBUTES` | 0 |

### 创世与跨世界（3）

基点与本世界映射分开，写卡台定稿后按选定档案提交。参见 `engine/genesis-forms.mjs`、`engine/worldline-matrix.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 跨世界基点 `T_CORE_ADAPTATION` | 26 | 现状 | — | `M_LIST_VALUES`、`M_TIME_RANGES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`T_SYS_SNAPSHOTS` | 2 |
| 基点世界适配 `T_CORE_WORLD_MAPPINGS` | 31 | 现状 | — | `M_EFFECTS`、`M_WORLD_TIME`、`T_CHAR_GROWTH`、`T_CORE_ADAPTATION`、`T_DYN_COGNITION`、`T_STATIC_PLACES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`T_SYS_TIME_ANCHORS` | 0 |
| 创世命题工作台 `T_SYS_GENESIS_WORKBENCH` | 37 | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`M_POLICY_RULES`、`T_SYS_ENTITIES` | 2 |

### 场景与环境（5）

当前场景、在场对象与环境读数分开，周期推进另记执行位置。参见 `engine/narrative-material.mjs`、`engine/world-timeline.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 当前场景与时钟 `T_DYN_SCENE_SPACE` | 24 | 现状 | — | `M_POLICY_RULES`、`M_QUANTITIES`、`M_WORLD_TIME`、`T_STATIC_CALENDAR_CYCLES`、`T_STATIC_PLACES`、`T_SYS_SETTLEMENTS`、`T_SYS_TIME_ANCHORS` | 2 |
| 在场站位与视听 `T_DYN_SCENE_PARTICIPANTS` | 15 | 现状 | — | `M_QUANTITIES`、`T_DYN_ENTITY_STATE`、`T_DYN_EVENTS`、`T_DYN_SCENE_SPACE`、`T_SYS_ENTITIES` | 0 |
| 环境与资源池 `T_DYN_GLOBAL_GAUGES` | 12 | 现状 | 环境读数（6） | `M_EFFECTS`、`M_UNITS`、`T_DYN_EVENTS`、`T_SYS_ENTITIES` | 0 |
| 对象运行网格 `X_OBJECT_RUNTIME` | 9 | 现状 | — | — | 0 |
| 环境资源周期 `X_RESOURCE_CYCLES` | 10 | 现状 | — | `T_STATIC_PLACES` | 0 |

### 运行与归档（13）

实体映射、任务回执、快照和归档由各自的事务处理。参见 `engine/host.mjs`、`engine/runtime.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 远程通讯可达性 `T_DYN_COMMUNICATIONS` | 10 | 现状 | — | `M_CONDITIONS`、`M_QUANTITIES`、`M_WORLD_TIME`、`T_SYS_ENTITIES` | 0 |
| 分支快照与归档 `T_SYS_SNAPSHOTS` | 23 | 程序 | — | `M_LIST_VALUES`、`T_SYS_GENESIS_WORKBENCH`、自身、`T_SYS_TIME_ANCHORS` | 5 |
| 对象与实例注册 `T_SYS_ENTITIES` | 26 | 现状 | — | `M_CONDITIONS`、`M_FIELD_REFERENCES`、`M_LIST_VALUES`、`M_TIME_RANGES`、`M_UNITS`、`T_CHAR_DOSSIER`、`T_CORE_ADAPTATION`、`T_DYN_ENTITY_STATE`、`T_DYN_HOLDINGS_INVENTORY`、`T_STATIC_FACILITIES`、`T_STATIC_ITEMS_SKILLS`、`T_STATIC_ORGANIZATIONS`、`T_STATIC_PLACES`、`T_STATIC_WORLD_RULES`、自身、`T_TYPE_ARCHETYPES` | 121 |
| 单元格来源与锁定 `T_SYS_CELL_METADATA` | 16 | 程序 | — | — | 0 |
| 极简格任务与回执 `T_SYS_CELL_REQUESTS` | 32 | 程序 | — | `M_ACCESS_RULES`、`M_FIELD_REFERENCES`、`M_LIST_VALUES`、`M_POLICY_RULES`、`M_TYPED_VALUES` | 0 |
| 机械结算与幂等回执 `T_SYS_SETTLEMENTS` | 19 | 程序 | — | `T_DYN_TRANSFERS`、`T_SYS_FORMULA_AND_SM`、`T_SYS_SETTLEMENT_VALUES` | 3 |
| 来源接入与变化协调 `T_SYS_SOURCE_ROUTES` | 34 | 配置 | — | `M_ACCESS_RULES`、`M_CONDITIONS`、`M_FIELD_REFERENCES`、`M_POLICY_RULES`、`T_SYS_ENTITIES`、`T_SYS_SOURCE_FRAGMENTS` | 0 |
| 归档批次与恢复 `T_SYS_ARCHIVE_BATCHES` | 18 | 程序 | — | `M_LIST_VALUES`、`M_POLICY_RULES`、`T_DYN_EVENTS`、`T_SYS_SOURCE_FRAGMENTS` | 1 |
| 时间锚与阶段选择 `T_SYS_TIME_ANCHORS` | 20 | 现状 | — | `M_LIST_VALUES`、`M_WORLD_TIME`、`T_SYS_SNAPSHOTS`、自身 | 13 |
| 逐字段变更与事务锚 `T_SYS_CHANGE_LOG` | 20 | 程序 | — | `M_TYPED_VALUES`、`M_WORLD_TIME`、`T_DYN_EVENTS`、`T_DYN_SCENE_SPACE` | 1 |
| 活跃素材引用视图 `T_SYS_ACTIVE_MATERIAL_VIEW` | 10 | 程序 | — | `T_PREF_SCOPES` | 0 |
| 结算输入输出明细 `T_SYS_SETTLEMENT_VALUES` | 8 | 程序 | — | `M_FIELD_REFERENCES`、`M_TYPED_VALUES`、`T_SYS_SETTLEMENTS` | 1 |
| 对象级场外推进规则 `T_SYS_OFFSTAGE_RULES` | 25 新表 | 登记 | — | `T_SYS_ENTITIES` | 0 |

### 认知与情报（5）

事实、传闻、个人认知和可见线索分别投影。参见 `engine/character-knowledge.mjs`、`engine/record-source.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 世界态势与流言 `T_DYN_RUMORS` | 11 | 现状 | 流言简报（4） | `M_LIST_VALUES`、`M_WORLD_TIME`、`T_DYN_EVENTS` | 0 |
| 角色认知与误信 `T_DYN_COGNITION` | 26（+6） | 归档 | — | `M_ACCESS_RULES`、`M_CONDITIONS`、`M_WORLD_TIME`、`T_CHAR_SECRETS`、自身、`T_DYN_EVENTS`、`T_STATIC_FACTS`、`T_STATIC_ITEMS_SKILLS`、`T_SYS_ENTITIES` | 6 |
| 伏笔与线索 `T_DYN_CLUES` | 26（+1） | 归档 | — | `M_CONDITIONS`、`M_LIST_VALUES`、自身、`T_DYN_COGNITION`、`T_DYN_EVENTS`、`T_DYN_LIFELINE_NODES`、`T_DYN_TIMERS`、`T_STATIC_FACTS`、`T_SYS_ENTITIES`、`T_SYS_TIME_ANCHORS` | 2 |
| 客观事实与命题 `T_STATIC_FACTS` | 14 | 归档 | — | `M_CONDITIONS`、`M_WORLD_TIME`、自身、`T_STATIC_WORLD_RULES`、`T_SYS_ENTITIES` | 4 |
| 情报与传闻传播 `X_TRANSMISSIONS` | 11 | 现状 | — | `T_STATIC_FACTS` | 0 |

### 状态与成长（5）

数值、修正、效果定义和已执行状态分开。参见 `engine/record-effective.mjs`、`engine/effect-runtime.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 实时状态值 `T_DYN_ENTITY_STATE` | 9 | 现状 | — | `T_STATIC_PLACES`、`T_SYS_ENTITIES` | 2 |
| 伤病与持续状态 `T_DYN_CONDITIONS` | 17 | 现状 | — | `M_CONDITIONS`、`M_QUANTITIES`、`M_UNITS`、`M_WORLD_TIME`、`T_DYN_EVENTS`、`T_STATIC_ITEMS_SKILLS`、`T_SYS_ENTITIES` | 0 |
| 实体数值与资源轴 `T_DYN_ENTITY_GAUGES` | 18 | 现状 | — | `M_UNITS`、`M_WORLD_TIME`、`T_DYN_EVENTS`、`T_SYS_ENTITIES` | 0 |
| 持续效果定义 `X_EFFECT_TYPES` | 11 | 现状 | — | — | 1 |
| 效果实例 `X_EFFECT_INSTANCES` | 9 | 执行器 | — | `X_EFFECT_TYPES` | 0 |

### 持有与交易（5）

持有记录、变更历史和余额分开，手机按原绑定取余额。参见 `engine/phone-database.mjs`、`engine/actions.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 持有与分级背包 `T_DYN_HOLDINGS_INVENTORY` | 25 | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`M_UNITS`、`M_WORLD_TIME`、`T_DYN_TRANSFERS`、`T_STATIC_ITEMS_SKILLS`、`T_STATIC_PLACES`、`T_SYS_ENTITIES` | 2 |
| 资产流转历史 `T_DYN_TRANSFERS` | 19 | 现状 | — | `M_UNITS`、`M_WORLD_TIME`、`T_DYN_EVENTS`、`T_DYN_HOLDINGS_INVENTORY`、`T_STATIC_PLACES`、`T_SYS_ENTITIES` | 2 |
| 货币与冻结账目 `T_DYN_CURRENCY_BALANCES` | 11 | 现状 | — | `M_WORLD_TIME`、`T_DYN_PACTS`、`T_STATIC_ITEMS_SKILLS`、`T_SYS_ENTITIES` | 4 |
| 商户报价与库存 `X_SHOP_OFFERS` | 12（+3） | 现状 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_ITEM_SPECS` | 0 |
| 周期款项与债务 `X_FINANCIAL_TERMS` | 10 | 现状 | — | `X_ACTIONS` | 0 |

### 关系与约定（3）

保持主体与目标方向，量表和约定另行处理。参见 `engine/relation-attitudes.mjs`、`engine/world-timeline.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 有向关系与态度 `T_DYN_RELATIONS_PACTS` | 24 | 现状 | — | `M_CONDITIONS`、`M_LIST_VALUES`、`M_WORLD_TIME`、`T_DYN_EVENTS`、`T_DYN_TIMERS`、`T_SYS_ENTITIES` | 1 |
| 正负态度与专项关系 `T_DYN_RELATION_AXES` | 22（+10） | 现状 | — | `T_DYN_EVENTS`、`T_DYN_RELATIONS_PACTS` | 0 |
| 约定承诺与契约 `T_DYN_PACTS` | 16 | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_LIST_VALUES`、`M_WORLD_TIME`、`T_DYN_CURRENCY_BALANCES`、`T_DYN_EVENTS`、`T_SYS_ENTITIES` | 1 |

### 历史与记忆（5）

事件、参与者和因果链接分开，保留出处和证据。参见 `engine/archive.mjs`、`engine/reply-form-ownership.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 双层历史事件 `T_DYN_EVENTS` | 48（+3） | 归档 | — | `M_LIST_VALUES`、`M_TIME_RANGES`、`M_WORLD_TIME`、`T_DYN_EVENT_PARTICIPANTS`、`T_STATIC_PLACES`、`T_SYS_SOURCE_FRAGMENTS`、`T_SYS_TIME_ANCHORS` | 26 |
| 事件因果与变更引用 `T_DYN_EVENT_LINKS` | 9 | 归档 | — | `T_DYN_EVENTS` | 0 |
| 事件参与与理解 `T_DYN_EVENT_PARTICIPANTS` | 10 | 归档 | — | `M_WORLD_TIME`、`T_DYN_EVENTS`、`T_SYS_ENTITIES` | 1 |
| 原文快照与分片 `T_SYS_SOURCE_FRAGMENTS` | 15 | 程序 | — | `T_DYN_EVENTS`、`T_SYS_ENTITIES` | 3 |
| 阶段摘要 `T_DYN_STAGE_SUMMARIES` | 9 | 归档 | — | `M_LIST_VALUES`、`M_POLICY_RULES`、`T_SYS_TIME_ANCHORS` | 0 |

### 任务与调度（9）

先核任务接受证据、场外范围和实际时钟，保留执行回执。参见 `engine/reply-form-ownership.mjs`、`engine/offstage-life.mjs`、`engine/world-timeline.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 场外事务 `T_DYN_ACTIVITIES_LIFELINES` | 18 | 现状 | — | `M_WORLD_TIME`、`T_DYN_COGNITION`、`T_DYN_EVENTS`、`T_DYN_TASKS`、`T_STATIC_PLACES`、`T_SYS_ENTITIES` | 4 |
| 事务资源占用 `T_DYN_ACTIVITY_RESOURCES` | 8 | 现状 | — | `M_CONDITIONS`、`M_UNITS`、`T_DYN_ACTIVITIES_LIFELINES`、`T_SYS_ENTITIES` | 0 |
| 生命线与候选事件 `T_DYN_LIFELINE_NODES` | 38 | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_LIST_VALUES`、`M_WORLD_TIME`、`T_DYN_COGNITION`、`T_DYN_EVENTS`、`T_STATIC_PLACES`、`T_SYS_ENTITIES`、`T_SYS_SETTLEMENTS` | 2 |
| 任务与委托 `T_DYN_TASKS` | 23 | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_UNITS`、`M_WORLD_TIME`、`T_DYN_EVENTS`、自身、`T_SYS_ENTITIES` | 3 |
| 日程与倒计时 `T_DYN_TIMERS` | 31 | 现状 | — | `M_CONDITIONS`、`M_EFFECTS`、`M_POLICY_RULES`、`M_TIME_RANGES`、`M_UNITS`、`M_WORLD_TIME`、`T_DYN_ACTIVITIES_LIFELINES`、`T_DYN_CLUES`、`T_DYN_EVENTS`、`T_DYN_LIFELINE_NODES`、`T_DYN_TASKS`、自身、`T_SYS_CHANGE_LOG`、`T_SYS_ENTITIES`、`T_SYS_TIME_ANCHORS` | 3 |
| 运行任务连接与能力 `T_SYS_RUNTIME_TASKS` | 28 | 配置 | — | `M_ACCESS_RULES`、`M_CONDITIONS`、`M_LIST_VALUES`、`M_POLICY_RULES`、`M_QUANTITIES`、`M_UNITS` | 1 |
| 场外推进与主叙事交接 `T_SYS_OFFSTAGE_ADVANCES` | 18 | 现状 | — | `M_CONDITIONS`、`M_POLICY_RULES`、`M_WORLD_TIME`、`T_DYN_ACTIVITIES_LIFELINES`、`T_DYN_COGNITION`、`T_SYS_ENTITIES` | 0 |
| 任务结算规则 `X_QUEST_RULES` | 9 | 现状 | — | — | 0 |
| 周期与事件调度 `X_SCHEDULES` | 10 | 配置 | — | `X_ACTIONS` | 0 |

### 规则与执行（8）

参数、公式和迁移定义不直接成为执行结果。参见 `engine/parameter-registry.mjs`、`engine/runtime.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 字段与模块注册 `T_SYS_SCHEMA_REGISTRY` | 47 | 配置 | — | `M_ACCESS_RULES`、`M_CONDITIONS`、`M_LIST_VALUES`、`M_POLICY_RULES`、`M_UNITS`、`T_SYS_FORMULA_AND_SM` | 1 |
| 声明式公式规则 `T_SYS_FORMULA_AND_SM` | 11 | 配置 | — | `M_EXPRESSION_NODES`、`M_FIELD_REFERENCES` | 10 |
| 公式输入与参数 `T_SYS_FORMULA_PARAMETERS` | 10 | 配置 | — | `M_FIELD_REFERENCES`、`M_UNITS`、`T_SYS_FORMULA_AND_SM` | 0 |
| 状态机迁移边 `T_SYS_STATE_MACHINE_EDGES` | 13 | 配置 | — | `M_CONDITIONS`、`M_FIELD_REFERENCES`、`M_QUANTITIES`、`M_TYPED_VALUES` | 0 |
| 创作模块接口 `T_SYS_MODULE_INTERFACES` | 11 | 配置 | — | `M_LIST_VALUES`、`M_POLICY_RULES`、`T_SYS_GENESIS_WORKBENCH` | 0 |
| 对象属性绑定 `X_OBJECT_BINDINGS` | 8 | 配置 | — | — | 0 |
| 通用动作定义 `X_ACTIONS` | 15 | 配置 | — | — | 4 |
| 动作阶段与效果 `X_ACTION_STEPS` | 9 | 配置 | — | `X_ACTIONS` | 0 |

### 宿主与投影（9）

媒体和消息引用不复制素材，显示层与原生绑定分别处理。参见 `engine/media-form-contract.mjs`、`engine/materials.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 宿主接入与标记协议 `T_SYS_HOST_AND_MEDIA` | 13 | 配置 | — | `M_POLICY_RULES`、`T_SYS_ARCHIVE_BATCHES`、`T_SYS_SNAPSHOTS` | 0 |
| 媒体资产绑定 `T_SYS_MEDIA_ASSETS` | 48（+4） | 现状 | — | `M_CONDITIONS`、`M_POLICY_RULES`、`M_QUANTITIES`、`T_SYS_ENTITIES`、自身、`T_SYS_RUNTIME_TASKS` | 4 |
| 图鉴受众与注入路由 `T_SYS_PROJECTIONS` | 24 | 配置 | — | `M_CONDITIONS`、`M_POLICY_RULES`、`T_SYS_ENTITIES`、`T_SYS_TIME_ANCHORS` | 0 |
| 发行与回导映射 `T_SYS_DISTRIBUTION_MAPS` | 14 | 配置 | — | `M_LIST_VALUES`、`T_SYS_ENTITIES` | 0 |
| 原生变量实际绑定 `T_SYS_NATIVE_BINDINGS` | 9 | 配置 | — | `M_TYPED_VALUES`、`T_SYS_SCHEMA_REGISTRY` | 0 |
| 视图与动作入口 `X_UI_BINDINGS` | 9 | 配置 | — | `X_ACTIONS` | 0 |
| 消息内容与附件引用 `T_DYN_MESSAGE_CONTENT` | 15 | 现状 | — | `T_SYS_ENTITIES`、`T_SYS_MEDIA_ASSETS`、`X_FIN_TRANSACTIONS`、`X_NETWORK_ITEMS` | 0 |
| 扩展内容区块 `T_DYN_EXTENSION_BLOCKS` | 9 | 现状 | — | `T_PREF_EXTENSION_PRESENTATION`、`T_SYS_ENTITIES` | 1 |
| 扩展内容条目 `T_DYN_EXTENSION_ITEMS` | 12 | 现状 | — | `T_DYN_EXTENSION_BLOCKS`、`T_SYS_ENTITIES` | 0 |

### 附录_机械明细（19）

按原主表、原行与字段解释子项，单位、时间与条件共用。参见 `engine/mechanical_runtime.mjs`、`engine/world-clock.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 单位定义 `M_UNITS` | 9 | 现状 | — | `M_CALENDAR_RULES`、`T_STATIC_WORLDS` | 25 |
| 单位换算比率 `M_UNIT_RATIOS` | 13 | 现状 | — | `M_CALENDAR_RULES`、`M_UNITS`、`T_STATIC_WORLDS` | 0 |
| 历法进位参数 `M_CALENDAR_RULES` | 17 | 现状 | — | `T_STATIC_WORLDS` | 7 |
| 逐月长度 `M_CALENDAR_MONTHS` | 5 | 现状 | — | `M_CALENDAR_RULES` | 0 |
| 历法闰例外 `M_CALENDAR_EXCEPTIONS` | 9 | 现状 | — | `M_CALENDAR_RULES` | 0 |
| 世界时间分量 `M_WORLD_TIME` | 16 | 随主表 | — | `M_CALENDAR_RULES`、`T_SYS_TIME_ANCHORS` | 28 |
| 时间区间与轮次 `M_TIME_RANGES` | 13 | 随主表 | — | `M_UNITS`、`T_SYS_TIME_ANCHORS` | 5 |
| 数值与量纲 `M_QUANTITIES` | 12 | 随主表 | — | `M_UNITS`、`T_SYS_FORMULA_AND_SM` | 16 |
| 条件比较节点 `M_CONDITIONS` | 18 | 随主表 | — | `M_FIELD_REFERENCES` | 47 |
| 效果与数值变化 `M_EFFECTS` | 15 | 随主表 | — | `M_CONDITIONS`、`M_FIELD_REFERENCES`、`M_UNITS`、`T_SYS_FORMULA_AND_SM` | 15 |
| 格位引用 `M_FIELD_REFERENCES` | 13 | 随主表 | — | — | 12 |
| 列表原子与关联 `M_LIST_VALUES` | 14 | 随主表 | — | — | 35 |
| 有类型通用值 `M_TYPED_VALUES` | 14 | 随主表 | — | `M_FIELD_REFERENCES`、`M_LIST_VALUES`、自身 | 8 |
| 读取与披露规则 `M_ACCESS_RULES` | 12 | 随主表 | — | `M_CONDITIONS`、`T_SYS_ENTITIES` | 8 |
| 策略与参数绑定 `M_POLICY_RULES` | 15 | 随主表 | — | `M_CONDITIONS`、`T_SYS_FORMULA_AND_SM` | 22 |
| 公式与宏参数绑定 `M_FORMULA_BINDINGS` | 19 | 配置 | — | — | 0 |
| 表达式节点 `M_EXPRESSION_NODES` | 19 | 配置 | — | — | 1 |
| 宏步骤 `M_MACRO_STEPS` | 14 | 配置 | — | — | 0 |
| D100结果区间 `M_D100_INTERVALS` | 12 | 配置 | — | — | 0 |

### 附录_参数登记（7）

先注册再绑定参数，保留枚举和作用域。参见 `engine/parameter-registry.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 新参数注册表单 `register_parameter` | 18 | 登记 | — | `R_CONDITION_NODES`、`scoped_assignment` | 1 |
| 枚举集合注册表单 `register_enum_set` | 8 | 登记 | — | — | 0 |
| 枚举选项注册表单 `register_enum_option` | 12 | 登记 | — | — | 0 |
| 作用域赋值登记表单 `scoped_assignment` | 30 | 登记 | — | `M_FIELD_REFERENCES`、`R_TYPED_VALUES`、`T_STATIC_WORLDS`、`T_SYS_TIME_ANCHORS`、`register_parameter` | 1 |
| 键与wire兼容迁移表单 `key_migration` | 20 | 登记 | — | `T_SYS_FORMULA_AND_SM` | 0 |
| 注册结构化值 `R_TYPED_VALUES` | 12 | 登记 | — | `M_FIELD_REFERENCES`、自身 | 2 |
| 注册条件节点 `R_CONDITION_NODES` | 15 | 登记 | — | — | 1 |

### 冲突与检定（2）

检查检定规则和执行结果的归属。参见 `engine/actions.mjs`、`engine/record-triggers.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 冲突与竞赛 `X_CONFLICTS` | 9 | 现状 | — | — | 0 |
| 检定与结果阶梯 `X_CHECK_RULES` | 9 | 现状 | — | — | 0 |

### 附录_记录属性（1）

授权、世界与分支范围由原记录元数据决定。参见 `engine/prompt-boundary.mjs`、`engine/archive-reader.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 记录属性 `X_RECORD_META` | 18 | 程序 | — | `M_ACCESS_RULES`、`M_LIST_VALUES`、`M_WORLD_TIME`、`T_STATIC_WORLDS` | 0 |

### 手机（70）

手机应用经路径映射和表单引用回到工作区，派生视图不回写原件。参见 `engine/phone-database.mjs`、`engine/phone-form-contract.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 手机表单视图绑定 `X_PHONE_BINDINGS` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 世界手机设置 `X_PHONE_WORLD_CONFIG` | 35（+10） | 现状 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_ACCOUNTS`、`X_SOCIAL_ACCOUNTS` | 0 |
| 资金账户 `X_FIN_ACCOUNTS` | 11 | 现状 | — | `T_DYN_CURRENCY_BALANCES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 4 |
| 信用卡 `X_FIN_CREDIT_CARDS` | 17 | 现状 | — | `T_DYN_CURRENCY_BALANCES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 1 |
| 信用消费明细 `X_FIN_CREDIT_CHARGES` | 21（+1） | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_CREDIT_CARDS`、`X_SHOP_ORDERS` | 0 |
| 信用卡账单 `X_FIN_CREDIT_STATEMENTS` | 14 | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 贷款合同 `X_FIN_LOANS` | 24 | 执行器 | — | `T_DYN_CURRENCY_BALANCES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_ACCOUNTS` | 1 |
| 贷款分期 `X_FIN_LOAN_INSTALLMENTS` | 15（+1） | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_LOANS` | 0 |
| 理财持仓 `X_FIN_INVESTMENTS` | 16 | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_INVESTMENT_PRODUCTS` | 0 |
| 理财产品定义 `X_FIN_INVESTMENT_PRODUCTS` | 18（+4） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 1 |
| 资金流水 `X_FIN_TRANSACTIONS` | 16 | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_ACCOUNTS`、`X_SHOP_ORDERS` | 1 |
| 购物与外卖订单 `X_SHOP_ORDERS` | 21 | 执行器 | — | `T_STATIC_PLACES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_FIN_ACCOUNTS` | 2 |
| 订单商品明细 `X_SHOP_ORDER_ITEMS` | 13 | 执行器 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 购物车条目 `X_SHOP_CART_ITEMS` | 10 | 执行器 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 商城商品扩展 `X_SHOP_PRODUCT_DETAILS` | 20（+8） | 现状 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_PLACES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 持有物扩展 `X_HOLDING_DETAILS` | 8 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 网络账号 `X_SOCIAL_ACCOUNTS` | 19（+3） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、自身 | 11 |
| 微博帖子 `X_SOCIAL_POSTS` | 18 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_MEDIA_PHOTOS`、`X_MEDIA_SONGS`、`X_SOCIAL_ACCOUNTS`、自身 | 2 |
| 微博评论 `X_SOCIAL_COMMENTS` | 13 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_SOCIAL_ACCOUNTS`、`X_SOCIAL_POSTS` | 0 |
| 社交通知 `X_SOCIAL_NOTIFICATIONS` | 8 | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 待发社交操作 `X_SOCIAL_OUTBOX` | 8 | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 相片与可见范围 `X_MEDIA_PHOTOS` | 18（+2） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`T_SYS_MEDIA_ASSETS`、`X_MEDIA_ALBUMS`、`X_SOCIAL_ACCOUNTS` | 2 |
| 歌曲资料 `X_MEDIA_SONGS` | 22（+7） | 现状 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`T_SYS_MEDIA_ASSETS`、`X_SOCIAL_ACCOUNTS` | 4 |
| 歌单 `X_MEDIA_PLAYLISTS` | 11 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_MEDIA_SONGS` | 0 |
| 日程与邀请 `X_CALENDAR_EVENTS` | 22（+5） | 现状 | — | `T_STATIC_PLACES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_SOCIAL_CONTACTS` | 0 |
| 地图已知地点 `X_PLACE_MAP_POINTS` | 15（+1） | 现状 | — | `T_STATIC_PLACES`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 出行进度 `X_JOURNEY_DETAILS` | 8 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 手机联系人 `X_SOCIAL_CONTACTS` | 16（+8） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_NETWORK_DOCUMENTS`、`X_SOCIAL_ACCOUNTS` | 1 |
| 网络页面 `X_NETWORK_DOCUMENTS` | 18（+1） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_SOCIAL_ACCOUNTS` | 2 |
| 网络消息与条目 `X_NETWORK_ITEMS` | 16（+1） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_NETWORK_DOCUMENTS`、`X_SOCIAL_ACCOUNTS` | 1 |
| 网络页面账号 `X_NETWORK_ACCOUNTS` | 13（+1） | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_SOCIAL_ACCOUNTS` | 0 |
| `X_PHONE_ACTIONS` | 14 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_REQUESTS` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_FRAMES` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_EVENTS` | 9 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_SESSION` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_SUITE` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_NETWORK_SEEDS` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_SUITE_BRANCHES` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_NETWORK_ENVELOPES` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_SUITE_RECEIPTS` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_INITIAL_SNAPSHOTS` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE` | 6 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_BINDING_WORLD` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_BINDING_CHARACTER` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_WORLD_ECONOMY` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_INITIALIZATION` | 9 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_CONFIG` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_CLOCK` | 8 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_WALLET` | 7 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_MAP` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_SOCIAL` | 7 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_SOCIAL_DRAFTS` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_SOCIAL_FOLLOWS` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_SOCIAL_LIKES` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_SOCIAL_BOOKMARKS` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_SOCIAL_ACCEPTEDLIKES` | 4 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_MEDIA` | 6 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_ACTIONS_LIFEACTION` | 9 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_AUDIT` | 7 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_RECEIPTS` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_RECEIPTS_RESULT` | 5 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| `X_PHONE_LIFE_STATE_RECEIPTS_RESULT_NAVIGATE` | 6 | 程序 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 手机贷款规则 `X_PHONE_LOAN_RULES` | 9 新表 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 商品规格与附加价 `X_SHOP_PRODUCT_OPTIONS` | 6 新表 | 现状 | — | `T_STATIC_ITEMS_SKILLS`、`T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 已有优惠券 `X_SHOP_COUPONS` | 8 新表 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES` | 0 |
| 相簿 `X_MEDIA_ALBUMS` | 6 新表 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_SOCIAL_ACCOUNTS` | 1 |
| 手机主题 `X_MEDIA_THEME` | 8 新表 | 现状 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_MEDIA_PHOTOS`、`X_MEDIA_SONGS` | 0 |
| 实际播放状态 `X_MEDIA_PLAYBACK` | 9 新表 | 执行器 | — | `T_STATIC_WORLDS`、`T_SYS_ENTITIES`、`X_MEDIA_SONGS` | 0 |

### 图鉴索引（3）

仅由原档事务增量维护。参见 `tables/matrix-atlas-index.mjs`、`tables/atlas-index-catalog.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| `X_ATLAS_INDEX` | 9 新表 | 程序 | — | — | 0 |
| `X_ATLAS_WRITE_QUEUE` | 9 新表 | 程序 | — | — | 0 |
| `X_ATLAS_META` | 9 新表 | 程序 | — | — | 0 |

### 待审提案（6）

提案先待审，批准后由相应模块应用。参见 `engine/main-proposals.mjs`、`engine/reply-form-ownership.mjs`。

| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |
| --- | ---: | --- | --- | --- | ---: |
| 偏好提案 `T_PROP_PREFERENCES` | 20 新表 | 提案 | — | — | 0 |
| 标签提案 `T_PROP_TAGS` | 25 新表 | 提案 | — | — | 0 |
| 坐标组提案 `T_PROP_COORDINATES` | 16 新表 | 提案 | — | — | 0 |
| 语料提案 `T_PROP_CORPORA` | 14 新表 | 提案 | — | — | 0 |
| 技法提案 `T_PROP_TECHNIQUES` | 15 新表 | 提案 | — | — | 0 |
| 执行链提案 `T_PROP_CHAINS` | 12 新表 | 提案 | — | — | 0 |

## 按需出现的表

以下 20 个固定标识来自按需使用的模块。建立时机由功能和数据决定。这里的数量不能与启动表相加当成某一份存档的实际表数。

| 功能 | 标识 | 维护入口 |
| --- | --- | --- |
| 档案简表模板 | `X_RECORD_FORMATS` | `engine/record-formats.mjs` |
| 故事宏与叙事模板 | `X_RECORD_ROUTES` | `engine/record-macros.mjs` |
| 对象类型与能力 | `X_OBJECT_ROLES` | `engine/object-registry.mjs` |
| 动作判定与清单池 | `X_EVENT_POOL_LIBRARIES`、`X_EVENT_POOL_PENDING`、`X_EVENT_POOL_USAGE` | `engine/event-pools.mjs` |
| 世界线与角色配置 | `T_PREF_WORLDLINE` | `engine/worldline-config.mjs` |
| 世界工坊 | `T_PREF_WORLD_WORKSHOP` | `engine/workshop-store.mjs` |
| 资源库声画绑定 | `T_PREF_MEDIA_SYNTHESIS` | `engine/synthesis-profiles.mjs` |
| 状态栏通用与本世界方案 | `X_JOURNEY_HEART_DEFAULTS`、`X_JOURNEY_HEART_SHEETS` | `engine/heart-store.mjs` |
| 旅途信箱设置、信件回执与已寄书信 | `X_JOURNEY_MAIL_PREFERENCES`、`X_JOURNEY_MAIL_RECEIPTS`、`X_JOURNEY_MAIL_SENT` | `engine/journey-mail-store.mjs` |
| 审核后的投递回执 | `X_JOURNEY_MAIL_DELIVERIES` | `engine/journey-mail-reviewed.mjs` |
| 论坛互动 | `X_FORUM_INTERACTIONS` | `engine/forum-interactions.mjs` |
| 手机本地内容 | `X_PHONE_DESK` | `engine/phone-workspace.mjs` |
| 手机人物联络档案 | `X_PHONE_DIRECTORY` | `engine/phone-directory.mjs` |
| 手机失败来源与草稿 | `X_PHONE_REJECTEDSOURCES`、`X_PHONE_DRAFTS` | `engine/phone-database.mjs` |

## 独立模块的声明

另有 37 个表标识对应的注册模块在七组入口的静态导入图中尚不可达。即使别处出现同名读保护，也不能据此认定已经接通建表。

| 功能 | 标识 | 维护入口 |
| --- | --- | --- |
| 场外清单 | `X_ACTIVITY_POOL_RULES` | `engine/activity-pools.mjs` |
| 生产批次 | `X_PRODUCTION_LAB`、`X_PRODUCTION_LOTS`、`X_PRODUCTION_RULES` | `engine/production.mjs` |
| 物品所在 | `X_OBJECT_LOCATIONS` | `engine/inventory.mjs` |
| 世界操作 | `X_WORLD_OPERATIONS` | `engine/world-operations.mjs` |
| 事件记忆 | `X_MEMORY_JOURNAL`、`X_MEMORY_CHOICES`、`X_MEMORY_DUTIES`、`X_MEMORY_PROOFS`、`X_MEMORY_BOOKS` | `engine/event-memory.mjs` |
| 知识证据 | `X_KNOWLEDGE_ENTRIES`、`X_KNOWLEDGE_CHANGES`、`X_KNOWLEDGE_SOURCES` | `engine/knowledge-evidence.mjs` |
| 知情传播 | `X_DISCLOSURE_ROUTES`、`X_DISCLOSURE_BELIEFS`、`X_DISCLOSURE_BOOKS` | `engine/knowledge-disclosure.mjs` |
| 自定义类型 | `X_TYPE_HEADS`、`X_TYPE_VERSIONS`、`X_TYPE_INSTANCES`、`X_TYPE_EDITIONS`、`X_TYPE_NAMES`、`X_TYPE_HISTORY`、`X_TYPE_USES` | `engine/custom-types.mjs` |
| 任务尝试 | `X_EVENT_QUESTS`、`X_EVENT_ATTEMPTS` | `engine/quest-events.mjs` |
| 组织授权 | `X_MANDATE_BOOKS`、`X_MANDATE_UNITS`、`X_MANDATE_MEMBERS`、`X_MANDATE_NAMES`、`X_MANDATE_CASES`、`X_MANDATE_VIEWS`、`X_MANDATE_EVENTS` | `engine/organization-mandates.mjs` |
| 组合对象 | `X_OBJECT_BOOKS`、`X_OBJECT_INSTANCES`、`X_OBJECT_NAMES`、`X_OBJECT_EVIDENCE` | `engine/object-assemblies.mjs` |

## 引用复核

检查 600 条原始关系、60 个派生声明与 262 个参数绑定。按“源表、栏位、目标表”合并后得到 965 条可定位的表间或表内关联，按表对合并为 682 对，其中 19 对指向自身。另有 5 条公共坐标关联、28 条动态目标和 53 条注册命名空间关联。参数绑定和派生声明的数量不与关联数相加。

下列 58 个引用栏在已核对的声明里没有固定目标或选择器。部分随主表或运行时对象确定，部分需要继续核对调用代码。遇到这些栏位时，保持原业务入口。

| 表 | 待核字段 |
| --- | --- |
| `M_FORMULA_BINDINGS` | `owner_row_uuid`、`source_row_uuid` |
| `M_EXPRESSION_NODES` | `owner_row_uuid`、`source_row_uuid` |
| `M_MACRO_STEPS` | `owner_row_uuid`、`output_row_uuid` |
| `M_D100_INTERVALS` | `owner_row_uuid` |
| `X_OBJECT_RUNTIME` | `subject_ref`、`location` |
| `X_EFFECT_INSTANCES` | `subject` |
| `X_ITEM_SPECS` | `facility_ref` |
| `X_QUEST_RULES` | `actor_ref` |
| `X_FACILITY_UPGRADES` | `facility_ref` |
| `X_SHOP_OFFERS` | `merchant_ref` |
| `X_FINANCIAL_TERMS` | `debtor_ref`、`creditor_ref` |
| `X_JOURNEYS` | `actor_ref` |
| `X_MEMBERSHIPS` | `subject_ref` |
| `X_TRANSMISSIONS` | `sender_ref`、`recipient_ref` |
| `X_CONFLICTS` | `active_subject` |
| `T_DYN_MESSAGE_CONTENT` | `audience_refs` |
| `T_DYN_EXTENSION_BLOCKS` | `audience_refs` |
| `T_DYN_EXTENSION_ITEMS` | `audience_refs` |
| `X_PHONE_WORLD_CONFIG` | `parent_ref` |
| `X_FIN_ACCOUNTS` | `parent_ref` |
| `X_FIN_CREDIT_CARDS` | `parent_ref` |
| `X_FIN_CREDIT_CHARGES` | `parent_ref` |
| `X_FIN_CREDIT_STATEMENTS` | `parent_ref` |
| `X_FIN_LOANS` | `parent_ref` |
| `X_FIN_LOAN_INSTALLMENTS` | `parent_ref` |
| `X_FIN_INVESTMENTS` | `parent_ref` |
| `X_FIN_INVESTMENT_PRODUCTS` | `parent_ref` |
| `X_FIN_TRANSACTIONS` | `parent_ref` |
| `X_SHOP_ORDERS` | `parent_ref` |
| `X_SHOP_ORDER_ITEMS` | `parent_ref` |
| `X_SHOP_CART_ITEMS` | `parent_ref` |
| `X_SHOP_PRODUCT_DETAILS` | `parent_ref` |
| `X_HOLDING_DETAILS` | `parent_ref` |
| `X_SOCIAL_ACCOUNTS` | `parent_ref` |
| `X_SOCIAL_POSTS` | `parent_ref` |
| `X_SOCIAL_COMMENTS` | `parent_ref` |
| `X_SOCIAL_NOTIFICATIONS` | `parent_ref` |
| `X_SOCIAL_OUTBOX` | `parent_ref` |
| `X_MEDIA_PHOTOS` | `parent_ref` |
| `X_MEDIA_SONGS` | `parent_ref` |
| `X_MEDIA_PLAYLISTS` | `parent_ref` |
| `X_CALENDAR_EVENTS` | `parent_ref` |
| `X_PLACE_MAP_POINTS` | `parent_ref` |
| `X_JOURNEY_DETAILS` | `parent_ref` |
| `X_SOCIAL_CONTACTS` | `parent_ref` |
| `X_NETWORK_DOCUMENTS` | `parent_ref` |
| `X_NETWORK_ITEMS` | `parent_ref` |
| `X_NETWORK_ACCOUNTS` | `parent_ref` |
| `X_PHONE_ACTIONS` | `parent_ref` |
| `X_PHONE_REQUESTS` | `parent_ref` |
| `X_PHONE_FRAMES` | `parent_ref` |
| `X_PHONE_LIFE_EVENTS` | `parent_ref` |
