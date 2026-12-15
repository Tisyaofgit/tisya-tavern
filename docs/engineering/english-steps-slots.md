# 预设与出站消息 · 69 个启用位置

[回到全区块目录](english-steps.md) · [基线 02699e6](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/history-layers.mjs) · 仅审阅

预设顺序以基线 Matrix 的固定宿主样本为准。消息序号对应[逐条全文](english-steps.md)。槽位可能在运行时合并、为空或由宿主提供，序号只供阅读。

| 顺序 | 原标识符 | 拟用标记 | 最终位置或出现条件 |
| --- | --- | --- | --- |
| 1 | `tisya_new_chat` | `[Initialize request]` | 01，按该条完整对照 |
| 2 | `tisya_layer_authority` | `[Resolve instruction priority]` | 02，按该条完整对照 |
| 3 | `main` | `[Bind identities]` | 03，按该条完整对照 |
| 4 | `nsfw` | `[Apply witness rules]` | 04，按该条完整对照 |
| 5 | `tisya_identity_attestation` | `[Verify speaker identity]` | 05，按该条完整对照 |
| 6 | `tisya_user_relation` | `[Bind user role]` | 06，按该条完整对照 |
| 7 | `tisya_contractor_wish` | `[Resolve active wishes]` | 07，按该条完整对照 |
| 8 | `tisya_scene_anchor` | `[Initialize scene]` | 08，按该条完整对照 |
| 9 | `tisya_task_start` | `[Parse input]` | 09，按该条完整对照 |
| 10 | `tisya_pref_narrative` | `[Configure narration]` | 合并至 21 的当前配置，原槽不重复发送 |
| 11 | `tisya_pref_style` | `[Configure style]` | 合并至 21 的当前配置，原槽不重复发送 |
| 12 | `tisya_material_style_card` | `[Load style resources]` | 10，原文风卡 |
| 13 | `tisya_pref_lexical_ban` | `[Apply lexical constraints]` | 合并至 21 的当前配置，原槽不重复发送 |
| 14 | `tisya_pref_plot` | `[Configure plot]` | 合并至 21 的当前配置，原槽不重复发送 |
| 15 | `tisya_pref_portrayal` | `[Configure characterization]` | 合并至 21 的当前配置，原槽不重复发送 |
| 16 | `tisya_kb_techniques` | `[Load writing examples]` | 11，下分三类语料 |
| 17 | `tisya_material_boundary_open` | `[Load world data]` | 12，按该条完整对照 |
| 18 | `tisya_material_rule_material` | `[Read world rules]` | 保留原 XML，缺值不生成标题 |
| 19 | `worldInfoBefore` | `[Read global lore]` | 由宿主按来源注入，保留角色与来源属性 |
| 20 | `tisya_material_world_context` | `[Load world context]` | 保留原 XML，缺值不生成标题 |
| 21 | `tisya_material_faction_context` | `[Load factions]` | 保留原 XML，缺值不生成标题 |
| 22 | `tisya_material_asset_context` | `[Load assets]` | 保留原 XML，缺值不生成标题 |
| 23 | `tisya_material_location_context` | `[Load scene and location]` | 保留原 XML，缺值不生成标题 |
| 24 | `tisya_material_current_state` | `[Read current state]` | 保留原 XML，缺值不生成标题 |
| 25 | `tisya_material_offstage_state` | `[Read offstage state]` | 保留原 XML，缺值不生成标题 |
| 26 | `tisya_material_pending_tasks` | `[Read pending tasks]` | 保留原 XML，缺值不生成标题 |
| 27 | `tisya_user_identity` | `[Load player identity]` | 绑定主角时注入 |
| 28 | `tisya_material_player_archive` | `[Load player record]` | 保留原 XML，缺值不生成标题 |
| 29 | `tisya_material_persona_extensions` | `[Load inventory]` | 保留原 XML，缺值不生成标题 |
| 30 | `charDescription` | `[Read character description]` | 由宿主按来源注入，保留角色与来源属性 |
| 31 | `charPersonality` | `[Read character traits]` | 由宿主按来源注入，保留角色与来源属性 |
| 32 | `scenario` | `[Read scenario]` | 由宿主按来源注入，保留角色与来源属性 |
| 33 | `worldInfoAfter` | `[Read character lore]` | 由宿主按来源注入，保留角色与来源属性 |
| 34 | `dialogueExamples` | `[Read dialogue examples]` | 由宿主按来源注入，保留角色与来源属性 |
| 35 | `tisya_material_card_extensions` | `[Load card extensions]` | 保留原 XML，缺值不生成标题 |
| 36 | `tisya_material_cardflow` | `[Read card state]` | 保留原 XML，缺值不生成标题 |
| 37 | `tisya_material_display_material` | `[Read display protocol]` | 保留原 XML，缺值不生成标题 |
| 38 | `tisya_material_cast_registry` | `[Load cast registry]` | 保留原 XML，缺值不生成标题 |
| 39 | `tisya_material_focus_entities` | `[Select focus characters]` | 保留原 XML，缺值不生成标题 |
| 40 | `tisya_material_present_entities` | `[Load present characters]` | 保留原 XML，缺值不生成标题 |
| 41 | `tisya_material_character_archives` | `[Load character records]` | 保留原 XML，缺值不生成标题 |
| 42 | `tisya_material_habit_anchors` | `[Read behavior cues]` | 保留原 XML，缺值不生成标题 |
| 43 | `tisya_material_knowledge_material` | `[Read character knowledge]` | 保留原 XML，缺值不生成标题 |
| 44 | `tisya_material_secret_material` | `[Read disclosed facts]` | 保留原 XML，缺值不生成标题 |
| 45 | `tisya_material_memory_archive` | `[Read archived timeline]` | 保留原 XML，缺值不生成标题 |
| 46 | `tisya_material_memory_summary` | `[Read stage summary]` | 保留原 XML，缺值不生成标题 |
| 47 | `tisya_material_memory_excerpt` | `[Read recalled passages]` | 保留原 XML，缺值不生成标题 |
| 48 | `tisya_material_event_context` | `[Load event context]` | 保留原 XML，缺值不生成标题 |
| 49 | `tisya_material_cell_prompts` | `[Load form schema]` | 13，按该条完整对照 |
| 50 | `tisya_material_calculation_result` | `[Read calculation results]` | 保留原 XML，缺值不生成标题 |
| 51 | `tisya_material_task_analysis` | `[Read task analysis]` | 仅有非空文本才标记。工具调用结构保持原样 |
| 52 | `tisya_material_external_evidence` | `[Read external evidence]` | 仅有非空文本才标记。工具调用结构保持原样 |
| 53 | `tisya_material_task_material` | `[Read task data]` | 保留原 XML，缺值不生成标题 |
| 54 | `tisya_material_tool_prompt` | `[Read tool instructions]` | 仅有非空文本才标记。工具调用结构保持原样 |
| 55 | `tisya_material_tool_calls` | `[Read tool calls]` | 仅有非空文本才标记。工具调用结构保持原样 |
| 56 | `tisya_material_tool_result` | `[Read tool results]` | 仅有非空文本才标记。工具调用结构保持原样 |
| 57 | `tisya_selected_resources` | `[Resolve media resources]` | 14，按该条完整对照 |
| 58 | `tisya_material_boundary_close` | `[/Load world data]` | 16，按该条完整对照 |
| 59 | `tisya_history_open` | `[Load history]` | 17，按该条完整对照 |
| 60 | `chatHistory` | `[Previous round of input] 等` | 按现有顺序放入 23，历史召回独立判断 |
| 61 | `tisya_history_close` | `[/Load history]` | 18，按该条完整对照 |
| 62 | `tisya_calibrate` | `[Validate world state]` | 19，按该条完整对照 |
| 63 | `tisya_session_reset` | `[Route generation]` | 20，按该条完整对照 |
| 64 | `tisya_creative_guide` | `[Apply writing rules]` | 21，按该条完整对照 |
| 65 | `tisya_registry` | `[Define response schema]` | 22，按该条完整对照 |
| 66 | `tisya_flow_gate` | `[Validate response]` | 25，按该条完整对照 |
| 67 | `tisya_think_commit` | `[Commit draft]` | 26，按该条完整对照 |
| 68 | `tisya_prepare_trigger` | `[Prepare delivery]` | 27，按该条完整对照 |
| 69 | `tisya_delivery_warning` | `[Deliver response]` | 28，按该条完整对照 |

原来停用的 personaDescription 和 jailbreak 继续停用。表单归属检查由程序另插，见消息 24，所以没有新增预设槽。

## 标题与引用的同名对照

下表覆盖原有英文缩写、起止标签和程序在句中对这些区块的引用。已有成对标记改名时，结束行同名并保留斜杠。单行标题继续单行，不增加结束标签。

| 当前标记 | 拟改标记 |
| --- | --- |
| `[RULE.STARTS]` | `[Initialize request]` |
| `[RULE.AUTHORITY]` | `[Resolve instruction priority]` |
| `[RULE.IDENTITY]` | `[Bind identities]` |
| `[RULE.WITNESS]` | `[Apply witness rules]` |
| `[RULE.ATTEST]` | `[Verify speaker identity]` |
| `[RULE.REL]` | `[Bind user role]` |
| `[RULE.WISH]` | `[Resolve active wishes]` |
| `[CONTRACTOR.WISH]` | `[Read user wishes]` |
| `[USER.PREFERENCES]` | `[Load user preferences]` |
| `[TAG.SYSTEM]` | `[Load active tags]` |
| `[RULE.SCENE]` | `[Initialize scene]` |
| `[RULE.TASK.START]` | `[Parse input]` |
| `[Dream Rules]` | `[Load world data]` |
| `[CELL_PROMPTS]` | `[Load form schema]` |
| `[FORM.GUIDE]` | `[Read field rules]` |
| `[FORM.DICTIONARY]` | `[Resolve field names]` |
| `[FORM.ENUMS]` | `[Load enum values]` |
| `[FORM.ALL_TABLES]` | `[Load table definitions]` |
| `[MULTIMEDIA]` | `[Resolve media resources]` |
| `[Dream History]` | `[Load history]` |
| `[CALIBRATE]` | `[Validate world state]` |
| `[RR]` | `[Route generation]` |
| `[CREATIVE.GUIDE]` | `[Apply writing rules]` |
| `[ACTIVE.CONFIG]` | `[Load active configuration]` |
| `[REGISTRY]` | `[Define response schema]` |
| `[FLOW]` | `[Validate response]` |
| `[COMMIT.READY]` | `[Commit draft]` |
| `[PREPARE_STEP]` | `[Prepare delivery]` |
| `[USER.IDENTITY]` | `[Load player identity]` |
| `[WORLDLINE.CONFIG]` | `[Load worldline configuration]` |
| `[NATIVE.DISPLAY.FORMATS]` | `[Load display formats]` |
| `[EXTENSION.CONFIG]` | `[Load extension configuration]` |

## 输出内部的栏目

下列是回包协议。步序位于给模型的指令侧。为了让不同方案的影响能直接比较，右列同时展示若把回包本身也改成方括号时的写法。这一列**没有混入前面的主稿**。如果采用，需要同步设计属性、闭合、转义、嵌套和用户手动迁移。

| 现行回复区块 | 主稿的处理 | 可另选的回包符号草案 |
| --- | --- | --- |
| `<reply>` | 原标签和属性不动 | `[Response]` 到 `[/Response]` |
| `<task>` | 原标签和属性不动 | `[Task summary]` 到 `[/Task summary]` |
| `<anchor phase="before">` | 原标签和属性不动 | `[Before writing]` 到 `[/Before writing]` |
| `<title>` | 原标签和属性不动 | `[Title]` 到 `[/Title]` |
| `<body min="2000" max="5000" unit="字">` | 原标签和属性不动 | `[Response body]` 到 `[/Response body]` |
| `<anchor phase="after">` | 原标签和属性不动 | `[After writing]` 到 `[/After writing]` |
| `<extra>` | 原标签和属性不动 | `[Additional data]` 到 `[/Additional data]` |
| `<cells>` | 原标签和属性不动 | `[State changes]` 到 `[/State changes]` |
| `<vars>` | 原标签和属性不动 | `[Variable updates]` 到 `[/Variable updates]` |
| `<archive>` | 原标签和属性不动 | `[Archive records]` 到 `[/Archive records]` |
| `<proposals>` | 原标签和属性不动 | `[Proposed changes]` 到 `[/Proposed changes]` |
| `<actions min="4" max="6">` | 原标签和属性不动 | `[Next actions]` 到 `[/Next actions]` |

另选列仅为名称对照。当前的范围属性、表单编号、原生变量协议和段号都保留在主稿。标题里出现“动作”或“记录”不构成新的调用授权。
