# 组装一个对象时，可以直接用什么

[手册首页](README.md) · [对象装配写法](object-models.md) · [对象与时点](tag-geometry.md) · [事实归属](contract.md)

写一个人，可以用下面十二个问题检查有没有漏掉重要依据。写一座水闸，可能只需要身份、通行能力、上下游水位、当前状态和检修进度。没有登记的部分可以整个省去。已经登记但缺少依据的值保持未知。

在世界书里用 `@model` 声明要看的部分，用 `@object` 绑定主体并生成受权限约束的宏。装配只取已有结果。想改变结果，要回到拥有这份事实的表、事件或规则。[母版](../masters/README.md)能查字段原意，下面分别列出程序已经能做的事和仍需要补充的依据。表中的人物用法可用来推演，十二项都不限定对象类型。

| 想知道什么 | 现有底座与已接入的用法 | 可以省去什么，哪些结论还缺依据 |
| --- | --- | --- |
| 01　它是什么，有什么 | [对象类型](../engine/object-types.mjs)允许同一实例兼有多种类型与能力。[定向取值](../engine/record-source.mjs)按表和记录找字段，已有实体入口 `T_SYS_ENTITIES`。 | 地点兼作场景可以共用一份档案。同名、同模板都不足以认定两个实例相同。 |
| 02　它有什么稳定特征 | [顶点与组合](../engine/tag-graph.mjs)能计算相向倾向、联动与派生。[时点轨迹](../engine/tag-motion.mjs)保留有记录的变化。人物和关系已有[原生投影](../engine/tag-system.mjs)。 | 同组对象可以共用顶点定义。只有起点和终点时，曾否折返仍未知。 |
| 03　它受什么驱动 | [场外推进](../engine/offstage-life.mjs)按 `T_SYS_OFFSTAGE_RULES` 推进已登记的对象量表，达阈值可生成待办。人物另有[心性槽](../engine/persona.mjs)。 | 水闸可只登记水压与开闸条件。同一需要沿用一个计量来源。跨来源去重、几个需要怎样竞争，仍要指定规则。 |
| 04　它怎样对待另一个对象 | `T_DYN_RELATIONS_PACTS` 记录有向关系，`T_DYN_RELATION_AXES` 记录态度。[世界时钟](../engine/world-timeline.mjs)调用 [advanceAttitudes](../engine/relation-attitudes.mjs) 推进启用的变化。 | 只取当前有关的方向。甲信任乙，不能给乙补上对甲的信任。 |
| 05　它有何能力，眼下能做什么 | [类型要求](../engine/object-types.mjs)可检查能力资格。[档案路由](../engine/dossier-routing.mjs)能取人物技能 `T_CHAR_SKILLS` 与持有物。[条件引擎](../engine/condition-engine.mjs)可检查前提。 | 已有能力可引用公共定义。能开锁、手边有工具、获准开这扇门各有依据。具体办法与代价由玩法登记。 |
| 06　它已经知道或相信什么 | [认知投影](../engine/character-knowledge.mjs)按主体区分 `T_DYN_COGNITION` 和 `T_STATIC_FACTS`。[材料读取](../engine/materials.mjs)按视角选取。 | 可以省去无关的记忆。某人相信门已锁，不足以写入门锁状态。其他对象若需保存信念，要明确知情主体和证据。 |
| 07　它眼下能接触到什么 | [场景路由](../engine/narrative-material.mjs)已有场景、在场者和通讯信息。[知识检索](../engine/knowledge-retrieval.mjs)可在授权后按线索与维度筛选。 | 同一现场只登记一次。到场、听得见、留意到、听懂了需要分别判断。注意倾向仍要给出筛选依据。 |
| 08　它怎样呈现，别人怎样看它 | [人物模板](../engine/narrative-templates.mjs)可取 `mask_presentation` 等字段。[同桌复验](../tests/character-knowledge-projection.test.js)验证两人能对同一行为保有不同理解。 | 一次动作不用按人数复制。自我评价、刻意呈现、旁人判断和对旁人想法的猜测，各自需要明确来源。 |
| 09　它如何取舍 | [已有档案字段](../engine/reading-profile.mjs)包括 `value_priorities`、`choice_cost` 等。[规则条件](../engine/record-triggers.mjs)可以检查已声明的限制。 | 只在有明确规则时计算硬限制。欲望很强不能推出愿意付出任何代价。原则冲突可留给创作。 |
| 10　它此刻处于什么状态 | [世界书状态](../engine/worldbook-state.mjs)支持登记迁移。[有效值](../engine/record-effective.mjs)可按条件叠加影响。已有 `T_DYN_ENTITY_STATE` 和 `T_DYN_CONDITIONS` 等记录。 | 临时影响可在读取时合成。今夜失眠引起的不耐烦不能自动写成永久成长。需要声明影响对象和生效时段。 |
| 11　什么会引起惯常反应 | [习惯表](../engine/form-semantics.mjs)有 `trigger_cues`、`repeated_evidence`、例外和有效性。[叙事路由](../engine/narrative-material.mjs)会选取 `T_CHAR_HABITS`。 | 已知反应可复用触发条件。一次重复不足以自动生成习惯。形成、强化、消退和连锁仍需证据规则。 |
| 12　它已决定什么，做到哪一步 | [场外事务](../engine/offstage-life.mjs)把候选写入 `T_DYN_TASKS` 和 `T_DYN_ACTIVITIES_LIFELINES`，可推进获准的日常。[个人日程](../engine/character-agenda.mjs)归集未结事项。 | 已有任务直接引用进度。想出发、订好票、已经到达各有不同记录。跨对象的配合、冲突和完成条件仍需登记。 |

## 哪些内容不能直接绑定普通宏

[普通读取](../engine/archive-reader.mjs)封闭了私人认知 `T_DYN_COGNITION`、秘密 `T_CHAR_SECRETS` 等表。[宏取值](../engine/record-source.mjs)另有限制，不能直接取 `T_DYN_EVENT_PARTICIPANTS`。部分场外量表和内部候选也由 [offstageMaterialFields](../engine/offstage-life.mjs) 隐去。需要角色所见时，沿用指定受众的材料投影。缺少合适的公开投影时，该项留空。换个宏名、复制到公开栏或换用作者视角都不能代替授权。

还要分清一张图和一次相遇。[宏调度](../engine/record-macros.mjs)核对同一张成长图的各项输入是否来自同一条记录。把甲的起点、乙的成长拼起来会失去依据。两人相遇时，分别保留两人的读数，再取共同面对的场景。下一步发生什么，留给已生效的世界规则和缇斯亚。
