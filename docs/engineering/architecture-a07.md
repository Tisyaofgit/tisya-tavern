# A07　宏、资料、预设与 API

[全库路线](architecture-roadmap.md) · [A05 字段与表达](architecture-a05.md) · [A02 权限与发包实测](architecture-a02-evidence.md) · [复跑脚本](../../tools/engineering/assembly/field-views.mjs)

**先确定某个位置需要哪部分资料，再决定怎样把它放进消息。** 同一个人物既是主控又出现在关注名单，署名要他的名字，简表要名字和年龄，正文材料需要完整档案。三个位置都保留。完整档案只交付一次，短模板仍只收到它声明过的字段。

本章说明各模块如何衔接与验收，未改预设文本、母版、角色分配、宏语法、API 配置或生产请求。

## 1　当前请求实际经过哪里

产品基线 `f3469974`。以普通主叙事发送为例。其他任务保持各自入口与验收范围。

| 环节 | 代码位置 | 已有行为 |
| --- | --- | --- |
| 宿主接线 | [index.js](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L2031) → [before](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L663) | 判定是否由当前预设接管。普通发送可复用已验证的预备内容，重抽、续写等另核历史。安静生成、代写和预览有独立处理 |
| 从世界取资料 | [storyPacket](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/materials.mjs#L62)、[projectDossiers](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/dossier-routing.mjs#L119)、[renderBlocks](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/material-render.mjs#L15) | 基于当前范围取材，人物按档案深度筛选，正文材料按字段和目标引用的可见性排版 |
| 身份与位置 | [identitySlots](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/config.mjs#L209) → [present](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L558) → [combineDossiers](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/dossier-routing.mjs#L216) | 主控身份与世界线位置分开解析。已启用档案槽时可保留主控指向，汇合人物材料 |
| 编译与原生资料 | [原生预设层](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/native-preset-layers.mjs#L9)、[原生来源层](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/native-source-layers.mjs)、[消息来源定位](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/request-layers.mjs#L45) | 原生预设按实际启用项编译。角色卡、世界书、历史和预设片段各有来源，不能凭相同文字移动内容 |
| 最终消息 | [payloadReady](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L671) → [生成结束](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/lifecycle.mjs#L3) | 复核会话、配置、原卡变量与历史证明。已有原生编译结果时沿用，另一条装配路径按可定位片段替换。请求获准、宿主收到回复、候选获采纳分别判断 |

### 两个独立对照

1. **完整的模拟请求。** [脚本](../../tools/engineering/assembly/field-views.mjs) 经真实表单编译后，将一位人物同时设为主控、互动、在场与重复关注。输入中的重复关注先由世界线配置去重，完整档案只出现一次是整条链路的结果。数量由 19 改成 0，两个模拟请求都保留自定义单位「潮年」。每次完整档案块、独立内容标记、主控绑定指向各一次。数量与单位的内部编号没有出现在该档案块里。模拟过程使用 [historySendFixture](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tests/fixtures/history-send.mjs)，没有请求模型。
2. **单独测试编译函数。** [compilePromptText](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/config.mjs#L156) 先展开 `tisya_*` 槽，再处理 `{{user}}`。在这一步，注入槽里的 `{{user}}` 也变成了主控名。同一段内另一个 `{{tisya_user_name}}` 仍保留原文。该函数目前明确支持注入后替换主控。这与“动态字段中的花括号只作资料”的目标存在差异。结果限于函数级别，不能推定真实宿主每种出站路径都出现相同替换。

## 2　按位置编译，按身份取一次

以下是拟议内部数据流。登记沿用 [A03](architecture-a03.md)，事实读取沿用 [A02](architecture-a02.md#access)，不增加可写人物表或平行预设管理器。

| 持有方 | 收到 | 交给下游 |
| --- | --- | --- |
| PRESET | 本次任务、已选配置版本、启用条目、角色及位置 | 只列需要的主体选择器、字段、表单表达版本、完整度与降级方式。未选人格不进入候选材料 |
| ID、USER、WORLD | 当前参与者、控制权限、有效历史与选择引用 | 经核验的角色位置、顺序和人物引用。契约者、主控、互动、关注各自绑定。旁观时不得凭名字补一个主控 |
| MATERIAL | 经核准的需求、世界快照、受众和时点 | 批量查询获准字段及证据。与角色知情相关时交 MIND 判定。每个位置收到自己的裁剪结果 |
| FORM | 单格或表单所获准的展示值 | 按已编译的结构排版，保留零值、自定义单位、字段顺序和允许的留白 |
| DELIVER | 结果片段、来源证明、原生消息及历史窗口 | 校验本轮仍有效，装入原角色与位置，交宿主发出。任何页面收到刷新通知都不得借此重新发送 |
| CHECK、PROOF | 回包及原请求绑定 | 定位候选、正文依据和待确认的表单提议。正式写入另走有权领域与 [A04](architecture-a04.md) 的一次提交 |

**以三个位置为例。** 下列“署名、简表、完整档”为用途示例，不能直接作为现行预设项导入。

| 位置 | 模板实际收到的内容 | 展示示例 |
| --- | --- | --- |
| 署名 | 名称 | 星港来客 |
| 关注简表 | 名称和已表达的原始年龄 | 星港来客，19潮年 |
| 叙事完整档 | 该受众允许的字段与关联引用 | 完整档只在其归属位置出现，其他需要定位的条目取当轮指向 |

去重分三个层次执行。

- **位置。** 重复的关注引用按现有名单语义去重。主控与关注重合仍各有用途。关注不授予控制权、出场资格或额外知情。
- **读取。** 同一请求内，相同快照、人物、受众、时点、用途、权限与字段要求可以共用结果。短模板只能取自己的投影。两个视角恰好对应同一人时，也不能把合并后才可见的秘密提供给任一方。
- **交付。** 在同一可共享受众与用途内，以档案稳定引用识别完整材料。不同档案即使同名同文仍各自保留。只合并已知来源的材料片段，不通过全文删重处理角色台词、历史、复沓或脚注。若完整档归属位置被禁用，先按现有配置核对其他允许位置，不能留下指向空位的编号。

## 3　宏边界与材料路由

**编译阶段先保留来源。** 模板作者写下的宏、受信模板引用、外部资料、宿主原生片段和历史文字分别标记。只有已获准的模板节点能够展开。让需要主控名的既有模板显式保留这一能力，字段值与原卡内容中的同形文字维持字面含义。不能把整份拼好的文本再次交给通用宏解释器。原生宿主仍有自己的展开阶段，必须在真实适配器中核对顺序及最终结果。

| 材料 | 由谁决定可用范围 | 失败边界 |
| --- | --- | --- |
| 角色卡、世界书和原生深度条目 | 宿主先完成原生触发，来源适配核对位置，MATERIAL 按用途取材 | 不能确认所属范围、片段重叠或角色不匹配时停止装配，不能从历史里的同文补位 |
| MVU、原卡状态栏、扩展块、特殊格式 | 沿用 [原生变量](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/config/native-mvu.js) 与现行格式适配，区分变量规约、当前值、显示内容及回写责任 | 原生变量由对应适配器更新。未绑定的外部值不自动成为 Matrix 正式事实。同一变化若两处都要求写入，先核归属 |
| 当前人物、地点、事件和召回 | A02 与 [历史召回](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/narrative-recall.mjs#L22) 同时核查范围、有效历史、证据与授权 | 回看时没有当时证明就省略或标为不可用，禁止拿当前年龄、身份或后来才得知的消息回填 |
| 正文、填表、写卡委托、手机和其他 API | 各自登记所需模板、允许材料、接收端与输出协议。共用授权读取和取消机制 | 新任务未声明权限时不给整场上下文。连接信息不作为创作资料，任务切换不沿用上一份材料包 |

**控制发送量。** 创作深度由任务配置决定。实际发送量由启用条目、取材范围和接收端限制共同决定。先裁掉没有请求的字段与重复的完整档。仍超出时只按已声明的可选材料顺序降级，同时维护引用完整。必需材料放不下就明确中止，不能从中间截断角色或结构块。

## 4　接入与停止条件

1. 先对现有请求做只读计数，记录各来源片段数、完整档份数、未解析必填位、角色顺序是否一致、过期拦截和最终发送次数。常规诊断不存人物名、原文、宏值、端点或凭据。
2. 先在同一份输入上对照署名、简表与完整档。正文仍由当前入口发送，比较路径只能使用已捕获的输入，禁止执行两次有副作用的原生宏、两次模型调用或两次结算。
3. 分别对照原生预设管理器和宿主已合并消息的路径。核动态值内的宏字面量、原生附件、停用条目、多媒体片段、同文历史、旧配置及断开的关联。逐项核角色、位置、层次和真实出站字节。涉及有效提示词或协议变化时沿用[既有审阅流程](../../skills/tisya-workflow/SKILL.md)。
4. 准备后切聊天、换候选、改历史、撤权、改有效配置或变更来源时，废弃旧结果并重验。重试只复用仍有效的请求材料。收不到确认且外部服务不支持查重时，标为待核，禁止盲目重发。来迟的回复不能污染当前分支。
5. 保留 [A02 的身份与授权反例](architecture-a02-evidence.md)。若短模板获得额外字段、原生材料丢失、重复发送或发包角色改变，维持现行写入与发送路径，停止切换。

既有单元测试和模拟宿主不能证明真实酒馆、外部模型、移动设备、所有原生扩展或新宏策略已经兼容。当前只完成设计与基线核对。
