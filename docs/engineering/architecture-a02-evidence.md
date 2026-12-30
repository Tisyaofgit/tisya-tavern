# A02 证据　改一次名，究竟动了多少地方

[阅读设计](architecture-a02.md)　·　[复跑命令与脚本](../../tools/engineering/access/README.md)　·　[38 组盘点](#inventory)

2026-12-30，产品检出 [f3469974](https://github.com/Tisyaofgit/tisya-tavern/tree/f3469974a8bad4752d06ae69730092b85ed3e702)。与 [6d0441b4](https://github.com/Tisyaofgit/tisya-tavern/tree/6d0441b4436088c481f2cecabc0a562a69d163dd) 对比仅增加 `tools/architecture/` 下的五份核对文件。下列探针调用真实模块，使用相互独立的合成数据。姓名、人数和存储后端随用例变化。各段计数不能相加成一次用户操作的总耗时或总写入量。

**当前最值得先修的是漏掉的派生记录。** 档案与实体都改对了。世界图鉴也能显示新名。读取持久化的 Matrix 图鉴时，同一人物的档案条目为新名，实体条目仍为旧名。这样的问题单靠少写几次或者清页面缓存都解决不了。

## 1　从原稿到当前世界

| 环节 | 固定版本的入口 | 结果 |
| --- | --- | --- |
| 创作与定稿 | [genesis.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atelier/genesis.mjs#L455) → [workshop-store.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-store.mjs#L45) | P01 的 `uid` 来自库长度加一，只在其来源范围内解读。经 `planWorkshop` 保存，可从 `worldEditions` 找回 |
| 选择与采用 | [worldCast、castFields](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atlas-transfer.mjs#L156) → [personImportPatch](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atlas-transfer.mjs#L108) | 测试稿含本名、真名、身高。真名未进入补丁。一次采用生成档案、实体、原点引用、数量共四条变化 |
| 改名与重试 | [personEditPatch](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atlas-transfer.mjs#L207) → [宿主提交](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1526) | 在普通人物上按 ID 改名，提交一次。原操作重放不新增提交，新操作沿用旧修订被拒。主控编辑另受身份路径限制 |
| 再次采用 | [同名约束](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/object-identity.mjs) | 改名前重导同名会被拦。当地改名后，仍从相同书、版次、作品与子记录取值，重新规划采用会得到新 ID。世界图鉴实际出现两人 |
| 工坊与地图 | [工坊读取](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-actors.mjs#L11) → [开局草稿](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atelier/actor-opening.mjs) → [地图显示](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atelier/atlas.mjs#L387) | 普通改名后工坊重取为新名，已复制的开局草稿仍是原文，显式重取后更新。写卡台原版保持 |
| 长名边界 | [编辑页](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/atlas-transfer-ui.mjs#L161)、[世界图鉴](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-atlas-data.mjs#L104)、[选人](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/workshop-actors.mjs#L21) | 采用界面显示名上限 120，编辑界面普通文本上限 8000。25 个同一汉字可经编辑补丁落库，世界图鉴可见。工坊筛掉超过 24 个 UTF-16 单元的姓名，点名读取报 `ACTOR_DATA`，重开仍复现 |

`adopt.mjs` 从写卡台定稿跑到再采用。导入窗口在选择时知道作品来源，传到以字段为输入的建人动作时，未把这些坐标用作可复用的当地采用关系。操作重放能防重试，但无法辨认用户隔天从原稿重新发起的另一次采用。

[后续隔离实测](person-adoption.md)沿原工坊存储保存四版，逐版重开。三位人物首次采用共写九行。同源人物改名后再采用能复用原档。两位同名者、同一人兼任多个位置、明确另建和回滚分别验证。原产品对照仍能复现改名后重导多一人。

这一缺口限于写卡台经图鉴的采用路径。另有[身份服务的定义书导入](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/identity.mjs#L144)，已用 `archiveReference`、`isInstantiatedFrom` 和 `sourceDefinition` 记录与校验来源，值得复用。

## 2　一次本地提交

`storage.mjs` 在内存 IndexedDB 中运行产品 `indexedStorage`。预先建立五组 D 档案、E 实体、R 引用，三种编号不同。预热共享目录后，只改第一位的 `D.name`，不含建库和预热。

| 量测对象 | 次数或大小 | 如何解释 |
| --- | --- | --- |
| [姓名写入循环](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1610) | D 设置 1 次，E 派生设置 5 次 | 其中 4 次与原名相同。当前循环扫描挂有原点的实体 |
| [姓名历史](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/field-history.mjs#L63) | 2 条 | 仅统计本操作在 D 和 E 的 name 日志。相同值且状态相同会跳过 |
| [存储提交](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/controller.mjs#L486) | 1 次比较修订并提交，修订加 1 | 所有者整包 get 1 次，整包、版本头、已预热的共享目录各 put 1 次。其他键的读取未归入整包 get |
| 请求中的变化数组 | 74 字节 | `JSON.stringify(changes)` 的 UTF-8 长度 |
| 交给 put 的对象 | 整包 5,976,769 字节，头 165，目录 505 | 同口径序列化估算，受目录、历史和测试数据影响。不是磁盘写入量、网络流量或节省率 |

[本地路径](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1542)先检查上下文、历史和既有回执，用 Runtime 执行变化，派生实体摘要，校验字段与引用，更新图鉴，再核唯一性，生成逆向补丁并协调历史，最后比较持久修订。冷开后原操作同参仍可重放，同号异参报 `OPERATION_CONFLICT`，新号旧修订报 `SAVE_CONFLICT`，头令牌和修订都未再改变。

### 为什么两个图鉴的答案不同

- [世界图鉴](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-atlas-data.mjs#L17)按身份关系汇合人物。实测正文场景中，E 与 D 指向同一张人物卡，展示新名。
- [持久图鉴](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tables/matrix-atlas-index.mjs#L6)消费传入的 `touched`。[宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1622)在普通改名后未把循环派生出的 E 追加到该集合。D 条目正确，E 条目为旧名。立即读取与重开相同。对同一快照用 `createMatrixAtlas` 重新计算得到新名，共享目录也正确。
- 同一索引还有独立故障。它按首次遇到的键跳过后续项，取第一项的 `remove`。同批先删后建，实际值为 B，增量结果缺行。现有 `atlas-check.mjs` 的 Runtime 和模拟宿主两条路径均复现。
- [试验](../../tools/engineering/access/projection.mjs)按末态重算受影响键。10 批提交、10 次 JSON 重开、10 次重放、2 次失败回滚通过。对照固定人物档案与实体的目录键和路径，首例派生设置 1 次。回滚核表和修订，允许留错误诊断。尚未将此方法接入产品。

## 3　身份、正文和材料范围

`narrative.mjs` 使用 [发送夹具](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tests/fixtures/history-send.mjs)，在模型之前截取请求。设主控、互动目标、重复关注和在场人物为同一人，D 与 E 编号不同。每步均重新装配，并用模拟 DOM 渲染偏好页标题。

| 动作 | 当前人物、世界图鉴、发包姓名 | 关注人数／完整档案 | 偏好标题与对话姓名候选 |
| --- | --- | --- | --- |
| 绑定 | 甲 | 1／1 | 甲 |
| 身份服务改名 | 乙 | 1／1 | 乙 |
| 直接向宿主提交档案改名 | 丙 | 1／1 | 仍是乙 |

这三次请求的姓名各出现 26 次，旧姓名出现 0 次。完整段标题、唯一档案标记、主控绑定和正式档案块各 1 次。姓名出现次数不能用来计算注入份数。[身份服务](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/identity.mjs#L192)在数据库提交后按绑定条件另存配置，维护 `story.userName`。绑定保存失败可携带已提交回执。[偏好标题](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/preferences-ui.mjs#L71)和 [dialogueDisplay](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/config.mjs)仍消费配置。第三步直接调用数据库提交，未证明所有表单按钮都能走到该路径，也未观察到真实酒馆的台词误判。

`scope.mjs` 手工建立两个同名实体作为权限对照，绕开正常新增时的同名限制，仅测[角色原文召回](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/character-knowledge.mjs)与独立的发包准备边界。

- 两人均只有第一段的认知证据。甲无授权或仅获第二段授权时返回 0 段，第一段也获准后读到 1 段，重复读取仍是 1。乙和异分支均为 0。给乙独立权限，再拒绝甲，甲为 0，乙为 1。
- 在准备与模拟发出之间让出一次异步执行机会。保持现场时发出 1 次，仅切换聊天或仅编辑旧消息时均拒绝，发出 0 次。该试验未覆盖跨库、联机、真实模型回包或全部授权入口。

## 4　手机有两个姓名来源

[宿主装配](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L844) → [小手机页面](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/phone-desk.js#L257) → [工作区](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/phone-workspace.mjs#L553) → [联络目录](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/phone-directory.mjs#L85)。`phone.mjs` 在工作区服务层计数，底层为带版本比较的内存 Map。每行表示一个动作，路由配置、建库与前置改名不在表内。

| 操作 | 读接口 | 提交接口 | 底层 get | 成功提交 |
| --- | ---: | ---: | ---: | ---: |
| 首读 | 1 | 0 | 2 | 0 |
| 采用一个联络档案 | 1 | 1 | 2 | 1 |
| 改名后重开目录 | 1 | 0 | 2 | 0 |
| 不改内容再保存 | 1 | 0 | 1 | 0 |
| 提交旧草稿被拒 | 1 | 0 | 1 | 0 |
| 手改称呼和备注 | 1 | 1 | 2 | 1 |
| 本地模拟一轮短信 | 1 | 2 | 3 | 2 |

- 同名原生卡与档案按不同来源显示两个入口。另建同名档案被 `OBJECT_IDENTITY_EXISTS` 拒绝，直接改派生姓名被 `DERIVED_WRITE` 拒绝。
- 保存过的联络档案重开仍用旧名，来源栏仍为“人物档案”。另一个未采用的手机范围读到新名，旧草稿提交报 `PHONE_DESK_CONFLICT`。手填操作只写 `X_PHONE_DIRECTORY`，不改人物本名。模拟请求包含手填称呼，未含私人备注和当前本名。
- 短信两次保存分别承担发送过程和回复落地。不能把多次持久化直接定性为重复业务。
- `phone-forms.mjs` 直接检查[生活手机读取](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/phone-form-profile.mjs#L94)。本人读档案，联系人读社交表。下层函数依赖有效绑定，单独传入错误的实体与档案组合能产生混合结果。[身份服务](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/identity.mjs#L213)会先拒绝此组合。应保持上层校验，未据此判定真实宿主串人。

## 5　存档书另有一次交付

`books.mjs` 在独立单人样本上使用内存 IndexedDB 和模拟原生书接口。由 [host](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L175) 以手动同步方式接入[存档书](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/chat-archive-book.mjs#L217)。改名一次，本地提交一次，图鉴队列增加一条并为 `archived`，此时 `archiveStatus()` 仍为 `pending`。

| 核对项 | 结果 |
| --- | --- |
| 显式同步 | 读书 3 次（含写后精确回读 1 次），保存 1 次。整书对象包含 228 个底层块、11 个投影条目、1 份清单，共 240 条 |
| 实际变化 | 10 个底层块内容变更，218 个块内容与编号保留。另有 6 个投影条目变化，清单变化 |
| 写前失败再试 | 本地新增提交 0 次，保存书 1 次 |
| 写后回执丢失再试 | 本地新增提交 0 次，保存书 0 次，核对后复用既有结果 |
| 重开与损坏 | 已有本地包时重开自动读书 0 次，显式核对读 1 次。已绑定但本地包丢失报 `ENGINE_STATE_MISSING`。损坏书被拒绝，未覆盖 |
| 显式导回已导出的旧快照 | 恢复旧名，本地修订向前，另存当时完整包 1 份，原生保存 0 次 |

变化的底层块为 `meta`、`journal`、`T_CHAR_DOSSIER`、`T_SYS_ENTITIES`、`T_SYS_CHANGE_LOG`、`M_TYPED_VALUES`、`X_RECORD_META`、`X_ATLAS_INDEX`、`X_ATLAS_WRITE_QUEUE`、`X_ATLAS_META`。重用未变块减少本地计算。原生 `saveWorldInfo` 仍接收整书对象，真实宿主如何存盘和传输另测。

<a id="inventory"></a>
## 6　全库入口盘点

本次检出有 1,832 个受控文件。[原盘点](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tools/architecture/audit.mjs)核对 38 组的 664 个产品脚本，剔除三项大构建产物后的依赖图为 661 个模块、2,078 条导入边，其中 1,334 条跨维护组。28 项未从预列入口触达，须另查宿主装载与拼接。图中有一个 10 模块互依组，A03 优先检查人物读取是否需要依赖配置写入。

`engine/config.mjs`、`engine/creation.mjs`、`engine/identity.mjs`、`engine/legacy-migration.mjs`、`engine/main-proposals.mjs`、`engine/preference-editor.mjs`、`engine/preference-packages.mjs`、`engine/preferences.mjs`、`engine/reply.mjs`、`engine/workshop-service.mjs`。

下表单独排除已知 13 项生成物，对 **651 个源码文件** 用 esbuild 转换去注释后按文本模式统计。每格按文件计数，同一文件可以命中多列。表访问看 `.tables`，档案看 `T_CHAR_DOSSIER`，事务看 `.transaction(`，浏览器存储看 IndexedDB 与 local/sessionStorage 字样。直接调用、别名、间接调用、字符串和动态拼接都会影响结果，不能据此断定实际调用次数、违规或死代码。

| 维护组 | 源码 | 表访问 | 档案 | 事务 | 浏览器存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| BASE · 宿主与生命周期 | 7 | 4 | 2 | 2 | 3 |
| STORE · 工作区与事务 | 8 | 2 | 0 | 2 | 1 |
| ID · 世界、原点与稳定身份 | 8 | 6 | 5 | 0 | 0 |
| USER · 主控与原生身份 | 6 | 0 | 2 | 0 | 0 |
| CAST · 人物目录与角色卡 | 12 | 1 | 1 | 0 | 0 |
| WORLD · 世界面板与整合包 | 102 | 15 | 16 | 3 | 0 |
| BOOK · 世界书管理 | 15 | 2 | 3 | 0 | 0 |
| CREATE · 创世与来源采用 | 6 | 1 | 1 | 0 | 1 |
| FORM · 统一表单与量纲 | 16 | 8 | 5 | 0 | 0 |
| MIG · 格式转换与迁移 | 3 | 1 | 0 | 0 | 0 |
| RULE · 条件与计量 | 41 | 11 | 3 | 3 | 0 |
| TAG · 标签与工坊 | 6 | 3 | 3 | 0 | 0 |
| PREF · 偏好、提案与审阅 | 16 | 4 | 0 | 1 | 0 |
| PRESET · 预设与身份槽 | 14 | 3 | 0 | 0 | 0 |
| MATERIAL · 资料权限与提示词 | 16 | 4 | 5 | 0 | 0 |
| DELIVER · 生成、传输与分区 | 20 | 0 | 0 | 0 | 0 |
| CHECK · 回稿、核对与恢复 | 23 | 5 | 3 | 1 | 1 |
| PROOF · 叙事来源核验 | 1 | 0 | 0 | 0 | 0 |
| MEM · 记忆、档案书与图鉴 | 21 | 13 | 5 | 2 | 0 |
| HISTORY · 历史与正文接续 | 11 | 4 | 1 | 0 | 0 |
| MIND · 角色知情与关系 | 8 | 7 | 1 | 2 | 0 |
| LIFE · 场外推进与时间 | 9 | 5 | 3 | 3 | 0 |
| PLAN · 设计规划与长篇 | 7 | 3 | 0 | 0 | 0 |
| AUX · 论坛、弹幕和小剧场 | 19 | 7 | 2 | 0 | 0 |
| MAIL · 旅途通讯 | 10 | 5 | 1 | 0 | 0 |
| PHONE · 手机工作区与联络 | 40 | 7 | 3 | 1 | 4 |
| APPS · 生活应用与社交 | 5 | 0 | 0 | 0 | 0 |
| JOURNEY · 旅程与命途 | 24 | 6 | 4 | 0 | 0 |
| MEDIA · 素材、媒体与音频 | 26 | 3 | 3 | 0 | 3 |
| READ · 阅读、书签与区块 | 29 | 1 | 0 | 0 | 0 |
| NATIVE · 原生卡和侧栏 | 11 | 0 | 0 | 0 | 0 |
| HOME · 主页、主题与动效 | 22 | 0 | 0 | 0 | 0 |
| SETTING · 导航与设置 | 13 | 1 | 0 | 0 | 0 |
| CHAT · 消息、输入与行动 | 17 | 0 | 0 | 0 | 1 |
| TRACE · 诊断与导出 | 6 | 1 | 1 | 0 | 1 |
| SHEETS · 业务任务与表单面板 | 18 | 8 | 0 | 0 | 0 |
| PROTOCOL · 写作配置与历史协议边界 | 29 | 4 | 0 | 0 | 0 |
| COMMON · 共用工具与构建 | 6 | 0 | 0 | 0 | 0 |
| 合计 | 651 | 145 | 73 | 20 | 15 |

**优先复核的调用点。** 发现 `.readDatabase(` 3 处文件、`.commitDatabase(` 2 处文件。按 `database/db/bridge` 命名的读与提交各有 18、16 个文件。`storage.commit(` 命中 `host.mjs`、`controller.mjs`、`global-preferences.mjs`、`chat-archive-book.mjs`。这些入口有原始提交、包装和跨范围职责，先按业务场景查调用者。

同时出现 DOM 和表访问线索的 15 个文件如下。`document` 等普通变量也会命中，须先检查职责再决定迁移。

`chapter-library.js`、`engine/atlas-transfer-ui.mjs`、`engine/chat-archive-book.mjs`、`engine/host.mjs`、`engine/journey-status.mjs`、`engine/preference-audit.mjs`、`engine/review-form-document.mjs`、`engine/ui.mjs`、`extension-host.mjs`、`extension-preferences-ui.mjs`、`index.js`、`journey-mail-source.js`、`status/folio-reader.js`、`tables/form-ui.js`、`tables/panel.js`。

## 7　回归结论

- 36 个相邻测试文件 428 项全过，存档书单独 31 项全过，合计 37 个文件 459 项。模块索引通过。字段检查覆盖 225 张表、3,407 个字段，人物档案 110 字段，三组双档案样本通过。
- **现有两项反例仍以失败退出。** `atlas-check.mjs` 报 `ATLAS_INDEX_DIVERGENCE`。`watchlist-check.mjs` 报 `WATCHLIST_DRAFT_DROPPED`，勾选关注后点“完成”再切互动会丢草稿，先明确保存则保留。
- 新脚本中有些断言明确要求复现旧问题。其运行成功只表示基线可重复。正式修复时需先保留旧版对照，再用修正后的预期验收产品。
- 未跑全库发布门禁、真实酒馆、外部模型、Android、跨设备、持久化断电及真实传输量测试。未修改产品、前端资产或预设。
