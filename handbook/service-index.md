# 公共工具和参数索引

[如何装配](services.md) · [全库导出](api-index.md) · [程序表单](../engine/service-registry.mjs) · [工具登记](../engine/service-tools.mjs) · [演化](../engine/evolution.mjs)

由 `node tools/architecture/api-index.mjs --write` 生成。登记只维护一次。工具按正式名称调用，括号内为兼容名称。星号表示必填。条件互斥、范围和读写授权由各自的实现检查。

[工具](#工具) · [表单](#申请与定义表单) · [服务参数](#参数原子) · [共享原子](#共享原子与引用) · [数据库参数](#内置数据库参数)

## 工具

在 `window.Tisya.matrix.serviceRegistry` 中用 `describe` 查工具，`parameter` 查参数。扩展自己的登记从相应的服务组 `registry` 读取。

| 工具 | 名称 | 已复用入口 | 输入表单 | 返回形状 |
| --- | --- | --- | --- | --- |
| <a name="tool-calculate"></a>`calculate` | 计算（算式） | [effectiveIndex](../engine/record-effective.mjs) · [MATERIAL](api-index.md#material) | [`calculate`](#form-calculate) | `number?` |
| <a name="tool-match"></a>`match` | 条件匹配（匹配） | [matchCondition](../engine/record-triggers.mjs) · [MATERIAL](api-index.md#material) | [`match`](#form-match) | `boolean?` |
| <a name="tool-score"></a>`score` | 向量评分（评分） | [createDimensions](../engine/dimensions.mjs) · [TAG](api-index.md#tag) | [`score`](#form-score) | `number?` |
| <a name="tool-search"></a>`search` | 向量检索（搜索） | [createDimensions](../engine/dimensions.mjs) · [TAG](api-index.md#tag) | [`search`](#form-search) | `match[]` |
| <a name="tool-locate"></a>`locate` | 文本定位（查找文本） | [occurrences](../engine/text-search.mjs) · [COMMON](api-index.md#common) | [`locate`](#form-locate) | `integer[]` |
| <a name="tool-terms"></a>`terms` | 术语归一（别名查询） | [compileTerms](../engine/parameter-registry.mjs) · [PRESET](api-index.md#preset) | [`terms`](#form-terms) | `resolution[]` |
| <a name="tool-parameters"></a>`parameters` | 参数登记预检（参数查询） | [prepareCatalogParameters](../engine/parameter-registry.mjs) · [PRESET](api-index.md#preset) | [`parameters`](#form-parameters) | `parameter[]` |

## 申请与定义表单

同一名称在具体表单中只有一个正式键。`order` 在检索时指定升降序，在任务中指定同优先度的次序。`at` 的取值取决于时钟或阈值的定义。

| 表单 | 含义 | 参数键 |
| --- | --- | --- |
| <a name="form-work.parameter"></a>`work.parameter` | 公共参数 | [`id`](#field-id)＊、[`label`](#field-label)＊、[`type`](#field-type)＊、[`aliases`](#field-aliases) |
| <a name="form-work.binding"></a>`work.binding` | 参数引用与归属 | [`ref`](#field-ref)＊、[`owner`](#field-owner)＊、[`readers`](#field-readers)、[`writers`](#field-writers) |
| <a name="form-work.module"></a>`work.module` | 模块 | [`id`](#field-id)＊、[`params`](#field-params)、[`tools`](#field-tools)、[`tasks`](#field-tasks)、[`slots`](#field-slots) |
| <a name="form-work.slot"></a>`work.slot` | 模块演化槽 | [`id`](#field-id)＊、[`field`](#field-field)＊、[`each`](#field-each)、[`event`](#field-event)、[`clock`](#field-clock)、[`needs`](#field-needs)、[`steps`](#field-steps)、[`scores`](#field-scores)、[`when`](#field-when)、[`min`](#field-min)、[`max`](#field-max)、[`level`](#field-level)、[`thresholds`](#field-thresholds)、[`priority`](#field-priority)、[`speed`](#field-speed)、[`match`](#field-match)、[`order`](#field-order) |
| <a name="form-work.iteration"></a>`work.iteration` | 模块任务 | [`id`](#field-id)＊、[`run`](#field-run)＊、[`each`](#field-each)、[`needs`](#field-needs)、[`reads`](#field-reads)、[`writes`](#field-writes)、[`initial`](#field-initial)、[`gives`](#field-gives)、[`when`](#field-when)、[`settles`](#field-settles)、[`required`](#field-required)、[`uses`](#field-uses)、[`priority`](#field-priority)、[`speed`](#field-speed)、[`match`](#field-match)、[`order`](#field-order) |
| <a name="form-work.task"></a>`work.task` | 服务任务 | [`id`](#field-id)＊、[`owner`](#field-owner)＊、[`run`](#field-run)＊、[`needs`](#field-needs)、[`reads`](#field-reads)、[`writes`](#field-writes)、[`initial`](#field-initial)、[`gives`](#field-gives)、[`when`](#field-when)、[`settles`](#field-settles)、[`required`](#field-required)、[`uses`](#field-uses)、[`priority`](#field-priority)、[`speed`](#field-speed)、[`match`](#field-match)、[`order`](#field-order) |
| <a name="form-work.request"></a>`work.request` | 执行申请 | [`intentRef`](#field-intentRef)＊、[`input`](#field-input)、[`targets`](#field-targets)、[`trigger`](#field-trigger) |
| <a name="form-work.trigger"></a>`work.trigger` | 演化触发 | [`event`](#field-event)、[`clocks`](#field-clocks) |
| <a name="form-work.formula"></a>`work.formula` | 公式 | [`base`](#field-base)＊、[`steps`](#field-steps) |
| <a name="form-work.step"></a>`work.step` | 算式步骤 | [`op`](#field-op)＊、[`value`](#field-value)、[`macro`](#field-macro)、[`when`](#field-when) |
| <a name="form-work.logic"></a>`work.logic` | 组合判断 | [`all`](#field-all)、[`any`](#field-any) |
| <a name="form-work.condition"></a>`work.condition` | 单项判断 | [`macro`](#field-macro)＊、[`compare`](#field-compare)＊、[`value`](#field-value)、[`valueMacro`](#field-valueMacro) |
| <a name="form-work.candidate"></a>`work.candidate` | 向量候选 | [`key`](#field-key)＊、[`current`](#field-current)＊、[`reference`](#field-reference) |
| <a name="form-evolution.root"></a>`evolution.root` | 演化规则 | [`slots`](#field-slots)＊ |
| <a name="form-evolution.slot"></a>`evolution.slot` | 演化槽 | [`id`](#field-id)＊、[`owner`](#field-owner)＊、[`field`](#field-field)＊、[`event`](#field-event)、[`clock`](#field-clock)、[`needs`](#field-needs)、[`steps`](#field-steps)、[`scores`](#field-scores)、[`when`](#field-when)、[`min`](#field-min)、[`max`](#field-max)、[`level`](#field-level)、[`thresholds`](#field-thresholds)、[`priority`](#field-priority)、[`speed`](#field-speed)、[`match`](#field-match)、[`order`](#field-order) |
| <a name="form-evolution.clock"></a>`evolution.clock` | 演化时钟 | [`at`](#field-at)＊、[`cursor`](#field-cursor)＊、[`every`](#field-every)、[`limit`](#field-limit) |
| <a name="form-evolution.threshold"></a>`evolution.threshold` | 演化阈值 | [`at`](#field-at)＊、[`active`](#field-active)、[`acquired`](#field-acquired) |
| <a name="form-evolution.bound"></a>`evolution.bound` | 上下限参数引用 | [`macro`](#field-macro)＊ |
| <a name="form-calculate"></a>`calculate` | 计算 · [`calculate`](#tool-calculate) | [`base`](#field-base)＊、[`steps`](#field-steps)、[`values`](#field-values) |
| <a name="form-match"></a>`match` | 条件匹配 · [`match`](#tool-match) | [`when`](#field-when)＊、[`values`](#field-values)＊ |
| <a name="form-score"></a>`score` | 向量评分 · [`score`](#tool-score) | [`dimensions`](#field-dimensions)＊、[`current`](#field-current)＊、[`profile`](#field-profile)、[`comparison`](#field-comparison)、[`reference`](#field-reference) |
| <a name="form-search"></a>`search` | 向量检索 · [`search`](#tool-search) | [`dimensions`](#field-dimensions)＊、[`candidates`](#field-candidates)＊、[`profile`](#field-profile)、[`comparison`](#field-comparison)、[`min`](#field-min)、[`max`](#field-max)、[`order`](#field-order)、[`topK`](#field-topK) |
| <a name="form-locate"></a>`locate` | 文本定位 · [`locate`](#tool-locate) | [`text`](#field-text)＊、[`needle`](#field-needle)＊ |
| <a name="form-terms"></a>`terms` | 术语归一 · [`terms`](#tool-terms) | [`entries`](#field-entries)＊、[`names`](#field-names)＊、[`mode`](#field-mode)、[`domain`](#field-domain)、[`history`](#field-history)、[`at`](#field-at)、[`within`](#field-within) |
| <a name="form-parameters"></a>`parameters` | 参数登记预检 · [`parameters`](#tool-parameters) | [`catalog`](#field-catalog)＊、[`keys`](#field-keys)＊、[`registrations`](#field-registrations) |

## 参数原子

共 75 个服务参数键。类型列用于选取输入控件，字面量、引用和公式沿用各自的类型检查。

| 正式键 | 显示名与别名 | 类型 | 被哪些表单使用 |
| --- | --- | --- | --- |
| <a name="field-ref"></a>`ref` | 定义引用 | `key` | [`work.binding`](#form-work.binding) |
| <a name="field-readers"></a>`readers` | 可读模块 | `key[]` | [`work.binding`](#form-work.binding) |
| <a name="field-writers"></a>`writers` | 可写模块 | `key[]` | [`work.binding`](#form-work.binding) |
| <a name="field-label"></a>`label` | 显示名 | `text` | [`work.parameter`](#form-work.parameter) |
| <a name="field-type"></a>`type` | 数据类型 | `text` | [`work.parameter`](#form-work.parameter) |
| <a name="field-aliases"></a>`aliases` | 别名 | `text[]` | [`work.parameter`](#form-work.parameter) |
| <a name="field-params"></a>`params` | 模块参数 | `record` | [`work.module`](#form-work.module) |
| <a name="field-tools"></a>`tools` | 模块工具 | `record` | [`work.module`](#form-work.module) |
| <a name="field-tasks"></a>`tasks` | 任务清单 | `task[]` | [`work.module`](#form-work.module) |
| <a name="field-each"></a>`each` | 循环目标 | `key[]` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration) |
| <a name="field-id"></a>`id` | 标识 | `key` | [`work.parameter`](#form-work.parameter)、[`work.module`](#form-work.module)、[`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-owner"></a>`owner` | 所属模块 | `key` | [`work.binding`](#form-work.binding)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-field"></a>`field` | 绑定字段 | `key` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-key"></a>`key` | 参数键 | `key` | [`work.candidate`](#form-work.candidate) |
| <a name="field-base"></a>`base` | 基值（基础值） | `number \| key` | [`work.formula`](#form-work.formula)、[`calculate`](#form-calculate) |
| <a name="field-steps"></a>`steps` | 运算步骤 | `step[]` | [`work.slot`](#form-work.slot)、[`work.formula`](#form-work.formula)、[`evolution.slot`](#form-evolution.slot)、[`calculate`](#form-calculate) |
| <a name="field-values"></a>`values` | 输入值 | `record` | [`calculate`](#form-calculate)、[`match`](#form-match) |
| <a name="field-op"></a>`op` | 运算符 | `enum` | [`work.step`](#form-work.step) |
| <a name="field-value"></a>`value` | 字面量 | `scalar` | [`work.step`](#form-work.step)、[`work.condition`](#form-work.condition) |
| <a name="field-macro"></a>`macro` | 参数引用 | `key` | [`work.step`](#form-work.step)、[`work.condition`](#form-work.condition)、[`evolution.bound`](#form-evolution.bound) |
| <a name="field-valueMacro"></a>`valueMacro` | 比较值引用 | `key` | [`work.condition`](#form-work.condition) |
| <a name="field-compare"></a>`compare` | 比较符 | `enum` | [`work.condition`](#form-work.condition) |
| <a name="field-when"></a>`when` | 条件 | `condition` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`work.step`](#form-work.step)、[`evolution.slot`](#form-evolution.slot)、[`match`](#form-match) |
| <a name="field-all"></a>`all` | 全部成立 | `condition[]` | [`work.logic`](#form-work.logic) |
| <a name="field-any"></a>`any` | 任一成立 | `condition[]` | [`work.logic`](#form-work.logic) |
| <a name="field-dimensions"></a>`dimensions` | 维度 | `dimension[]` | [`score`](#form-score)、[`search`](#form-search) |
| <a name="field-scores"></a>`scores` | 向量读数 | `record` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-profile"></a>`profile` | 匹配目标 | `profile` | [`score`](#form-score)、[`search`](#form-search) |
| <a name="field-comparison"></a>`comparison` | 比较规则 | `comparison` | [`score`](#form-score)、[`search`](#form-search) |
| <a name="field-current"></a>`current` | 当前向量 | `record` | [`work.candidate`](#form-work.candidate)、[`score`](#form-score) |
| <a name="field-reference"></a>`reference` | 参照向量 | `record` | [`work.candidate`](#form-work.candidate)、[`score`](#form-score) |
| <a name="field-candidates"></a>`candidates` | 候选 | `candidate[]` | [`search`](#form-search) |
| <a name="field-min"></a>`min` | 下限（最小值） | `number \| bound` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot)、[`search`](#form-search) |
| <a name="field-max"></a>`max` | 上限（最大值） | `number \| bound` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot)、[`search`](#form-search) |
| <a name="field-order"></a>`order` | 排序 | `order` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot)、[`search`](#form-search) |
| <a name="field-topK"></a>`topK` | 返回条数 | `integer` | [`search`](#form-search) |
| <a name="field-text"></a>`text` | 原文 | `text` | [`locate`](#form-locate) |
| <a name="field-needle"></a>`needle` | 检索词 | `text` | [`locate`](#form-locate) |
| <a name="field-entries"></a>`entries` | 词条 | `term[]` | [`terms`](#form-terms) |
| <a name="field-names"></a>`names` | 查询名 | `text[]` | [`terms`](#form-terms) |
| <a name="field-mode"></a>`mode` | 模式 | `enum` | [`terms`](#form-terms) |
| <a name="field-domain"></a>`domain` | 作用域 | `key` | [`terms`](#form-terms) |
| <a name="field-history"></a>`history` | 历史范围 | `key` | [`terms`](#form-terms) |
| <a name="field-at"></a>`at` | 定位点 | `number \| key` | [`evolution.clock`](#form-evolution.clock)、[`evolution.threshold`](#form-evolution.threshold)、[`terms`](#form-terms) |
| <a name="field-within"></a>`within` | 限定范围 | `key` | [`terms`](#form-terms) |
| <a name="field-catalog"></a>`catalog` | 表结构 | `catalog` | [`parameters`](#form-parameters) |
| <a name="field-registrations"></a>`registrations` | 登记项 | `registration[]` | [`parameters`](#form-parameters) |
| <a name="field-keys"></a>`keys` | 查询键 | `key[]` | [`parameters`](#form-parameters) |
| <a name="field-slots"></a>`slots` | 槽位 | `slot[]` | [`work.module`](#form-work.module)、[`evolution.root`](#form-evolution.root) |
| <a name="field-trigger"></a>`trigger` | 触发来源 | `trigger` | [`work.request`](#form-work.request) |
| <a name="field-clocks"></a>`clocks` | 推进时钟 | `key[]` | [`work.trigger`](#form-work.trigger) |
| <a name="field-event"></a>`event` | 事件 | `text` | [`work.slot`](#form-work.slot)、[`work.trigger`](#form-work.trigger)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-clock"></a>`clock` | 时钟 | `clock` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-cursor"></a>`cursor` | 结算游标 | `key` | [`evolution.clock`](#form-evolution.clock) |
| <a name="field-every"></a>`every` | 步长 | `integer` | [`evolution.clock`](#form-evolution.clock) |
| <a name="field-limit"></a>`limit` | 单次上限 | `integer` | [`evolution.clock`](#form-evolution.clock) |
| <a name="field-level"></a>`level` | 等级字段 | `key` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-thresholds"></a>`thresholds` | 门槛 | `threshold[]` | [`work.slot`](#form-work.slot)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-active"></a>`active` | 当前激活 | `key` | [`evolution.threshold`](#form-evolution.threshold) |
| <a name="field-acquired"></a>`acquired` | 已经获得 | `key` | [`evolution.threshold`](#form-evolution.threshold) |
| <a name="field-priority"></a>`priority` | 优先级（优先度） | `integer` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-speed"></a>`speed` | 速度 | `integer` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-match"></a>`match` | 匹配权重 | `number` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-needs"></a>`needs` | 前置任务 | `key[]` | [`work.slot`](#form-work.slot)、[`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task)、[`evolution.slot`](#form-evolution.slot) |
| <a name="field-reads"></a>`reads` | 读取字段 | `key[]` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-writes"></a>`writes` | 写入字段 | `key[]` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-initial"></a>`initial` | 初始快照 | `key[]` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-uses"></a>`uses` | 调用工具 | `key[]` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-gives"></a>`gives` | 授权输出 | `record` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-settles"></a>`settles` | 结算字段 | `key[]` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-required"></a>`required` | 必须执行 | `boolean` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-run"></a>`run` | 执行入口 | `function` | [`work.iteration`](#form-work.iteration)、[`work.task`](#form-work.task) |
| <a name="field-targets"></a>`targets` | 请求任务 | `key[]` | [`work.request`](#form-work.request) |
| <a name="field-intentRef"></a>`intentRef` | 事件标识 | `text` | [`work.request`](#form-work.request) |
| <a name="field-input"></a>`input` | 事件输入 | `record` | [`work.request`](#form-work.request) |

## 共享原子与引用

服务参数定义调用接口，数据库原子定义可复用的字段约束。内置目录共 244 个数据库原子，绑定 256 个正式参数键。其中 10 个原子被多个参数引用。共享定义的字段各自保存取值，按所在记录单独验权。

在 [createParameterRegistry](../engine/parameter-registry.mjs) 返回的登记表上，用 `atomFor(parameterKey)` 找定义，`references(atomId)` 反查所有绑定。下表列出跨键引用。单独使用同名原子的参数直接列在[数据库参数表](#内置数据库参数)。

| 原子标识 | 值类型 | 引用数 | 正式参数键 |
| --- | --- | --- | --- |
| <a name="atom-switch.enabled"></a>`switch.enabled` | `BOOLEAN` | 4 | [`param.t_pref_scopes.enabled`](#binding-param.t_pref_scopes.enabled)、[`param.t_sys_formula_and_sm.enabled`](#binding-param.t_sys_formula_and_sm.enabled)、[`param.t_sys_native_bindings.enabled`](#binding-param.t_sys_native_bindings.enabled)、[`param.t_sys_schema_registry.enabled`](#binding-param.t_sys_schema_registry.enabled) |
| <a name="atom-container.capacity"></a>`container.capacity` | `NUMBER` | 2 | [`param.t_static_facility_levels.capacity`](#binding-param.t_static_facility_levels.capacity)、[`param.t_sys_entities.capacity`](#binding-param.t_sys_entities.capacity) |
| <a name="atom-disclosure.lock_level"></a>`disclosure.lock_level` | `ENUM` | 2 | [`param.t_char_secrets.lock_level`](#binding-param.t_char_secrets.lock_level)、[`param.t_dyn_events.lock_level`](#binding-param.t_dyn_events.lock_level) |
| <a name="atom-gauge.value"></a>`gauge.value` | `NUMBER` | 2 | [`param.t_dyn_entity_gauges.value`](#binding-param.t_dyn_entity_gauges.value)、[`param.t_dyn_global_gauges.value`](#binding-param.t_dyn_global_gauges.value) |
| <a name="atom-gauge.maximum"></a>`gauge.maximum` | `NUMBER` | 2 | [`param.t_dyn_entity_gauges.maximum`](#binding-param.t_dyn_entity_gauges.maximum)、[`param.t_dyn_global_gauges.maximum`](#binding-param.t_dyn_global_gauges.maximum) |
| <a name="atom-gauge.minimum"></a>`gauge.minimum` | `NUMBER` | 2 | [`param.t_dyn_entity_gauges.minimum`](#binding-param.t_dyn_entity_gauges.minimum)、[`param.t_dyn_global_gauges.minimum`](#binding-param.t_dyn_global_gauges.minimum) |
| <a name="atom-state.validity"></a>`state.validity` | `ENUM` | 2 | [`param.t_dyn_conditions.validity`](#binding-param.t_dyn_conditions.validity)、[`param.t_dyn_entity_gauges.validity`](#binding-param.t_dyn_entity_gauges.validity) |
| <a name="atom-schedule.execution_order"></a>`schedule.execution_order` | `INTEGER` | 2 | [`param.t_dyn_lifeline_nodes.execution_order`](#binding-param.t_dyn_lifeline_nodes.execution_order)、[`param.t_sys_formula_and_sm.execution_order`](#binding-param.t_sys_formula_and_sm.execution_order) |
| <a name="atom-prompt.injection_slot"></a>`prompt.injection_slot` | `INTEGER` | 2 | [`param.t_sys_projections.injection_slot`](#binding-param.t_sys_projections.injection_slot)、[`param.t_sys_schema_registry.injection_slot`](#binding-param.t_sys_schema_registry.injection_slot) |
| <a name="atom-source.sequence"></a>`source.sequence` | `INTEGER` | 2 | [`param.t_sys_archive_batches.source_sequence`](#binding-param.t_sys_archive_batches.source_sequence)、[`param.t_sys_time_anchors.source_sequence`](#binding-param.t_sys_time_anchors.source_sequence) |

## 内置数据库参数

下表来自[正式目录](../engine/catalog.json)，共 256 个参数。按 `parameter_key` 或表和列的组合查询，实例还需记录标识。不同表中的同名列有独立的事实归属。该表不包含实例值与工作区运行时安装的扩展。

| 正式键 | 显示名 | 表和列 | 类型 | 引用原子 |
| --- | --- | --- | --- | --- |
| `param.common.default_source_status` | 默认来源地位 | `__COMMON__.default_source_status` | `ENUM` | 同键 |
| `param.common.record_identity_only_reference` | 仅身份读取 | `__COMMON__.record_identity_only_reference` | `BOOLEAN` | 同键 |
| `param.common.record_revision` | 记录版本 | `__COMMON__.record_revision` | `INTEGER` | 同键 |
| `param.common.record_status` | 记录地位 | `__COMMON__.record_status` | `ENUM` | 同键 |
| `param.t_char_anchors.category` | 类别 | `T_CHAR_ANCHORS.category` | `ENUM` | 同键 |
| `param.t_char_anchors.certainty` | 确定性 | `T_CHAR_ANCHORS.certainty` | `ENUM` | 同键 |
| `param.t_char_anchors.tacit_level` | 默契层次 | `T_CHAR_ANCHORS.tacit_level` | `ENUM` | 同键 |
| `param.t_char_anchors.validity` | 有效性 | `T_CHAR_ANCHORS.validity` | `ENUM` | 同键 |
| `param.t_char_dossier.true_name_lock` | 真名知情锁级 | `T_CHAR_DOSSIER.true_name_lock` | `ENUM` | 同键 |
| `param.t_char_growth.stage` | 阶段 | `T_CHAR_GROWTH.stage` | `ENUM` | 同键 |
| `param.t_char_marks_forms.kind` | 类别 | `T_CHAR_MARKS_FORMS.kind` | `ENUM` | 同键 |
| <a name="binding-param.t_char_secrets.lock_level"></a>`param.t_char_secrets.lock_level` | 锁级 | `T_CHAR_SECRETS.lock_level` | `ENUM` | [`disclosure.lock_level`](#atom-disclosure.lock_level) |
| `param.t_char_skills.proficiency` | 熟练度 | `T_CHAR_SKILLS.proficiency` | `NUMBER` | 同键 |
| `param.t_char_type_bindings.order` | 继承顺序 | `T_CHAR_TYPE_BINDINGS.order` | `INTEGER` | 同键 |
| `param.t_core_world_mappings.mode` | 适配模式 | `T_CORE_WORLD_MAPPINGS.mode` | `ENUM` | 同键 |
| `param.t_dyn_activities_lifelines.progress` | 进度百分比 | `T_DYN_ACTIVITIES_LIFELINES.progress` | `NUMBER` | 同键 |
| `param.t_dyn_activities_lifelines.status` | 状态 | `T_DYN_ACTIVITIES_LIFELINES.status` | `ENUM` | 同键 |
| `param.t_dyn_activity_resources.quantity` | 可用量 | `T_DYN_ACTIVITY_RESOURCES.quantity` | `NUMBER` | 同键 |
| `param.t_dyn_activity_resources.reserved_quantity` | 已占用量 | `T_DYN_ACTIVITY_RESOURCES.reserved_quantity` | `NUMBER` | 同键 |
| `param.t_dyn_clues.stage` | 业务阶段 | `T_DYN_CLUES.stage` | `ENUM` | 同键 |
| `param.t_dyn_clues.visibility` | 公开范围 | `T_DYN_CLUES.visibility` | `ENUM` | 同键 |
| `param.t_dyn_cognition.belief_truth_status` | 正误状态 | `T_DYN_COGNITION.belief_truth_status` | `ENUM` | 同键 |
| `param.t_dyn_cognition.epistemic_level` | K级 | `T_DYN_COGNITION.epistemic_level` | `ENUM` | 同键 |
| `param.t_dyn_communications.reachable` | 可接通 | `T_DYN_COMMUNICATIONS.reachable` | `BOOLEAN` | 同键 |
| `param.t_dyn_conditions.remaining_value` | 剩余长度 | `T_DYN_CONDITIONS.remaining_value` | `NUMBER` | 同键 |
| `param.t_dyn_conditions.time_basis` | 时间基准 | `T_DYN_CONDITIONS.time_basis` | `ENUM` | 同键 |
| <a name="binding-param.t_dyn_conditions.validity"></a>`param.t_dyn_conditions.validity` | 有效性 | `T_DYN_CONDITIONS.validity` | `ENUM` | [`state.validity`](#atom-state.validity) |
| `param.t_dyn_currency_balances.balance` | 可用余额 | `T_DYN_CURRENCY_BALANCES.balance` | `NUMBER` | 同键 |
| `param.t_dyn_currency_balances.debt` | 未结债务 | `T_DYN_CURRENCY_BALANCES.debt` | `NUMBER` | 同键 |
| `param.t_dyn_currency_balances.frozen_deposit` | 冻结定金 | `T_DYN_CURRENCY_BALANCES.frozen_deposit` | `NUMBER` | 同键 |
| `param.t_dyn_currency_balances.receivable` | 待收款 | `T_DYN_CURRENCY_BALANCES.receivable` | `NUMBER` | 同键 |
| <a name="binding-param.t_dyn_entity_gauges.maximum"></a>`param.t_dyn_entity_gauges.maximum` | 状态上限 | `T_DYN_ENTITY_GAUGES.maximum` | `NUMBER` | [`gauge.maximum`](#atom-gauge.maximum) |
| <a name="binding-param.t_dyn_entity_gauges.minimum"></a>`param.t_dyn_entity_gauges.minimum` | 状态下限 | `T_DYN_ENTITY_GAUGES.minimum` | `NUMBER` | [`gauge.minimum`](#atom-gauge.minimum) |
| <a name="binding-param.t_dyn_entity_gauges.validity"></a>`param.t_dyn_entity_gauges.validity` | 有效性 | `T_DYN_ENTITY_GAUGES.validity` | `ENUM` | [`state.validity`](#atom-state.validity) |
| <a name="binding-param.t_dyn_entity_gauges.value"></a>`param.t_dyn_entity_gauges.value` | 当前数值 | `T_DYN_ENTITY_GAUGES.value` | `NUMBER` | [`gauge.value`](#atom-gauge.value) |
| `param.t_dyn_event_links.edge_kind` | 连接类型 | `T_DYN_EVENT_LINKS.edge_kind` | `ENUM` | 同键 |
| `param.t_dyn_event_links.node_order` | 段内节点顺序 | `T_DYN_EVENT_LINKS.node_order` | `INTEGER` | 同键 |
| <a name="binding-param.t_dyn_events.lock_level"></a>`param.t_dyn_events.lock_level` | 披露锁级 | `T_DYN_EVENTS.lock_level` | `ENUM` | [`disclosure.lock_level`](#atom-disclosure.lock_level) |
| `param.t_dyn_events.source_revision` | 原文修订号 | `T_DYN_EVENTS.source_revision` | `INTEGER` | 同键 |
| <a name="binding-param.t_dyn_global_gauges.maximum"></a>`param.t_dyn_global_gauges.maximum` | 上限 | `T_DYN_GLOBAL_GAUGES.maximum` | `NUMBER` | [`gauge.maximum`](#atom-gauge.maximum) |
| <a name="binding-param.t_dyn_global_gauges.minimum"></a>`param.t_dyn_global_gauges.minimum` | 下限 | `T_DYN_GLOBAL_GAUGES.minimum` | `NUMBER` | [`gauge.minimum`](#atom-gauge.minimum) |
| <a name="binding-param.t_dyn_global_gauges.value"></a>`param.t_dyn_global_gauges.value` | 当前量 | `T_DYN_GLOBAL_GAUGES.value` | `NUMBER` | [`gauge.value`](#atom-gauge.value) |
| `param.t_dyn_holdings_inventory.charges` | 剩余次数 | `T_DYN_HOLDINGS_INVENTORY.charges` | `INTEGER` | 同键 |
| `param.t_dyn_holdings_inventory.durability` | 当前耐久 | `T_DYN_HOLDINGS_INVENTORY.durability` | `NUMBER` | 同键 |
| `param.t_dyn_holdings_inventory.expiry_remaining` | 剩余保质期 | `T_DYN_HOLDINGS_INVENTORY.expiry_remaining` | `NUMBER` | 同键 |
| `param.t_dyn_holdings_inventory.identified_status` | 客观鉴定状态 | `T_DYN_HOLDINGS_INVENTORY.identified_status` | `ENUM` | 同键 |
| `param.t_dyn_holdings_inventory.quantity` | 数量 | `T_DYN_HOLDINGS_INVENTORY.quantity` | `NUMBER` | 同键 |
| `param.t_dyn_holdings_inventory.storage_tier` | 存放层级 | `T_DYN_HOLDINGS_INVENTORY.storage_tier` | `ENUM` | 同键 |
| <a name="binding-param.t_dyn_lifeline_nodes.execution_order"></a>`param.t_dyn_lifeline_nodes.execution_order` | 处理顺序 | `T_DYN_LIFELINE_NODES.execution_order` | `INTEGER` | [`schedule.execution_order`](#atom-schedule.execution_order) |
| `param.t_dyn_lifeline_nodes.priority` | 优先级 | `T_DYN_LIFELINE_NODES.priority` | `INTEGER` | 同键 |
| `param.t_dyn_lifeline_nodes.random_weight` | 随机权重 | `T_DYN_LIFELINE_NODES.random_weight` | `NUMBER` | 同键 |
| `param.t_dyn_lifeline_nodes.selection_method` | 选择方式 | `T_DYN_LIFELINE_NODES.selection_method` | `ENUM` | 同键 |
| `param.t_dyn_lifeline_nodes.status` | 状态 | `T_DYN_LIFELINE_NODES.status` | `ENUM` | 同键 |
| `param.t_dyn_pacts.status` | 状态 | `T_DYN_PACTS.status` | `ENUM` | 同键 |
| `param.t_dyn_relation_axes.axis_family` | 轴族 | `T_DYN_RELATION_AXES.axis_family` | `ENUM` | 同键 |
| `param.t_dyn_relation_axes.maximum` | 最大值 | `T_DYN_RELATION_AXES.maximum` | `NUMBER` | 同键 |
| `param.t_dyn_relation_axes.minimum` | 最小值 | `T_DYN_RELATION_AXES.minimum` | `NUMBER` | 同键 |
| `param.t_dyn_relation_axes.value` | 当前值 | `T_DYN_RELATION_AXES.value` | `NUMBER` | 同键 |
| `param.t_dyn_relations_pacts.is_exposed` | 伪装暴露 | `T_DYN_RELATIONS_PACTS.is_exposed` | `BOOLEAN` | 同键 |
| `param.t_dyn_relations_pacts.no_interaction_days` | 连续无互动天数 | `T_DYN_RELATIONS_PACTS.no_interaction_days` | `NUMBER` | 同键 |
| `param.t_dyn_rumors.confirmation_status` | 证实状态 | `T_DYN_RUMORS.confirmation_status` | `ENUM` | 同键 |
| `param.t_dyn_scene_participants.focus_level` | 焦点层级 | `T_DYN_SCENE_PARTICIPANTS.focus_level` | `ENUM` | 同键 |
| `param.t_dyn_scene_space.year` | 年 | `T_DYN_SCENE_SPACE.year` | `INTEGER` | 同键 |
| `param.t_dyn_tasks.category` | 类别 | `T_DYN_TASKS.category` | `ENUM` | 同键 |
| `param.t_dyn_tasks.progress_current` | 当前进度 | `T_DYN_TASKS.progress_current` | `NUMBER` | 同键 |
| `param.t_dyn_tasks.progress_target` | 目标进度 | `T_DYN_TASKS.progress_target` | `NUMBER` | 同键 |
| `param.t_dyn_tasks.status` | 状态 | `T_DYN_TASKS.status` | `ENUM` | 同键 |
| `param.t_dyn_timers.attempt_result` | 实际处理结果 | `T_DYN_TIMERS.attempt_result` | `ENUM` | 同键 |
| `param.t_dyn_timers.due_turn` | 到期轮次 | `T_DYN_TIMERS.due_turn` | `INTEGER` | 同键 |
| `param.t_dyn_timers.generation_id` | 执行代次 | `T_DYN_TIMERS.generation_id` | `INTEGER` | 同键 |
| `param.t_dyn_timers.last_fired_generation` | 最近执行代次 | `T_DYN_TIMERS.last_fired_generation` | `INTEGER` | 同键 |
| `param.t_dyn_timers.remaining` | 派生剩余量 | `T_DYN_TIMERS.remaining` | `NUMBER` | 同键 |
| `param.t_dyn_timers.status` | 状态 | `T_DYN_TIMERS.status` | `ENUM` | 同键 |
| `param.t_dyn_timers.time_basis` | 时间基准 | `T_DYN_TIMERS.time_basis` | `ENUM` | 同键 |
| `param.t_dyn_transfers.direction` | 流转类型 | `T_DYN_TRANSFERS.direction` | `ENUM` | 同键 |
| `param.t_dyn_transfers.quantity` | 流转数量 | `T_DYN_TRANSFERS.quantity` | `NUMBER` | 同键 |
| `param.t_pref_action_telemetry.click_count` | 点击次数 | `T_PREF_ACTION_TELEMETRY.click_count` | `INTEGER` | 同键 |
| `param.t_pref_action_telemetry.freshness_weight` | 新鲜度权重 | `T_PREF_ACTION_TELEMETRY.freshness_weight` | `NUMBER` | 同键 |
| `param.t_pref_content_scales.current_est` | 当前估计 | `T_PREF_CONTENT_SCALES.current_est` | `NUMBER` | 同键 |
| `param.t_pref_content_scales.target_max` | 目标上限 | `T_PREF_CONTENT_SCALES.target_max` | `NUMBER` | 同键 |
| `param.t_pref_content_scales.target_min` | 目标下限 | `T_PREF_CONTENT_SCALES.target_min` | `NUMBER` | 同键 |
| `param.t_pref_control_telemetry.agency_tier` | 授权档位 | `T_PREF_CONTROL_TELEMETRY.agency_tier` | `ENUM` | 同键 |
| `param.t_pref_control_telemetry.allow_action` | 允许代演动作 | `T_PREF_CONTROL_TELEMETRY.allow_action` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_backstory_fill` | 允许前情补写 | `T_PREF_CONTROL_TELEMETRY.allow_backstory_fill` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_commitment_response` | 允许关系承诺回应 | `T_PREF_CONTROL_TELEMETRY.allow_commitment_response` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_immediate_feeling` | 允许即时感受 | `T_PREF_CONTROL_TELEMETRY.allow_immediate_feeling` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_inner_monologue` | 允许代演内心 | `T_PREF_CONTROL_TELEMETRY.allow_inner_monologue` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_major_choice` | 允许重大分支选择 | `T_PREF_CONTROL_TELEMETRY.allow_major_choice` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_new_continuation` | 允许新增言行 | `T_PREF_CONTROL_TELEMETRY.allow_new_continuation` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_paraphrase` | 允许转述 | `T_PREF_CONTROL_TELEMETRY.allow_paraphrase` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_reasoning` | 允许解谜推理 | `T_PREF_CONTROL_TELEMETRY.allow_reasoning` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.allow_speech` | 允许代演言语 | `T_PREF_CONTROL_TELEMETRY.allow_speech` | `BOOLEAN` | 同键 |
| `param.t_pref_control_telemetry.input_policy` | 输入处理策略 | `T_PREF_CONTROL_TELEMETRY.input_policy` | `ENUM` | 同键 |
| `param.t_pref_control_telemetry.play_mode` | 扮演模式 | `T_PREF_CONTROL_TELEMETRY.play_mode` | `ENUM` | 同键 |
| `param.t_pref_learning_tasks.batch_limit` | 批次上限 | `T_PREF_LEARNING_TASKS.batch_limit` | `INTEGER` | 同键 |
| `param.t_pref_learning_tasks.evidence_count` | 独立证据计数 | `T_PREF_LEARNING_TASKS.evidence_count` | `INTEGER` | 同键 |
| `param.t_pref_learning_tasks.max_step` | 单次最大步长 | `T_PREF_LEARNING_TASKS.max_step` | `NUMBER` | 同键 |
| `param.t_pref_learning_tasks.mode` | 学习模式 | `T_PREF_LEARNING_TASKS.mode` | `ENUM` | 同键 |
| `param.t_pref_learning_tasks.period_turns` | 学习周期回合数 | `T_PREF_LEARNING_TASKS.period_turns` | `INTEGER` | 同键 |
| `param.t_pref_learning_tasks.processing_result` | 处理结果 | `T_PREF_LEARNING_TASKS.processing_result` | `ENUM` | 同键 |
| `param.t_pref_output_config.length_unit` | 篇幅单位 | `T_PREF_OUTPUT_CONFIG.length_unit` | `ENUM` | 同键 |
| `param.t_pref_output_config.max_length` | 最大篇幅 | `T_PREF_OUTPUT_CONFIG.max_length` | `INTEGER` | 同键 |
| `param.t_pref_output_config.min_length` | 最小篇幅 | `T_PREF_OUTPUT_CONFIG.min_length` | `INTEGER` | 同键 |
| `param.t_pref_scope_targets.consumer_slot` | 消费位置 | `T_PREF_SCOPE_TARGETS.consumer_slot` | `INTEGER` | 同键 |
| `param.t_pref_scope_targets.global_enabled` | 全局生效 | `T_PREF_SCOPE_TARGETS.global_enabled` | `BOOLEAN` | 同键 |
| `param.t_pref_scope_targets.scope_level` | 作用域层级 | `T_PREF_SCOPE_TARGETS.scope_level` | `ENUM` | 同键 |
| `param.t_pref_scope_targets.single_turn_ttl` | 剩余有效回合数 | `T_PREF_SCOPE_TARGETS.single_turn_ttl` | `INTEGER` | 同键 |
| `param.t_pref_scopes.action_role` | 编译作用 | `T_PREF_SCOPES.action_role` | `ENUM` | 同键 |
| `param.t_pref_scopes.activation_mode` | 启用方式 | `T_PREF_SCOPES.activation_mode` | `ENUM` | 同键 |
| `param.t_pref_scopes.ai_estimated_score` | AI估计喜恶赋分 | `T_PREF_SCOPES.ai_estimated_score` | `NUMBER` | 同键 |
| `param.t_pref_scopes.category` | 类别 | `T_PREF_SCOPES.category` | `ENUM` | 同键 |
| `param.t_pref_scopes.confidence` | 置信度 | `T_PREF_SCOPES.confidence` | `NUMBER` | 同键 |
| `param.t_pref_scopes.confirmation_state` | 确认状态 | `T_PREF_SCOPES.confirmation_state` | `ENUM` | 同键 |
| `param.t_pref_scopes.desired_frequency_weight` | 期望频率权重 | `T_PREF_SCOPES.desired_frequency_weight` | `NUMBER` | 同键 |
| `param.t_pref_scopes.dimension` | 偏好维度 | `T_PREF_SCOPES.dimension` | `ENUM` | 同键 |
| <a name="binding-param.t_pref_scopes.enabled"></a>`param.t_pref_scopes.enabled` | 启用 | `T_PREF_SCOPES.enabled` | `BOOLEAN` | [`switch.enabled`](#atom-switch.enabled) |
| `param.t_pref_scopes.expected_density` | 期望浓度 | `T_PREF_SCOPES.expected_density` | `NUMBER` | 同键 |
| `param.t_pref_scopes.is_frozen` | 冻结 | `T_PREF_SCOPES.is_frozen` | `BOOLEAN` | 同键 |
| `param.t_pref_scopes.nature` | 性质 | `T_PREF_SCOPES.nature` | `ENUM` | 同键 |
| `param.t_pref_scopes.prev_rev` | 前一版本 | `T_PREF_SCOPES.prev_rev` | `INTEGER` | 同键 |
| `param.t_pref_scopes.priority` | 冲突处理优先级 | `T_PREF_SCOPES.priority` | `INTEGER` | 同键 |
| `param.t_pref_scopes.strength` | 强度 | `T_PREF_SCOPES.strength` | `ENUM` | 同键 |
| `param.t_pref_scopes.user_selected_score` | 用户喜恶赋分 | `T_PREF_SCOPES.user_selected_score` | `NUMBER` | 同键 |
| `param.t_pref_turn_inputs.candidate_confirmation` | 候选确认状态 | `T_PREF_TURN_INPUTS.candidate_confirmation` | `ENUM` | 同键 |
| `param.t_pref_turn_inputs.ooc_category` | 场外输入分类 | `T_PREF_TURN_INPUTS.ooc_category` | `ENUM` | 同键 |
| `param.t_pref_turn_inputs.reroll_scope` | 修改范围 | `T_PREF_TURN_INPUTS.reroll_scope` | `ENUM` | 同键 |
| `param.t_static_calendar_cycles.duration_value` | 持续长度 | `T_STATIC_CALENDAR_CYCLES.duration_value` | `NUMBER` | 同键 |
| `param.t_static_calendar_cycles.kind` | 类别 | `T_STATIC_CALENDAR_CYCLES.kind` | `ENUM` | 同键 |
| `param.t_static_calendar_cycles.period_value` | 周期长度 | `T_STATIC_CALENDAR_CYCLES.period_value` | `NUMBER` | 同键 |
| `param.t_static_constants.range_max` | 适用上限 | `T_STATIC_CONSTANTS.range_max` | `NUMBER` | 同键 |
| `param.t_static_constants.range_min` | 适用下限 | `T_STATIC_CONSTANTS.range_min` | `NUMBER` | 同键 |
| `param.t_static_constants.value` | 常量值 | `T_STATIC_CONSTANTS.value` | `NUMBER` | 同键 |
| `param.t_static_facilities.maintenance_energy` | 维护能源 | `T_STATIC_FACILITIES.maintenance_energy` | `NUMBER` | 同键 |
| `param.t_static_facilities.maintenance_funds` | 维护资金 | `T_STATIC_FACILITIES.maintenance_funds` | `NUMBER` | 同键 |
| `param.t_static_facilities.maintenance_staff` | 维护人力 | `T_STATIC_FACILITIES.maintenance_staff` | `NUMBER` | 同键 |
| `param.t_static_facilities.staff_slots` | 人员槽位 | `T_STATIC_FACILITIES.staff_slots` | `INTEGER` | 同键 |
| <a name="binding-param.t_static_facility_levels.capacity"></a>`param.t_static_facility_levels.capacity` | 容量 | `T_STATIC_FACILITY_LEVELS.capacity` | `NUMBER` | [`container.capacity`](#atom-container.capacity) |
| `param.t_static_facility_levels.level` | 等级 | `T_STATIC_FACILITY_LEVELS.level` | `INTEGER` | 同键 |
| `param.t_static_facility_levels.material_quantity` | 材料数量 | `T_STATIC_FACILITY_LEVELS.material_quantity` | `NUMBER` | 同键 |
| `param.t_static_facility_materials.purpose` | 使用场景 | `T_STATIC_FACILITY_MATERIALS.purpose` | `ENUM` | 同键 |
| `param.t_static_facility_materials.quantity` | 所需数量 | `T_STATIC_FACILITY_MATERIALS.quantity` | `NUMBER` | 同键 |
| `param.t_static_items_skills.base_value` | 基准价值 | `T_STATIC_ITEMS_SKILLS.base_value` | `NUMBER` | 同键 |
| `param.t_static_items_skills.consumption` | 消耗量 | `T_STATIC_ITEMS_SKILLS.consumption` | `NUMBER` | 同键 |
| `param.t_static_items_skills.max_durability` | 最大耐久 | `T_STATIC_ITEMS_SKILLS.max_durability` | `NUMBER` | 同键 |
| `param.t_static_items_skills.shelf_life` | 保质期 | `T_STATIC_ITEMS_SKILLS.shelf_life` | `NUMBER` | 同键 |
| `param.t_static_items_skills.tradeable` | 可交易 | `T_STATIC_ITEMS_SKILLS.tradeable` | `BOOLEAN` | 同键 |
| `param.t_static_items_skills.volume` | 体积 | `T_STATIC_ITEMS_SKILLS.volume` | `NUMBER` | 同键 |
| `param.t_static_items_skills.weight` | 重量 | `T_STATIC_ITEMS_SKILLS.weight` | `NUMBER` | 同键 |
| `param.t_static_org_relations.negative_linkage` | 负声望连带系数 | `T_STATIC_ORG_RELATIONS.negative_linkage` | `NUMBER` | 同键 |
| `param.t_static_org_relations.positive_linkage` | 正声望连带系数 | `T_STATIC_ORG_RELATIONS.positive_linkage` | `NUMBER` | 同键 |
| `param.t_static_org_relations.relation_kind` | 关系 | `T_STATIC_ORG_RELATIONS.relation_kind` | `ENUM` | 同键 |
| `param.t_static_place_links.directionality` | 方向 | `T_STATIC_PLACE_LINKS.directionality` | `ENUM` | 同键 |
| `param.t_static_place_links.distance` | 距离 | `T_STATIC_PLACE_LINKS.distance` | `NUMBER` | 同键 |
| `param.t_static_place_links.duration` | 耗时 | `T_STATIC_PLACE_LINKS.duration` | `NUMBER` | 同键 |
| `param.t_static_place_links.fare_amount` | 通行费 | `T_STATIC_PLACE_LINKS.fare_amount` | `NUMBER` | 同键 |
| `param.t_static_place_links.stamina_cost` | 体力消耗 | `T_STATIC_PLACE_LINKS.stamina_cost` | `NUMBER` | 同键 |
| `param.t_static_places.openness` | 封闭属性 | `T_STATIC_PLACES.openness` | `ENUM` | 同键 |
| `param.t_static_recipe_components.component_role` | 条目作用 | `T_STATIC_RECIPE_COMPONENTS.component_role` | `ENUM` | 同键 |
| `param.t_static_recipe_components.consumed` | 是否消耗 | `T_STATIC_RECIPE_COMPONENTS.consumed` | `BOOLEAN` | 同键 |
| `param.t_static_recipe_components.quantity` | 数量 | `T_STATIC_RECIPE_COMPONENTS.quantity` | `NUMBER` | 同键 |
| `param.t_static_reputation_tiers.axis` | 声望轴 | `T_STATIC_REPUTATION_TIERS.axis` | `ENUM` | 同键 |
| `param.t_static_reputation_tiers.maximum` | 区间上限 | `T_STATIC_REPUTATION_TIERS.maximum` | `NUMBER` | 同键 |
| `param.t_static_reputation_tiers.minimum` | 区间下限 | `T_STATIC_REPUTATION_TIERS.minimum` | `NUMBER` | 同键 |
| `param.t_static_reputation_tiers.price_multiplier` | 价格系数 | `T_STATIC_REPUTATION_TIERS.price_multiplier` | `NUMBER` | 同键 |
| `param.t_static_world_rules.domain` | 领域 | `T_STATIC_WORLD_RULES.domain` | `ENUM` | 同键 |
| `param.t_static_world_rules.truth_status` | 事实地位 | `T_STATIC_WORLD_RULES.truth_status` | `ENUM` | 同键 |
| `param.t_static_worlds.base_year` | 基准年 | `T_STATIC_WORLDS.base_year` | `INTEGER` | 同键 |
| `param.t_sys_active_material_view.active_status` | 活跃状态 | `T_SYS_ACTIVE_MATERIAL_VIEW.active_status` | `ENUM` | 同键 |
| `param.t_sys_active_material_view.source_type` | 来源类型 | `T_SYS_ACTIVE_MATERIAL_VIEW.source_type` | `ENUM` | 同键 |
| `param.t_sys_archive_batches.commit_status` | 提交结果 | `T_SYS_ARCHIVE_BATCHES.commit_status` | `ENUM` | 同键 |
| `param.t_sys_archive_batches.review_mode` | 复核方式 | `T_SYS_ARCHIVE_BATCHES.review_mode` | `ENUM` | 同键 |
| <a name="binding-param.t_sys_archive_batches.source_sequence"></a>`param.t_sys_archive_batches.source_sequence` | 来源真实顺序 | `T_SYS_ARCHIVE_BATCHES.source_sequence` | `INTEGER` | [`source.sequence`](#atom-source.sequence) |
| `param.t_sys_cell_metadata.field_revision` | 字段版本 | `T_SYS_CELL_METADATA.field_revision` | `INTEGER` | 同键 |
| `param.t_sys_cell_metadata.is_locked` | 人工锁定 | `T_SYS_CELL_METADATA.is_locked` | `BOOLEAN` | 同键 |
| `param.t_sys_cell_metadata.source_status` | 来源地位 | `T_SYS_CELL_METADATA.source_status` | `ENUM` | 同键 |
| `param.t_sys_cell_metadata.value_status` | 值状态 | `T_SYS_CELL_METADATA.value_status` | `ENUM` | 同键 |
| `param.t_sys_cell_requests.action` | 动作 | `T_SYS_CELL_REQUESTS.action` | `ENUM` | 同键 |
| `param.t_sys_cell_requests.commit_status` | 实际提交状态 | `T_SYS_CELL_REQUESTS.commit_status` | `ENUM` | 同键 |
| `param.t_sys_cell_requests.expected_revision` | 预期字段版本 | `T_SYS_CELL_REQUESTS.expected_revision` | `INTEGER` | 同键 |
| `param.t_sys_cell_requests.readback_status` | 读回状态 | `T_SYS_CELL_REQUESTS.readback_status` | `ENUM` | 同键 |
| `param.t_sys_cell_requests.result_status` | 处理状态 | `T_SYS_CELL_REQUESTS.result_status` | `ENUM` | 同键 |
| `param.t_sys_cell_requests.task_purpose` | 任务目的 | `T_SYS_CELL_REQUESTS.task_purpose` | `ENUM` | 同键 |
| `param.t_sys_change_log.commit_status` | 提交状态 | `T_SYS_CHANGE_LOG.commit_status` | `ENUM` | 同键 |
| `param.t_sys_change_log.readonly_reference` | 仅身份引用 | `T_SYS_CHANGE_LOG.readonly_reference` | `BOOLEAN` | 同键 |
| `param.t_sys_distribution_maps.export_kind` | 导出分类 | `T_SYS_DISTRIBUTION_MAPS.export_kind` | `ENUM` | 同键 |
| <a name="binding-param.t_sys_entities.capacity"></a>`param.t_sys_entities.capacity` | 容器容量 | `T_SYS_ENTITIES.capacity` | `NUMBER` | [`container.capacity`](#atom-container.capacity) |
| `param.t_sys_entities.discovery_certainty` | 发现确认程度 | `T_SYS_ENTITIES.discovery_certainty` | `ENUM` | 同键 |
| `param.t_sys_entities.reusable` | 可复用 | `T_SYS_ENTITIES.reusable` | `BOOLEAN` | 同键 |
| <a name="binding-param.t_sys_formula_and_sm.enabled"></a>`param.t_sys_formula_and_sm.enabled` | 启用 | `T_SYS_FORMULA_AND_SM.enabled` | `BOOLEAN` | [`switch.enabled`](#atom-switch.enabled) |
| <a name="binding-param.t_sys_formula_and_sm.execution_order"></a>`param.t_sys_formula_and_sm.execution_order` | 执行顺序 | `T_SYS_FORMULA_AND_SM.execution_order` | `INTEGER` | [`schedule.execution_order`](#atom-schedule.execution_order) |
| `param.t_sys_formula_and_sm.operator` | 标准算子 | `T_SYS_FORMULA_AND_SM.operator` | `ENUM` | 同键 |
| `param.t_sys_formula_parameters.literal_number` | 数值参数 | `T_SYS_FORMULA_PARAMETERS.literal_number` | `NUMBER` | 同键 |
| `param.t_sys_formula_parameters.sequence` | 参数序号 | `T_SYS_FORMULA_PARAMETERS.sequence` | `INTEGER` | 同键 |
| `param.t_sys_genesis_workbench.local_action` | 局部编辑动作 | `T_SYS_GENESIS_WORKBENCH.local_action` | `ENUM` | 同键 |
| `param.t_sys_genesis_workbench.mode` | 当前模式 | `T_SYS_GENESIS_WORKBENCH.mode` | `ENUM` | 同键 |
| `param.t_sys_genesis_workbench.sequence` | 顺序 | `T_SYS_GENESIS_WORKBENCH.sequence` | `INTEGER` | 同键 |
| `param.t_sys_genesis_workbench.template_layer` | 模板层级 | `T_SYS_GENESIS_WORKBENCH.template_layer` | `ENUM` | 同键 |
| `param.t_sys_media_assets.autoplay` | 自动播放 | `T_SYS_MEDIA_ASSETS.autoplay` | `BOOLEAN` | 同键 |
| `param.t_sys_media_assets.height` | 高度 | `T_SYS_MEDIA_ASSETS.height` | `INTEGER` | 同键 |
| `param.t_sys_media_assets.kind` | 媒体类型 | `T_SYS_MEDIA_ASSETS.kind` | `ENUM` | 同键 |
| `param.t_sys_media_assets.opacity` | 透明度 | `T_SYS_MEDIA_ASSETS.opacity` | `NUMBER` | 同键 |
| `param.t_sys_media_assets.playback_state` | 播放状态 | `T_SYS_MEDIA_ASSETS.playback_state` | `ENUM` | 同键 |
| `param.t_sys_media_assets.priority` | 音轨优先级 | `T_SYS_MEDIA_ASSETS.priority` | `INTEGER` | 同键 |
| `param.t_sys_media_assets.reduced_motion` | 减少动态 | `T_SYS_MEDIA_ASSETS.reduced_motion` | `BOOLEAN` | 同键 |
| `param.t_sys_media_assets.track` | 轨道 | `T_SYS_MEDIA_ASSETS.track` | `INTEGER` | 同键 |
| `param.t_sys_media_assets.track_kind` | 音轨种类 | `T_SYS_MEDIA_ASSETS.track_kind` | `ENUM` | 同键 |
| `param.t_sys_media_assets.volume` | 音量 | `T_SYS_MEDIA_ASSETS.volume` | `NUMBER` | 同键 |
| `param.t_sys_media_assets.width` | 宽度 | `T_SYS_MEDIA_ASSETS.width` | `INTEGER` | 同键 |
| `param.t_sys_module_interfaces.interface_kind` | 接口类型 | `T_SYS_MODULE_INTERFACES.interface_kind` | `ENUM` | 同键 |
| `param.t_sys_module_interfaces.status` | 发布状态 | `T_SYS_MODULE_INTERFACES.status` | `ENUM` | 同键 |
| <a name="binding-param.t_sys_native_bindings.enabled"></a>`param.t_sys_native_bindings.enabled` | 启用 | `T_SYS_NATIVE_BINDINGS.enabled` | `BOOLEAN` | [`switch.enabled`](#atom-switch.enabled) |
| `param.t_sys_offstage_advances.actual_progress` | 实际进展 | `T_SYS_OFFSTAGE_ADVANCES.actual_progress` | `ENUM` | 同键 |
| `param.t_sys_projections.compile_order` | 编译顺序 | `T_SYS_PROJECTIONS.compile_order` | `INTEGER` | 同键 |
| `param.t_sys_projections.component_action_mode` | 组件只读或执行 | `T_SYS_PROJECTIONS.component_action_mode` | `ENUM` | 同键 |
| <a name="binding-param.t_sys_projections.injection_slot"></a>`param.t_sys_projections.injection_slot` | 目标槽位 | `T_SYS_PROJECTIONS.injection_slot` | `INTEGER` | [`prompt.injection_slot`](#atom-prompt.injection_slot) |
| `param.t_sys_runtime_tasks.concurrency_limit` | 并发限制 | `T_SYS_RUNTIME_TASKS.concurrency_limit` | `INTEGER` | 同键 |
| `param.t_sys_runtime_tasks.context_capacity` | 真实上下文容量 | `T_SYS_RUNTIME_TASKS.context_capacity` | `INTEGER` | 同键 |
| `param.t_sys_runtime_tasks.cost_limit` | 成本限制 | `T_SYS_RUNTIME_TASKS.cost_limit` | `NUMBER` | 同键 |
| `param.t_sys_runtime_tasks.loop_limit` | 有限循环上限 | `T_SYS_RUNTIME_TASKS.loop_limit` | `INTEGER` | 同键 |
| `param.t_sys_runtime_tasks.responsibility` | 职责 | `T_SYS_RUNTIME_TASKS.responsibility` | `ENUM` | 同键 |
| `param.t_sys_runtime_tasks.result_status` | 实际结果 | `T_SYS_RUNTIME_TASKS.result_status` | `ENUM` | 同键 |
| `param.t_sys_runtime_tasks.timeout` | 超时 | `T_SYS_RUNTIME_TASKS.timeout` | `NUMBER` | 同键 |
| `param.t_sys_schema_registry.content_class` | 内容分类 | `T_SYS_SCHEMA_REGISTRY.content_class` | `ENUM` | 同键 |
| `param.t_sys_schema_registry.cycle_limit` | 循环限制 | `T_SYS_SCHEMA_REGISTRY.cycle_limit` | `INTEGER` | 同键 |
| <a name="binding-param.t_sys_schema_registry.enabled"></a>`param.t_sys_schema_registry.enabled` | 启用 | `T_SYS_SCHEMA_REGISTRY.enabled` | `BOOLEAN` | [`switch.enabled`](#atom-switch.enabled) |
| <a name="binding-param.t_sys_schema_registry.injection_slot"></a>`param.t_sys_schema_registry.injection_slot` | 注入槽位 | `T_SYS_SCHEMA_REGISTRY.injection_slot` | `INTEGER` | [`prompt.injection_slot`](#atom-prompt.injection_slot) |
| `param.t_sys_schema_registry.required` | 必填 | `T_SYS_SCHEMA_REGISTRY.required` | `BOOLEAN` | 同键 |
| `param.t_sys_settlement_values.delta` | 数值变化量 | `T_SYS_SETTLEMENT_VALUES.delta` | `NUMBER` | 同键 |
| `param.t_sys_settlement_values.sequence` | 处理顺序 | `T_SYS_SETTLEMENT_VALUES.sequence` | `INTEGER` | 同键 |
| `param.t_sys_settlement_values.value_role` | 明细作用 | `T_SYS_SETTLEMENT_VALUES.value_role` | `ENUM` | 同键 |
| `param.t_sys_settlements.delta` | 变化量 | `T_SYS_SETTLEMENTS.delta` | `NUMBER` | 同键 |
| `param.t_sys_settlements.random_sample` | 随机抽样原值 | `T_SYS_SETTLEMENTS.random_sample` | `NUMBER` | 同键 |
| `param.t_sys_settlements.status` | 执行状态 | `T_SYS_SETTLEMENTS.status` | `ENUM` | 同键 |
| `param.t_sys_snapshots.archive_generation` | 归档代次 | `T_SYS_SNAPSHOTS.archive_generation` | `INTEGER` | 同键 |
| `param.t_sys_snapshots.canonical_status` | 正史地位 | `T_SYS_SNAPSHOTS.canonical_status` | `ENUM` | 同键 |
| `param.t_sys_snapshots.restore_verified` | 恢复核验通过 | `T_SYS_SNAPSHOTS.restore_verified` | `BOOLEAN` | 同键 |
| `param.t_sys_source_fragments.chunk_index` | 分片序号 | `T_SYS_SOURCE_FRAGMENTS.chunk_index` | `INTEGER` | 同键 |
| `param.t_sys_source_fragments.fragment_role` | 片段用途 | `T_SYS_SOURCE_FRAGMENTS.fragment_role` | `ENUM` | 同键 |
| `param.t_sys_source_fragments.revision` | 原文修订号 | `T_SYS_SOURCE_FRAGMENTS.revision` | `INTEGER` | 同键 |
| `param.t_sys_source_fragments.total_chunks` | 总分片数 | `T_SYS_SOURCE_FRAGMENTS.total_chunks` | `INTEGER` | 同键 |
| `param.t_sys_source_routes.access_mode` | 接入模式 | `T_SYS_SOURCE_ROUTES.access_mode` | `ENUM` | 同键 |
| `param.t_sys_source_routes.host_depth` | 宿主深度 | `T_SYS_SOURCE_ROUTES.host_depth` | `INTEGER` | 同键 |
| `param.t_sys_source_routes.injection_owner` | 注入责任 | `T_SYS_SOURCE_ROUTES.injection_owner` | `ENUM` | 同键 |
| `param.t_sys_source_routes.read_mode` | 本次读取方式 | `T_SYS_SOURCE_ROUTES.read_mode` | `ENUM` | 同键 |
| `param.t_sys_source_routes.semantic_partition` | 语义分区 | `T_SYS_SOURCE_ROUTES.semantic_partition` | `ENUM` | 同键 |
| `param.t_sys_source_routes.storage_owner` | 保存归属 | `T_SYS_SOURCE_ROUTES.storage_owner` | `ENUM` | 同键 |
| `param.t_sys_state_machine_edges.cycle_limit` | 循环上限 | `T_SYS_STATE_MACHINE_EDGES.cycle_limit` | `INTEGER` | 同键 |
| `param.t_sys_state_machine_edges.topology` | 拓扑类型 | `T_SYS_STATE_MACHINE_EDGES.topology` | `ENUM` | 同键 |
| `param.t_sys_time_anchors.derived_use` | 派生用途 | `T_SYS_TIME_ANCHORS.derived_use` | `ENUM` | 同键 |
| `param.t_sys_time_anchors.selection_mode` | 阶段选择方式 | `T_SYS_TIME_ANCHORS.selection_mode` | `ENUM` | 同键 |
| <a name="binding-param.t_sys_time_anchors.source_sequence"></a>`param.t_sys_time_anchors.source_sequence` | 来源顺序 | `T_SYS_TIME_ANCHORS.source_sequence` | `INTEGER` | [`source.sequence`](#atom-source.sequence) |
| `param.t_type_attributes.maximum` | 上限 | `T_TYPE_ATTRIBUTES.maximum` | `NUMBER` | 同键 |
| `param.t_type_attributes.minimum` | 下限 | `T_TYPE_ATTRIBUTES.minimum` | `NUMBER` | 同键 |
| `param.t_type_shared_pools.pool_kind` | 池类型 | `T_TYPE_SHARED_POOLS.pool_kind` | `ENUM` | 同键 |
| `param.t_type_shared_pools.quantity` | 基准数量 | `T_TYPE_SHARED_POOLS.quantity` | `NUMBER` | 同键 |
| `param.t_type_shared_pools.weight` | 抽取权重 | `T_TYPE_SHARED_POOLS.weight` | `NUMBER` | 同键 |
