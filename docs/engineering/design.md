# 缇斯亚设计依据

## 回复后的内存与扩展开关

回复、归档和下一轮预热曾在同一段时间争用内存。移动端优先完成本轮，取消推测性预热，缩短空闲工作线程的留存。只有能核对原生消息、归属、版本与存储令牌的结果才可复用。历史版本、显式导出与归档仍由原事务管理。性能记录最多留 15 个节点，只存固定阶段、开关与数字，记录丢失不能影响结算。

模板登记、来源启停、更新去向、界面位置各有职责。模板页聚合这些设置，沿用现有表及事务，保存后回读。导入仅登记，明确开启时才会使用来源。选择辅助合批不自动提高频率，信箱和手机仍有各自的授权与收发规则。新档的内置入口默认开启并收入旅程，已有手选值保留。开关控制是否参与，实际有无可写内容仍取决于来源、概率、待回消息和权限。详见[验证与接续](handoff.md)。

### 创世、叙事与候选归属

- 创世材料与可引用名单分开。选择图鉴人物可让前史指向该人，世界和规则只提供材料。同行、主控的委托身份独立，引用人物不授予修改原档的权限。
- 输出预算覆盖整次交付，正文区间只针对正文。读者的篇幅按阅读器计数。半托管可延续日常互动，用户的沉默、拒绝与关键选择仍需尊重。保留完整候选供复核，避免按字数截掉末尾归档。
- 普通重骰允许从截断的候选另写，采用时仍核新回复完整性。信件按同一候选的投递信息在确认后入箱。章节按聊天和所选候选阅读，公开展示不会直接结算。用[两档实测](host-retest.md#本轮创世与公开扩展)核对。

[创世写卡台与 68 项核验](genesis.md) · [角色初始化、正式档案与外形授权](actor-opening.md) · [种族体型、十一层小人、统一装备、像素部件和多层地图](pixel-media.md) · [先行版 3c5e58d](https://github.com/Tisyaofgit/tisya-tavern/commit/3c5e58d2e43c752723c45fd9458f51e1057bae26)

本页保留已实现能力的设计目的、归属及回归要求。工作进度见[当前待办](backlog.md)，现行接线以产品分支源码为准。专项回执与原始证据按 Git 固定提交定位。

| 区域 | 为什么这样设计 | 已确立的约束与验证入口 |
| --- | --- | --- |
| 人物同档与工坊舞台 | 换主控不应改变角色结构，提及、关注和实际出场是三件事。编号把人物与已有装备、账目、技能、事件和日常联系起来。 | 主控、关注另计，互动最多三人。提及先看可见材料，五次仍为简介。试排与发送分开。工坊开关默认关闭，只读当前世界、会话和分支的已保存版本。见[资料对照与复现](dossier-routing.md)。 |
| 固定栏目与故事宏 | 选题留在来源内。先排必出，再按相对权重抽选。输入保留宏，只展开已选栏目和当前来源的可用称呼。历史、资料、正文、手机私聊不参与改名。 | [7c379d3](https://github.com/Tisyaofgit/tisya-tavern/commit/7c379d33e1a35ab68b94dfaad859ad9299b0e317) · [全文、配额与边界](extension-topics-review.md)。三个区块共用 engine/extension-topics.mjs，来源编辑器 extension-topic-editor.js，合批按源授权、逐号核对。 |
| 论坛和弹幕取材与保存 | 每轮正文默认供启用组阅读，各组发言仍受身份、发言时间和知情范围限制。高维全知能讨论正文中的心声与幕后。 | 2026-12-24 按定稿发布 [c8f5d9e](https://github.com/Tisyaofgit/tisya-tavern/commit/c8f5d9ef3531bbdf573930c8aba9f65777047b64)。随正文沿用同次创作，辅 API 只提供一次本轮正文，旧勾选作补充。共享请求要按组约束发言。确认待归档楼层时，保留同一上下文中已经保存的来源设置，其他手工修改维持原校验。归档前保存曾在确认后丢失，修后新消息、再次归档和冷重读均保留。关联回归 267 项通过，另核首轮、19 段零勾选与最终请求。 |
| 高级重投与文风方案 | 只交要替换的文字，保留未选部分与原候选。用户可选择把本次要求延续到下轮或另一故事。 | 2026-12-24 按第二版定稿发布 [ddc572c](https://github.com/Tisyaofgit/tisya-tavern/commit/ddc572c7e00b2d945b7cc93d9a22a5f04e700f64)。保留创作与交付骨架，校稿核偏好证据、修改方向和上下文。按段或扩展取原文位置，缺号、越界、仍命中禁词等拒收。成功后按勾选记住本篇词句和风格标签。命名方案保存在 Matrix，显式复制已确认的文风设置，其他自定义文字另选。相关回归 310 项与构建通过，见 `tests/revision.test.js`、`tests/turn-review-host.test.js`、`tests/matrix-preference-editor.test.js`。本轮两次发布均未做全库、真实宿主、外部模型或 Android 验收。 |
| 世界工坊 | 六栏导航中的独立入口。首页不枚举对象，地图、角色和经营按点击加载。资源库仍管媒体文件，声画合成与朗读已暂停。 | [8981f6f](https://github.com/Tisyaofgit/tisya-tavern/commit/8981f6f4338f53fe8db48e860610b5df1532f0ab) 的[分包构建](https://github.com/Tisyaofgit/tisya-tavern/blob/8981f6f4338f53fe8db48e860610b5df1532f0ab/tools/build-workshop.mjs)、[界面](https://github.com/Tisyaofgit/tisya-tavern/blob/8981f6f4338f53fe8db48e860610b5df1532f0ab/engine/world-workshop.mjs)与[存档](https://github.com/Tisyaofgit/tisya-tavern/blob/8981f6f4338f53fe8db48e860610b5df1532f0ab/engine/workshop-store.mjs)分开。Matrix 按图层、成员和经营局面提交，冲突保留编辑。 |
| 角色开局与像素地图 | 允许本地创世、装点、分层进入和手调角色。草稿、采用、保存、登记主控分别操作。 | [主控登记](https://github.com/Tisyaofgit/tisya-tavern/blob/8981f6f4338f53fe8db48e860610b5df1532f0ab/engine/atelier/enroll.mjs)复用身份服务，只有用户预览确认的公开文本进入新档。工坊表不进提示词。经营街区共用人物和钱物结算，布局单独保存。 |
| 工坊回归 | Linux TauriTavern 2.5.1 离线隔离聊天，320、375、920 像素布局。新建存档首次保存十行，经营再写两行。语料、角色名和临时资料均不进诊断。 | [测试](https://github.com/Tisyaofgit/tisya-tavern/blob/8981f6f4338f53fe8db48e860610b5df1532f0ab/tests/workshop-runtime.test.js)。构建校验与相关 282 项通过，首轮原图鉴配音跳转断言已按延期更新并保留独立编辑器同名定位检查。Android 与全库未验收，REV-01 两项仍复现。 |
| 世界行动 | [共用结算](https://github.com/Tisyaofgit/tisya-tavern/blob/238e2c024eb2bd98f6643f5e7b8a50e707def21e/engine/world-mechanics.mjs)登记三类资源、可选耗时、条件、概率、结果与后续触发。[适配](https://github.com/Tisyaofgit/tisya-tavern/blob/238e2c024eb2bd98f6643f5e7b8a50e707def21e/engine/atelier/harbor.mjs)把结果与经营状态一起保存。 | [标签来源](https://github.com/Tisyaofgit/tisya-tavern/blob/238e2c024eb2bd98f6643f5e7b8a50e707def21e/engine/workshop-tags.mjs)只取允许展示的角色字段。[账本](https://github.com/Tisyaofgit/tisya-tavern/blob/238e2c024eb2bd98f6643f5e7b8a50e707def21e/engine/atelier/ledger.js)共用钱包，撤回同时恢复随机序列。 |
| 资料层审阅 | [世界与舞台](world-scene-objects.md)先交代舞台和限制，再按编号组织人物、地点、事件、物件与下一步。[本地预览](https://github.com/Tisyaofgit/tisya-tavern/blob/238e2c024eb2bd98f6643f5e7b8a50e707def21e/engine/atelier/stage.mjs)不改实际请求。 | 正式正文仍需核知情、旧事、分支、字段权限、上下文预算并确认文案。 |
| 行动回归 | [238e2c0](https://github.com/Tisyaofgit/tisya-tavern/commit/238e2c024eb2bd98f6643f5e7b8a50e707def21e) 的 [16 项专项](https://github.com/Tisyaofgit/tisya-tavern/blob/238e2c024eb2bd98f6643f5e7b8a50e707def21e/tests/workshop-flows.test.js)涵盖支付失败、撤回、时间、标签、独立抽取、存储重排和权限。 | Linux TauriTavern 2.5.1 的离线聊天实测覆盖两套世界规则、存档重开、预览和 320/375 像素面板。未测试 Android 或实发模型。 |
| 世界歌单与配音 | 当前存档使用原有字段绑定，只存稳定引用。用户手动点歌优先，语音和音效独立于背景音乐。 | [声音选择](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/world-sound.mjs)汇总资源库、个人歌单引用和当前世界包。由[正文演出](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/worldline-story.mjs)为最新可见回复选曲，避免不同段落的异步加载顺序改变结果。先看钉选与字段条件，再看人物、地点与默认曲。场景按标题地点和区块标题识别。只有结构化地点允许根据可识别的子地点后缀继承唯一上级曲目，优先精确匹配，正文不参与猜测。人物按署名与唯一别名匹配。无世界包时，声音和配置页只读 Matrix 投影中的当前世界配置记录，复用前核对会话、原生消息和持久层版本，保存仍完整校验。自动切歌默认关，启用后已绑定的在线曲目可能请求平台音源和歌词。手动暂停后仍优先，交还剧情时重新匹配。切换聊天保留点播，清理上一档的环境声和短音。[回归](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/tests/world-sound.test.js) |
| 世界管理的身份页 | 身份、心愿、人物绑定、资料书与呈现设置共用原生身份和表单草稿，单列与双列共享一次保存。港灯和[星轨](https://github.com/Tisyaofgit/tisya-tavern/blob/resources/assets/world-panel/manage/identity-sky.svg)只作装饰。 | [管理样式](https://github.com/Tisyaofgit/tisya-tavern/blob/97f445fe95d1318f50d959f33f3d6997864cd344/engine/management-style.mjs)命中挂载点本身，身份页整页滚动，底栏只有一组操作。页头跟随草稿，区分当前、编辑及待切换。心愿折叠按条目恢复，统一报告只读高度与宽度溢出和展开数。旧版在 360 × 800 下以 800 像素容器裁切 1626 像素内容。[生产路由回归](https://github.com/Tisyaofgit/tisya-tavern/blob/97f445fe95d1318f50d959f33f3d6997864cd344/tests/shell-identity.test.js)覆盖取消与保存、原文折叠及输入焦点。TauriTavern 2.5.1 隔离桌面宿主用合成身份实测新建、切换、取消、保存、重启，320、360、390、768、900 五档容器宽度均能操作心愿、手机世界、助手与呈现设置。宽屏双列按控件位置验收，长栏到底时短栏末尾可在视口上方。关联 169 项和构建通过。未跑全库、Android 或外部模型。 |
| 世界管理与音乐 | 使用同一个控制器保持跨聊天连续播放。心愿可折叠，资源库筛选和列表共用原始登记。 | [管理页](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/world-drawer.mjs)与[播放器](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/music-player.mjs)共享歌单设置。联网搜歌由用户操作触发，外部服务只接收查询词或曲目标识，切歌成功后才停原曲。点击歌名立即点播，＋ 仅收藏进歌单。QQ 音乐可通过 VKeys 按歌曲编号查询平台试听，同一录音按平台起点换算歌词时钟。支持 MP3 分段解码的宿主先缓冲再起播。Open Audio 与 Audius 提供外部收听入口。[回归](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/tests/music-player.test.js) |
| 世界图鉴 | 有档案就可见，无图、无人物、索引未涵盖的正式记录都能翻阅。 | [分卷投影](https://github.com/Tisyaofgit/tisya-tavern/commit/245ab5dbdffa13bf944786cebfbdf54d4801ff89)按读者视角筛选再建目录与关系。线索只呈现已展示及已经揭示的内容，未公开行和内部推进条件不得出现在检索、查档、字段历史、反向引用及全局复制。保留作者视角。 |
| 章节与扩展位置 | 世界总览可直达最新章。世界的章节按当前聊天已选的助手回复编目。行动选择只留在原聊天。 | [章节与回放](https://github.com/Tisyaofgit/tisya-tavern/commit/e1ef2ab2f5e1ef41b2fa6c4c06da8ed46674c768)共用原楼层和权限校验，按主帖、楼层直播间、剧目与信件组织。仅在打开时建立索引，切档、换候选、权限改变时重新核对。正文可调字号与纸色，历史手机仅显示可核对的当时记录。本轮扩展默认收入旅程，也能放到心声下方。 |
| 扩展阅读与信箱 | 同一种扩展的多个来源共用一个面板位置。关闭收寄保留旧信和礼物。 | [实现与回归](https://github.com/Tisyaofgit/tisya-tavern/commit/753f9d15262131cbad2389616ce60b88a94ff740) 按登记类型、整合包面板和实际字段去重。无正文标记时只取已采纳当轮的来源指针，历史与现行权限均需满足。信箱沿用当前聊天与主控的偏好，隐藏信箱或小剧场仍暂停对应生成。 |
| 世界面板与来源 | 先保存写法，再随正文积累选材。用户无需为一个空聊天预造世界。 | `world-navigation.mjs` 组织目录，`world-drawer.mjs` 按需挂载。接入和初次对账完成后再读，聊天归属变化即清草稿。`extension-world.mjs` 只取唯一世界身份，`extension-sources.mjs` 首次保存合并写入，历史投影和生成共用世界判定。多世界不猜测，不自动写出原生书。论坛和弹幕的本轮正文按上方取材规则处理。 |
| [叙事归档与长篇设计](craft-pool-review.md) | 一件事能推进多条线。谜底已明时，意象仍能生长，旧梗还可以有后继。 | 复用正式事件、线索表和字段来源，在场外规划时投影全池。实际时间与当轮纲要节点分别核对。兑现及失效要有证据，保留历史。正文只承接短纲。旧档手工差异先于扩展登记重放。[正文时地与表单](craft-forms.md)只取本支末轮已采纳的四栏标题，缺证省略，用户跳时优先。投影归并末尾句号，原记录不改。回归见 `tests/story-index.test.js`。 |
| [场外设计](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/craft-review.md) | 时间节点可以很难改变，人物回应、情绪取舍与玩家选择留白。创作计划与实际落笔分开。 | 在同一规划请求先设计、再组织未来、压缩短纲要。只有已确认轮次写进度。按来源、版本与分支校对，允许补填反馈。关闭后原规划消息保持一致。回归见产品 tests/companion.test.js。 |
| [酒馆模拟宿主回归](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/craft-evidence.md) | 每个窗口都有独立的宿主状态与大份 Matrix 数据。所有场景共用一个进程时，窗口关闭后仍可能保留数据。 | 共用模拟宿主，按功能分文件隔离进程。全库与非手机回归最多并发两个测试文件，全库为大型手机场景提供 3072 MiB 老生代上限，专项执行 `node --test --test-concurrency=2 tests/shell*.test.js`。保留场景、原始断言和超时。 |
| Matrix 与稳定身份 | 创建、修订、冷重开、分支和重骰应指向同一个业务事实。模型提供变化，人和程序掌握归属与采用。 | 复用 `engine/runtime.mjs`、`engine/idb-framework.mjs` 和 `tables/foundation/engine.js` 的准备、接纳、应用链。稳定 ID、作用域和字段状态决定既有对象，CAS、回执与增量投影保证写入可恢复。实物新增时，已有持有行与流转记录互指且同一实例对当前范围可见才报重复，不能按名字合并。测试覆盖同批前向引用、重放、已有档案修订和重骰。 |
| 基点、原点、世界线与在场 | 可复用人物与开局时刻的事实可以共享，同名角色和不同故事的在场、成长及记忆保持各自归属。 | `engine/identity.mjs`、`engine/worldline-openings.mjs`、`engine/worldline-story.mjs`。保留使用既有主控与新建可编辑档案两条入口，存在和出场分开定义，角色改名不改引用。打开世界配置、同批人物档案、重新绑定与当前请求联验。 |
| 身份编辑与原生身份 | 同一页写后回读，建立角色绑定并刷新候选。新建和切换分别执行，原生管理可操作。 | [基点书与用户身份写后确认](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/identity-effort-review.md)，不得放松已有条目冲突核验。同一槽位由别处恢复时，只接受绑定、版本、原档和其余身份均可核实的完成通知。 |
| 段号与旧楼展示 | 一份已接纳的正文供同轮多个字段使用。样式、显示权限和动效随当前上下文生效。 | [普通回合指引与定位](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/archive-quote-review.md)。原档保留，显示缓存可以清理。图鉴索引和发送资料不预先展开引用。 |
| 回复时的工作区与绘制 | 大工作区签名和资料计算可移到独立线程。未绑定资源的正文无需逐段读库，有绑定时同一篇共享一次快照。 | [工作区与回包实测](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/workspace-async.md)。线程只收计算副本，宿主维持事务、版本和聊天归属校验。切档或重绘即淘汰旧结果。[快速切换候选](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/test-failure-audit.md)时，图鉴核对消息来源，小手机合并尚未开始的自动同步，读取结束后按需再读最后选择。当前读取失败仍报告。[同一笔提交的复用范围](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/send-reuse.md#回复显示与工作区复用修复)要求令牌与输入均匹配。只读状态各自独立，历史和写入保留完整日志。 |
| 点击回复与接续 | 已确认归档可反复引用同一段，读取时按消息核验版本。普通文本连接符不应阻塞整段接续。 | [边界回归](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/history-ampersand.md)、[回复按钮耗时与回归](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/reply-click-performance.md)和[发送阶段复用](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/send-reuse.md)。复用限于同一次投影或已核验的当前请求。编辑、切档、重骰和提交后重新核对。[核对目录与后台预检](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/send-reuse.md#核对目录与后台预检修复)保留逐行可见性检查，禁止逐行重建全库索引。已核验的存档头、当前消息和绑定同时匹配才可复用同一快照。 |
| 来源视角和成员 | 让不同世界复用论坛、弹幕和小剧场写法，允许玩家与读者等成员混选。 | [4e95fa1](https://github.com/Tisyaofgit/tisya-tavern/commit/4e95fa159949314e410fdd1140c3a41344993503) [内置 24 套](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/extension-sources.md)。世界包以 `realm` 和 `members` 记录视角和成员，选用后沿用观众身份或小剧场方向字段。读取列表只取书名，按需载入一本。权限、取材和角色范围分别设置。 |
| 扩展来源 | 让同一世界的不同观众、讨论区和小剧场方向可重复选择，切换时保留原方案。 | [4d694de](https://github.com/Tisyaofgit/tisya-tavern/commit/4d694de87704f13fabbfe5645743645c4b917a3b) [模板与应用](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/extension-sources.md)分开。复制、导入和另存不会带走材料与授权。小剧场复用单一方向，论坛和弹幕同轮分别计数。 |
| 扩展身份核对 | 播放期间与消息展示时及时发现换人换世界，同时避免复制无关故事。 | 统一读取当前故事的三个标识，保持聊天沿用来源的优先级。无身份缓存，暂停后无逐帧任务，关闭释放订阅。[验证](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/audience-performance.md) |
| 论坛转发与弹幕回放 | 追帖与评论按讨论分别保存。刷屏和直播间共用时间，不将回看变成一次新回合。 | [996a99f · 授权和验证](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/audience-replay.md) 检查来源和目标两次可读范围。时间、段落只用已有定位证据。切换读者、楼层或候选后撤去旧内容。 |
| 论坛发言署名 | 角色更换不改变旧发言。匿名仅限本条，评论、回复、引用与转发只读取原楼保存的署名。 | [a8eb54d](https://github.com/Tisyaofgit/tisya-tavern/commit/a8eb54d0fa11691364c5d6277fbdfcdb91bd4624) · `X_FORUM_INTERACTIONS` 使用程序专用表和统一事务。匿名行只存匿名状态、正文和业务引用，不写个人姓名、身份编号或头像。校验原消息、候选、分支、范围、楼层和当前身份。诊断只给计数、状态和固定码。见 [FORUM-02](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/forum-danmaku-draft.md)。 |
| 默认推理强度 | 自动是有效选择。旧版低档一次迁移，之后尊重用户选择。 | [参数原文、迁移与冷启动](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/identity-effort-review.md)，不以自动档触发重复覆盖。 |
| 提示词与动态来源 | 创作配置需要真正影响当轮生成，角色和世界书则提供可追溯事实。单次落位避免卡片、预设和历史在后段夺回已经确定的人称或作用域。 | `presets/Tisya-Matrix.json`、`engine/config.mjs`、`engine/native-preset-layers.mjs`、`engine/native-source-layers.mjs`、`engine/template-dream-sources.mjs`。保护原文与原生工具形态，核最终请求里的角色、顺序、来源、文字与作用域。兼容已发布预设迁移并保留用户编辑。 |
| 可见回复与交付 | 让本轮创作、叙事授权和可见回复的边界在开头与末条一致。格式选择不授予额外心理描写权限。 | [首尾与引用核验](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/prompt-reference-audit.md)。用户末条使用[11 月 18 日原文](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/long-world-delivery.md)，按实际根名一次交付。附加材料放在提交、准备和用户末条之前，保留自写项。流式等待、原文完整性、阅读解析和表单确认分别记证。 [缺头与断流回放](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/nov18-output-trial.md) 只展示可核的连续编号与原文。保留失败状态，禁止据此生成行动、采纳表单或补写缺段。 |
| 故事正文与三类机器记录 | 可读回复是创作交付，结构化变化用于核验和归档，偏好提议由用户确认。明确三者的归属可以保留失败正文并精准修复单个问题。 | `engine/reply.mjs`、`engine/reply-form-ownership.mjs`、`engine/turn-review.mjs`、`reader-core.js`。正文显示、`cells`、`archive`、`proposals` 和原生 MVU 对应实际消费者。Task 内字面标签原样保留，业务块重复或越权按现行协议处理。 |
| 长篇记忆和人物知情 | 历史、原文、当前事实、人物所知与展示索引各有用途，才能复现证据并让不同人物保留真实的信息差。 | `engine/history-layers.mjs`、`engine/narrative-recall.mjs`、`engine/archive.mjs`、`engine/character-knowledge.mjs`、`engine/chat-archive-book.mjs`。检查段号、直接原文、分支、权限和认知阶段。三合一 YAML 和对象版本复用同源读写链，索引可重建。字段级细化与图鉴读址见 ARC-01、ARC-02。 |
| 场外推进 | 故事时间推动场外角色，阈值形成待确认的行动或事务。这样能保留世界主动性和当前玩家的叙事自主权。 | `engine/offstage-life.mjs` 与 `engine/journey-status.mjs`。合法时窗、对象规则、在场与玩家排除、归档和回退共用状态源。基线验证场外推送和认知结算。命途标签增量接入的缺口仍列于 FATE-01。 |
| 新增与修订 | 新增标题仅用小写表 ID，记录号由事务分配。裸表标题按表内出现次序区分，已有编号精确匹配授权记录。同批同名人物分别建档，仅明确引用才能选定其中一个。 | [标题、引用和回放](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/form-id-review.md) |
| 私人响应 | 仅当前会话选择的主请求可读。按接收字节暂存，普通报告只给出固定状态和计数，私人查看与导出由用户单独触发。 | [传输与异常验收](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/form-id-review.md) |
| 表头与转发回包 | 标题后抄了中文表名与整份回复缺头要分开处理。前者可逐组核对，后者不能从尾部猜回正文。 | [复验记录](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/form-caption.md) 只在显式转换中按权限、分区和完整标签去掉重复表名。未知编号、标题值和证据原样保留。HTTP 200 和 STOP 仍需核对实际可见正文。 |
| 场景时钟只读行 | 时间锚点决定时间分量。直接写入时段会产生两份相互冲突的时间，静默忽略也会让用户无法核对。 | [核对页](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/review-clock.md) 只为目录已确认的场景只读时间分量提供逐行修正。显式处理草稿后保留原消息和其余字段，重新走原校验。旧按钮失效，错误坐标与整组编号冲突继续拦截。 |
| 表单单值引用 | 在场记录按场景和人物选定，认知修正指向已有认知。只在这两个字段接受当前可见目标表的完整短编号，编号与同名记录冲突时报重名。 | 修改已有在场记录时，离场事件未填过且没有名称为“无”的事件，重复填写“无”跳过该字段及其证据。清除仍用明确清空标记。参见 `tests/visible-form-references.test.js` 和完整检查中的 `database.formReferences`。 |
| 单位与精简表单 | 模型填写业务字段和证据，程序解析表示、管理单位及验证引用。历法、叙事时间与客观换算分别表达，避免补造数值。 | `tables/foundation/`、`engine/materials.mjs` 和 `tests/common-unit-registration.test.js`。零、未知、叙事描述、定量、历法单位及可换算单位可区分。世界级同名单位可覆盖全局，历史记录保留原编解码。 |
| 偏好和标签 | 全局口味、故事覆盖、对象偏好和软硬边界服务不同决定。明确证据和确认状态可以避免模型的提议反写成用户意愿。 | `engine/preferences.mjs`、`engine/preference-editor.mjs`、`engine/main-proposals.mjs`、`engine/tag-system.mjs`。主回复首次提炼，主动打回才走专项重绘。现有条件求值器提供作用域与失效边界。偏好保存沿 Matrix，并保留草稿、搜索和未保存保护。核验入口见 `engine/turn-review-ui.mjs`，偏好审阅见 `engine/preference-audit.mjs`，召回见 `engine/narrative-recall.mjs` 和 `engine/recall-ranking.mjs`。 |
| 世界整合包、世界书与扩展 | 世界规则、媒体和面板可以作为具名包复用，安装、切换、停用和卸载可审查。显式注册保留作用域、依赖和来源。 | `engine/worldline-package.mjs`、`engine/worldline-registries.mjs`、`engine/worldline-worldbook.mjs`、`engine/workshop-pack.mjs`。预检、引用、授权、依赖顺序、启停与失败保持闭环。删包撤销派生贡献，剧情记录仍由其既有业务所有者掌管。 |
| 人物状态栏 | 世界 → 状态栏管理各怀心事、命途与自建表，旅程 → 命途保留人物档案。可对主控、关注范围及逐人设定，通用只带空方案。 | 按需打开 `status/view.js` 与 `status/folio-reader.js`。`engine/heart-store.mjs` 按可见档案读取，世界草稿一次保存，借用关系轴时核方向、唯一性和 0–100 量程。见[卷一](#回头路)和[卷二](#书中人)。 |
| 世界面板、设置、旅程 | 世界配置需要聚合入口，游玩者在消息附近需要可扫读的当前状态和详情。一个职责一个入口，比叠放多个完整设置壳便于操作与维护。 | `engine/worldline-ui.mjs`、`engine/ui.mjs`、`engine/journey-status.mjs`、`engine/journey-orbs.mjs`。世界面板处理附加、身份和资源，旅程处理状态、角色、持有、关系与时间线。原生抽屉用宿主结构，浮层置于顶层且只有一个活动实例，窄屏检查选中状态、长字段和卸载。 |
| [楼层旅程与星坠](journey-stars.md) | 收起时角色封面随月坠摆动，展开后各页各有一颗星。地点和世界属于本层，消息署名只代表说话人。 | 首排入口的位置不随内容变化。扩展空时保留去向说明。次排保留次序，沿用原信箱开关。页面状态恢复服从当前授权和有效来源，旧请求不得覆盖切换后的内容。 |
| 命途和秘技视觉 | 命途原页的层级和素材是用户确认的视觉来源，复用原互动及目录可让后续各卷保持一致。秘技碎镜负责技能视角，命途负责角色与状态。 | `assets/fate/index.html`、`engine/fate-atlas.mjs`、`engine/fate-effects.mjs`。已核原页和独立原型。固定角色切换、七卷、琉璃罗盘、状态、资源和档案顺序。保留碎镜技能条与成长关系的设计目的，正式数据与进度由 Matrix 供给。生产挂载、经验结算和临界槽位规则见 FATE 待办。 |
| 主题、声音、媒体和显示性能 | 长聊天和大图库应快速进入，展开、编辑、播放时才读取需要的资源。主题与世界内容有不同的作用域，资料生命周期清晰可回退。 | `engine/theme-pack.mjs`、`media-atlas.js`、`engine/worldline-workspace.mjs` 和 `message-cache.js`。声明式日夜色、字体和效果使用原保存链。媒体元数据与 Blob 分开，按需音频、分批卡片、库版本迁移和缓存失效单测。保留同身份媒体字节与完整物品详情。 |
| 主回复边界和上轮正文 | 同一回复可在生成、分流、宿主清理和渲染时出现不同缺口。区分证据后才能决定是否有可靠正文可读。 | [回执及接续](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/reply-receipt.md)只核对当前候选的连续正文，阅读和接续共用证据，原消息与正式采纳独立。美化、表单收稿与接续可能在不同步骤失败。接续[按出错步骤给出提示](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/history-continuation.md)，仅传递固定原因码和已核对的数字位置，下一次成功即清掉上次原因。原消息、诊断与发送正文分开。归档、原文和前后轮次以[五个固定标题](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/memory-injection-markers.md)区分，缺项整段省略。原文中与标题相同的独立行仅在注入时转义。任务说明中的标签示例以收稿确认的直属区块为准，继续核对正文的显示安全与连续编号。只读段号可含缩进、全角数字或中英文分隔符，时间、小数、代码和原始存档不改。[首尾沿革](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/preset-history.md)单独保留。尾部缺失仅展示已通过校验的正文，原始回执与表单采纳仍按源消息判断。段间独立横线保留在来源范围内，不另计段号。 |
| 原生宿主与失败可见 | 缓存、原生 WebView、模型连接和插件处于不同运行边界。首错、请求及回执可查，才能判断回复为何缺失并正确恢复。 | `index.js`、`engine/host.mjs`、`inspection-report.js`。记录具体失败阶段和影响，隔离私人原文与统一诊断。查实际已加载生成物、初次安装和重开各自状态。仅在明示任务范围内操作存档与用户数据。 |

## 正文中的方头括号标题

2026-12-26 · READ-07 · [先行版 d47bb87](https://github.com/Tisyaofgit/tisya-tavern/commit/d47bb87693c1740a27acb42b0ef3324fee0c5b5a)

带段号的普通标题与登记区块共用方头括号。在 db6a9a8，首个普通标题触发 `STORY_BLOCK_UNKNOWN`，楼层退成一整块带段号的纯文本，长按复制也带出了段号。显示时遇到未登记的名称或动效，该段按普通正文保留括号、文字和内层序号，其他区块独立显示。复制沿用正文分段，局部重骰仍比对带段号的原文。诊断只导出两种固定码和计数。提示词、严格校验、原档和引用位置均保持原样。

310 项定向测试、构建与模块索引通过。Linux TauriTavern 2.5.1 在隔离聊天重开十段样例，三个普通标题、连续段位与内层序号均正确，消息原文不变。Chromium 模拟宿主在 320、390、1280 像素下核对聊天和独立阅读器的日夜主题，均无横向溢出。未跑全库、模型和 Android。下次在真机复核长按、换候选与回读。

## 角色能力与自主行动

[角色注册与读取](actor-registry.md)按世界声明语义，按稳定角色位保存变化。一个定义允许不同初值，读到的是当前时点生效的值。读取不消耗资源，冷却和临时状态按经营时钟计算。完成技能前不发放收益，相同事件不能重复扣费。已有账本和招式保留原归属。

居民从自己的待办、可用技能和可达场所选择活动。需要、能力、机会缺一时保留未解决的意愿。打开界面不推进时间，自动活动不产生主控选择、正式档案结论或经营班次。正式角色的公开四极和标签只在本次决策中读取，不能把别人的条件或偏好拿来解锁。

## 时序、条件与资料选择

[世界时序与结算](timeline.md)记录生产、对练和上下文取材的共用接口。任何新玩法先说明谁掌管时钟、事件在哪一刻能读到哪些事实、谁负责写入账本。做工途中发生的事不能预支工资，没来得及出手的角色保留体力，未授权的资料不参与匹配。按真实时点和阶段执行，能力匹配只在允许的范围内决定偏好。

新增系统沿用 Matrix 原记录与回执。世界日历、工坊经营和对练分别持有自己的进度，统一顺序和判定。当前没有把三者的时间自动折算，也没有扩大资料层或新增模型请求。主要回归在 [tests/timeline.test.js](https://github.com/Tisyaofgit/tisya-tavern/blob/a2a398f4868ea2a4dad498511ff38c07a4f61072/tests/timeline.test.js)。

## 论坛、弹幕和小剧场共用标签

[三稿与六段全文](audience-tags-review.md)已在先行版 [fa3d0d0](https://github.com/Tisyaofgit/tisya-tavern/commit/fa3d0d00d7792d376d155fac9a9b6683a0da29c6) 接入。题材按份排期，口味在本组按权重不重复抽取，剧场再按幕分配。模板、勾选与本轮投影各有归属。使用同一个词，讨论楼写回复，弹幕写短句，剧场写叙事。没选的库文和示例不随消息发送，零份数不补跑。局内人物是否能接收、发言者知道什么、用户能否回看是三项独立选择。普通来源包不转移新口味、局外确认或接收权限。

首发准备与扩展页共用当前聊天的接入任务。默认来源若仍在安装，第一份请求要等它提交后再读，以免首读和复核分属两个版本。继续逐项复核场外要求，真实编辑、切换聊天与停止生成均不可沿用旧准备。

## 手机与叙事的归属

[手机消息](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/engine/phone-workspace.mjs)只认手机会话里的一条短信。随正文交在 extra 的 handset 内，合批与独立回信沿用各自原有骨架。公开阅读先移除私信信封，原始楼层保留交付，随正文的回信在该轮确认后进入手机。最新正文下方的金线作桌面，通讯设备在金线左端贴线平放，只露水平侧边，右边保留原来的挂饰。只按可见的世界名和年代选手机、信笺、水晶或终端，图库里可手动指定。未读只记每个会话最新消息的位置，点设备或「扩展 → 手机消息」打开实际会话。读完一人不清别人的提醒，旧视图不能清掉后到的新信。无未读时进入小手机桌面。短信输入、表情、发送、停止、重试和回到最新都在屏幕里。点「＋」可拍一拍、选更新项、延后发送、补记和撤回。

[画风与媒体](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/phone-media-ui.js)沿用生活手机画风、可用背景和统一媒体库。图库按当前聊天与手机身份保存，单人背景和头像再按应用及联系人区分。新图保留在本机，手机只写引用。每次打开只取此人有权查看的相册原件。通用表情对这部手机的所有角色可用，专用表情可另行共享。缇斯亚在有待回短信时只收到该发信人的可用名称和描述。酒馆 TTS 只在点语音时使用，文字可单独展开。拍一拍只填草稿，转账记录只展示，均不触发请求或结算。检查入口为统一报告的 phoneDesk.multimedia，回归覆盖 [手机显示](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/tests/phone-multimedia.test.js)、[发送权限](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/tests/companion.test.js)和[宿主接线](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/tests/shell-phone.test.js)。

规划底稿只写当前手机所属的 Matrix 私人区域，保留章节、分拍、伏笔、人物和局势。场外时间窗产生的活动可按需进入规划请求。计划不能成为正史依据。除非明确开启，只在作者面板里阅读。开启后也仅将当前生效的可见机会带给下一拍，主控始终可以改道。

[先行版手机](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/phone-workspace.md)沿用归档系统按表名、人物序号和字段序号定位的方式。手机专表只用自身的数据与提交版本，叙事段号、正文归档、事件及账务不承担手机初始化。主控和同名人物按各自的档案与卡片来源辨认。已有联系方式与人工留空优先。

[共用骨架](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/mode-skeleton.md)保留创作人格、校准、创作引导、交付骨架和末条。手动[手机回合](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/phone-sms-archive.md)把锚点放在资料中，extra 放消息、应用、扩展和可选吐槽，archive 放手机纪要与联络空项。单次请求共用材料，附加内容只在手机内展示。批量[辅助填表](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/phone-injection.md)独立使用同一辅助连接。[随正文、合批与场外规划](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/companion.md)以正式核对保存作为计轮边界。合批和规划各有独立周期，0 为手动。主楼层成功保存后释放写入队列，辅助失败只暂停相应通道。小剧场会同时检查扩展配置和世界线专用指令，禁止分批后重复要求正文生成。

[手机消息归档](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/engine/phone-archive-ui.mjs)在「表单与归档 → 归档」中按需展开。私聊原文沿用 X_PHONE_DESK 的会话分页，收发完成就能查。未送达、已撤回及来源失效的消息不进入归档视图。阅读归档不清除未读，也不请求模型。正文事件和公开扩展不收录私聊。

同一故事、身份、应用、联系人只回忆最近三份生效纪要。独立回信的纪要随之后的正式归档生效，随正文或合批交付的纪要按来源轮核对。只检查、归档失败与回退都不能提前启用。页头只存消息位置。联络资料单独核对并只补勾选的空项，旧版独立回信的未核纪要仍可在归档内核对。统一检查的 phoneDesk.smsArchive 只统计数量与固定错误码。回归覆盖[正式归档和回退](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/tests/turn-review-host.test.js)与[会话分页和资料选择](https://github.com/Tisyaofgit/tisya-tavern/blob/4b860066c0bcaee666ba6a13361bde1113ad0821/tests/phone-desk.test.js)。

[酒馆实测](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/phone-host-check.md)中，简表建议必须集中放在单个 `<cells>` 中，只含该人有权补写的空项。资料回显、无外层标签或越权字段整批退回。模型预览和正文归档分开处理。完整故事备份会保存私人手机数据，禁用条目仍可被读出。

## 回归测试的复用范围

模拟宿主在 `tests/fixtures/` 提供初始化函数。测试文件之间只共享这些函数，避免引入另一套用例。小手机重做期间的[非手机回归](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/test-failure-audit.md)保留生成物核对和跨模块集成检查。单独运行整份界面测试，避免与大工作区同时占用大量内存。

## 共同证据服务

同一份回复可以有多次修订。取正文要先检查来源、作用域与内容，计算规划索引要另查正式回执及有效版本。场外、扩展、规划与叙事索引复用 [narrative-evidence.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/narrative-evidence.mjs)。近期摘录和长期记忆共享一次回执扫描。正文权限、归档效力和用户是否采纳仍分别判断。默认诊断只读状态与计数。[回归入口](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/tests/narrative-evidence.test.js)。

正式伏笔、意象和短期进度各有生命周期。阶段标签本身不足以结清伏笔。同一轮给出实际揭示或可核的结果事件才能投影为核销。可解析的旧编号仍可能在情节上指错事情，详见[真实回包复核](model-check.md)。归档通过和语义准确分列验收。

## 规划和手机写完后再准备下一轮

一次确认可能触发手机合批与规划，连续写入同一工作区。每次写完就预先拼装正文，会反复为即将失效的版本做准备。[宿主入口](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/index.js)在批次结束后恢复预组装。实际发送不等它，发送时仍检查当前会话、历史、版本与配置。切聊天使旧批次失效。[工作区](https://github.com/Tisyaofgit/tisya-tavern/blob/preview/tisya-next/engine/host.mjs)仅复用版本及提交标记一致、保有完整日志的独立副本。不可复用时按原流程读回并核对。所有写入继续经过 Matrix 的事务和并发检查。

手机空闲打开时先查存档是否存在。初始化仍需读取正式内容，忙时重新检查。宿主可能在停止生成时同时通知生成结束。末条仍为玩家输入时跳过来信提交，保留原本的核对和确认边界。诊断只汇总次数。[复测](host-retest.md)记录预组装命中、重发、重开和未覆盖场景。

## 核验归档和四极标签

- 每次打开回到总览，读当前选中回复的公开标题、位置与已解析字段。归档页核对状态和正文段号、查看归档记录、保存草稿和确认。偏好页单独处理六类提案和已经保存的候选。确认归档不会确认偏好。仅在明确点击专项重绘后使用原有辅助连接。
- 状态由 Matrix 提供。故事提案按表和行定位并校验当前会话和修订号。手动加入的候选按故事或全局存储各自确认。世界偏好页保留编辑、标签库和未保存候选，审核入口跳转至核验归档。禁词与跨作用域采用的待办仍见 PREF-02、03、05。
- 主回复在公共格式后要求对照同名枚举逐项回查，仍用一份 [FORM.ENUMS]。接收偏好强度时只把「喜好」归为最低正向「偏好」，保留原答与逐条采用。其余未知枚举留在失败记录，核验页提示字段和可选值。偏好反馈取本轮新说的要求。同一作用域、对象和原话或相同长首句提示重复，程序不合并、不替用户选强度。分支回退后重新审核要用新修订号，旧操作不能搬到新分支。主回复协议与表单规则签名进入衍生缓存版本。
- 已有工作区若在本轮发送启动时重新核对归属，只在同一聊天、已启用、无待处理绑定且权威工作区存在时只读验证。创建、改绑、写入或启用仍须走原有空闲检查。
- 四组共十六极，未知值保持未知。内置坐标自动匹配仅限表现类，须至少两项且覆盖预设中心，半径内加权契合度至少 0.5。同一槽位最高分并列时放弃自动匹配，明确标签优先。不能仅据坐标推定人物经历、关系或暗黑情节。
- 历史召回沿用正式回执、会话分支、原文版本、锁级、可见性、历史窗口去重和段落哈希检查。通过原触发词、时地或连续文本，或达到词组相似门槛后才可参加排序。按本地二字词组、英文词和有限同义词的稀疏向量余弦评分，文本项最高 70，明确触发取满分，连续命中设下限。当前输入和旧段落须能对应同名且唯一的可见人物，关系还需双方，旧文或归档摘要需命中内置表现标签或别名，已知坐标契合加至多 20 分。明确确认、启用、无附加条件且作用域相符的内置用户标签偏好可加至多 10 分。故事同号覆盖全局，待确认或停用也会挡住同号全局项。
- 检索先剔除问句里可见的角色名，再比较完整输入和末尾至多六句。两组独立同义词允许跨措辞命中。明确情境词和时地仍可直接触发。角色的局部动作需满足成对信号、可见坐标和同一主体，不能靠坐标从无到有选入段落。
- 评分只选择最多三个可核验的原文段落。分值、标签理由和坐标不随原文注入。偏好页的试算用当前存档及最近一次可见输入重新计算，既不请求模型也不写入。统一核验报告只记录候选数、入选数及两类加分的段数。这里没有调用外部嵌入服务。词组相似度无法覆盖任意改写，当前也不为自定义标签或未求值条件加分。

### 核验归档的修正边界

- 待确认列表按数据表与记录标识追踪同名提案。刷新时保留当前记录的折叠、输入和视口位置。聊天归属改变时丢弃临时输入。全局、故事、角色及指定对象不能因名字相同而合并。
- 只有本次新建偏好完整引用上一轮用户原话、该依据在本轮没有再次出现、已有同归属和同类目标提案时，才拦下重复新增。允许旧句之后附跟随原文，须为完整长句。不按标题、强度或相似度合并，不代替采用，同批独立提案照常核验。分支提示取自当轮结算，诊断仅计数。
- 表头修复走用户发起的预览。只允许单个同区块、已登记的小写新增组去掉误加的第一个序号，重复组和修订号均保留。核对当前草稿签名后才写草稿，入档另行确认。检查合并展示状态与记忆归档的错误位置，继续允许只保存合格状态。
- 仅在获准的召回段落非空时附一次旧事写法。语义、四极和已确认偏好继续只影响排序，禁止借标签绕开证据筛选。校验召回与检查正文的出场人、措辞和缘由需要分别计数。

## 事件原文和未完事项

[USER-26-K04](backlog.md) 以事件当时为准。许诺、付款、实收、核销对应不同依据，不能因同场说过一句话自动完成后面的动作。人物后来得知消息另记在获知时刻，旧事不增加事后见证人。精确对白沿用版本指针按需展开，默认资料和诊断不携带原话。历史事件保留当时未结部分，后续使用当前核准余额。到期不删除义务，补录要同时保留履行时间和发现时间，免交不记作实收。回归检查包含原文不可用、角色投影隔离、互斥路径、同凭据与同物防重、双边解除及写回失败回滚。实现见 [创世 K04](genesis.md)。

[USER-26-K05](backlog.md) 检索先筛范围，逐条验权通过后再计算相关性。秘密等级只给出上限，另验主体、用途、接收者、凭据版本、数值条件与布尔戳。缺戳保持未知，已撤回直接排除。事实标签和四极不能补足知情，关联项须另有新依据，逐跳重验并限制传入分数。优先保留能独立回答的整条事实，材料正文不得成为下一跳的搜索词。覆盖同词异义、单位、期限、历史与现状、撤回、切换接收人和极小预算，详见 [创世 K05](genesis.md)。

[USER-26-K06](backlog.md) 同一争点有多个有效更正时，暂停取用直至有权者指定有独立依据的版本。撤据不恢复旧说，撤回传播许可不改写已发生的个人见闻。原始凭据、当时想法和当前可用结论分开。索引只存引用，旧版本专属别名不自动转到新版本。待发内容出站前再验同一目的、对象、权限、修订与实际文本。回归须覆盖并发、封锁、过期、授权撤回、写入失败回滚、重放、重开及无关材料不受牵连。实现见 [创世 K06](genesis.md)。

[USER-26-K07](backlog.md) 目录、地图和档案共用对象身份，按查阅人、用途和有效凭据生成当前可见内容。题名、短句、正文、位置和关系各自验权。计数、分页、检索与回指只依据可见内容。浏览不产生新的个人见闻。换人、换版、撤据或撤权后，旧链接和收藏必须重验。回归须覆盖同名替换、过期链接、关系单端可见、跨域、撤据与保留独立事实。实现见 [创世 K07](genesis.md)。

[USER-26-S01](backlog.md) 一域只问一件事，按对象和当次约定分隔实例。事实、知情、查阅与采用各自核准，观察和试算均不能向原卷补写结论。并存状态只登记实际冲突的组合，不把所有可能排列成节点。相冲暂停受影响项，空白凭据不等于未发生。独立证据继续生效。回归覆盖跨域牵连、同名替换、撤回、过期、缺戳、作用域变化、按需取证及诊断隐私。见 [创世 S01](genesis.md)。

[ATLAS-02](backlog.md) 工坊和写卡台是世界里的创作入口。定稿、试演、叙事档案的用途分开，进入叙事图鉴后只编辑原有档案。归档沿用本聊存档书，明确显示目的地。同步失败不重复建人。回归检查主控不变、跨分支、重开、撤销编辑和回读。

[USER-26-S02](backlog.md) 从入口检查可达性，从每个声明的结尾反查受困节点。循环可以有出口，也可以声明为整体持续运行的闭环。图上连通只说明可能的去向，实际是否可采用仍取决于原凭据与权限。详见 [创世 S02](genesis.md)。

[USER-26-S03](backlog.md) 同一岔口先逐封核准，再按优先数选择至多一个结果。反向到达不能改变赢家。证据不齐、已过期或越权的声明不参选，互相矛盾且并列时留待核对。撤销一项授权不抹掉其他独立来路。重复请求与同号异文分开处理，候选不替交易所有者实施效果。见 [创世 S03](genesis.md)。

[USER-26-S04](backlog.md) 生命阶段、技能、量表和实物数值分别取原档案。画像只负责在读取时解释当前能看见和能提议的内容。离开即撤，历史只查原记录。不同人的同一门手艺、同款物件的不同持有记录都不能互相代填。见 [创世 S04](genesis.md)。

[USER-26-S05](backlog.md) 事件用原始凭单标识，每笔权益按明细和归属核对。多处见证同一笔只算一次，不同人的等额应得分开办理。全部读取变更前的同一时点，最后一项失败则整组不写入。重送只查回执。见 [创世 S05](genesis.md)。

[USER-26-R03](backlog.md) 用原档同刻的数值判断是否够用。只有原单提交时允许从合格候选中取签。单项直取，整组失败则连同使用额度、骰序一起回退。事后核算须另有查看数值和范围的权限，保留当时区间与原始点数，不从今天的条件再掷一次。见 [创世 R03](genesis.md)。

[USER-26-R04](backlog.md) 将抵达与办妥分开。路程占用人，办理再占窗口。抵达写人物原档，交妥才释放原件和消耗资源。停办保留已经走过的路，写入失败才退回本次推进。重开按原排期恢复，重送只看原据。见 [创世 R04](genesis.md)。

[USER-26-R05](backlog.md) 需要“本次跨过”的资格时，逐人核对同一原据上拟走的起点和终点。后续只读拟议转变，各方的余额都取自开单时同一版原档。待写明细按席授权，合并同据同栏重报后再整笔提交。写入失败整组退回，丢失回信只查原据。见 [创世 R05](genesis.md)。

[USER-26-R06](backlog.md) 保存当事人的说法时，把说过、相信和属实分开。沿用原归档、人物认知与提案审阅。正文取材先核本人当前证据，再核命题状态，查阅原段另查许可。误信可保留为旧看法，后续同人修正立即撤去旧条的取材效力。见 [创世 R06](genesis.md)。

[USER-26-R07](backlog.md) 写入失败沿用原事务，回信丢失先查据，楼层撤回沿用历史重建。另授查据与撤销权才可退当前历史末尾完整的一单。整单恢复业务值，存盘版本继续前进，抽取与用量一同退回。已撤单重办须按原条款重新获准。见 [创世 R07](genesis.md)。

[USER-26-R08](backlog.md) 档案变量按原对象与记录查现值或旧页。原消息与书签只定位已接纳的楼层，过去知情与当前查阅权限同时有效才交付，交付前再查撤权。历史只读，零值照实返回，隐藏字段不交付。既有楼层快照在副本中还原，查旧不触发结算。见 [创世 R08](genesis.md)。

[USER-26-G01](backlog.md) 讨论沿用本稿逐次原话，一句可支撑多栏，一栏可引多句。记下新话会重开核心确认，已过稿的栏由作者选择性修改。旧稿随当时的出处保留，人物导出不带私下讨论。前后意见是否相抵仍由作者裁定。见 [创世 G01](genesis.md)。

[USER-26-G02](backlog.md) 模板沿用本世界定稿和已注册的选配表。借用表与组数，不借内容及审批。表号确定归属，组号区分实例，同名字段可在不同表独立填写。原分项优先，取较大组数，暂收栏只留本稿。组合先整体验证，避免重入、歧义和部分写入。见 [创世 G02](genesis.md)。

[USER-26-G03](backlog.md) 同一意象可反复使用，写进不同栏时要改变当事人的动作、话音或留给别人的选择。复用逐栏母题与原地址，按首行对读，正文只在原格编辑。只提示同母题的整格重句，呼应由作者裁定。独立试场用回读值，另开遮名续写核辨识度。见 [创世 G03](genesis.md)。

[USER-26-G04](backlog.md) 写作深度与发送规模分开。先核作者必带段与图鉴引用，临时语料只按整段取用，换批可复原。输入预算按宿主同一口径手动核、发送前复核，不剪既有校准和权限。作者能取用不等于接手人能读，回读试场按范围、版本和许可取已放行文字。见 [创世 G04](genesis.md)。

[USER-26-G05](backlog.md) 以手稿位置和定稿版本区分同名人物。作者对读复用原点档案和核心试写，只提示同栏整段相同，不替作者判断人物。人称、镜头与代演权限沿用现行偏好。固定同一可见开场，独立试写只取本人可用栏，保留误判和纠正空间，不能透传同场他人的内情。见 [创世 G05](genesis.md)。

[USER-26-G06](backlog.md) 试演把说法的生效期与已经发生的事实分开。打断后须重核场合、双方和新信号，退场后原搭档也不能凭旧信号重启。保留出处供作者核对，避免回放丢了来历而被倒写到早先经历。听到一个词不等于有权限，字面校验也不能作叙事通过的依据。详见 [创世 G06](genesis.md)。

[USER-26-G07](backlog.md) 角色习惯可以延续。另写一场要看起因、角色抉择与余波是否仍然雷同。只改名物或数词不能证明写法不同。作者按需注明旧安排，必要时分开改开头和收束。只比对明选的两份文字，字面相似不能代替审稿。原答变动后旧候选失效，过稿与主动留白保持锁定。见 [创世 G07](genesis.md)。

[USER-26-G08](backlog.md) 先认定委托原表和实际可写栏。只读材料也会随消息送达。按最终预览决定是否交给服务，不能外发就保留本地读入。确认、提交、收到、复核与采用各有证据。失败不重试、不换线、不猜测扣费。见 [创世 G08](genesis.md)。

[USER-26-U01](backlog.md) 视觉稿先核公开文字与对应关系。同一份原文换日夜、换折法、收掉装饰或放大，空位和署名都应保留。公开读本不携带作者侧依据。复用主题工坊，颜色样包不覆盖读者排字。见 [创世 U01](genesis.md)。

[USER-26-U02](backlog.md) 先取当前范围的读者可见档案，再查找、计数和展示。编辑后按原档键重读，保留查档、详情与名单的来路。换档清空来路，失去可见性不以同名项替代。图鉴微调与同世界工坊选稿分别沿用原入口。见 [创世 U02](genesis.md)。

[USER-26-U03](backlog.md) 先核整封归属与当前阅权，读者的译文不改变人物知情。已获准的句子按原序保留，局部排版与媒体失败不打断相邻段落。词条只指向当时可核的唯一记录，作者索引不直接授予读者权限。查阅、换样和重开不入账。见 [创世 U03](genesis.md)。

[USER-26-U04](backlog.md) 原状态栏是编辑入口。常驻内容按需挑选，读状态时先核当前可见人物、方向与依据，空白不换成零，换向不补值。阅读、格内暂存、本世界提交和正文权限分开。重读会替换整页，各主题共用保护，配方不承担备份人物改动的职责。见 [创世 U04](genesis.md)。

[USER-26-U05](backlog.md) 资源先辨对象和可见条件，再看显示。图鉴和世界包保留各自的已有选择顺序，不能因同名者中只有一人配图而推定身份。单份资源失效只影响这一份，切聊天阻止迟到结果，重开可以重试。字体恢复不覆盖偏好。创作里的资源别称不能代表真实导入、下载或扩大授权。见 [创世 U05](genesis.md)。

### 回头路

FATE-08 卷一二稿的内容、玩法、字段与知情规则已确认。定稿以私有二稿 cb31fa5d0329 及对照 5a51518008fa 为准，取代早期《奇遇册》审阅稿中卷一的旧表。只他重生 10 格、读档的是我，记得的是你 4 格、旧日来电 6 格、交换昨日 4 格。2026-12-28 卷封与一篇一页的长页 468f04184f1d 定稿，入口定为旅程第三颗星坠「命途」，待正式接入。按绑定对象与表实例取数，同名不合并。一个梗一个组件。各处只投影同一份已确认记录，空位不留框，展示、常驻、收起与模型知情分开。

旅程原「角色」改名「命途」，保留人物切换与原档案入口。沿用 characters 的路由与归属。主控和关注角色在这里各看自己名下的卷。篇目、常驻项和本层变动都只在「命途」放置，「此刻」和「主控」不放卷封、正文或快捷副本。人物资料与星盘等既有功能保留。先按权限和归属筛选，卷内有篇可读才放一张横封。封面只合入口，各篇仍独立挂载、排序、显隐和停用。常驻与随场只影响本入口内的显示，卷内优先只影响排序。沿用世界面板的保存范围，不另存一份表。

一篇一页。点一次卷封即可读第一篇。当前篇所有可读字段一次排完，保留段落、边注和引文。页首篇号可直达，左右轻扫或页尾翻到另一篇并回到篇首。上下滚动只读当前篇。在图形上起手也能滚动。图形机关只改变画面，正文始终留在原位，不用反复点按或展开字段。星坠仍翻旅程页。保留减少动画选项与键盘操作。排印和动画在本地完成，不替人物表态、改写档案或增发请求。

卷一沿用冷色墨与镂空轮廓。只他重生用门槛与倒影对照今日和前世。读档把两次经过排在同一页的磁带两面。旧日来电分两端声部。交换昨日保留舞台一半隐没，灯光和视线可以互换，两份记忆各自可读。示例里的日期、岁数、场所和人物只供样稿取材。接入时按获准记录和绑定实例生成，空项不补，长文允许重排。

每篇最后两格可独立选装，默认关闭。各怀心事的私密页五组按资格本地显示，三项认爱进度、私密身体字段、黑暗打算保留手填。主控的选择不交给正文推测。

重生前五格归本人。正文仅收当篇公开写法和玩家另行核准的一步，私页中的偏一步不自动发出。今日此刻、说出口、谁听见、信几分按开关及锁定收取新事实。原话还需逐段核对。在场、听到、转述和相信分开。

实装与历史、摘要同批验收。历史原文、近况、旧正文、事件记忆、提炼和摘要生成先按当前世界、分支、读者、楼层版本及允许段取材，回读和检索再核一次。私页原文不回灌公共历史。摘要保留来源与可读范围，混写、来源不明或撤权失效的内容不直投，需从当前可读源重建。旧摘要不能因命中关键词获得更高权限。复查 config/host.js、engine/history-layers.mjs、engine/narrative-recall.mjs、engine/event-memory.mjs、tables/foundation-service.js 和 tables/history-batch.js 至实际出站的路径。验没开口、听半句、听全未信、明确相信，覆盖重开、切人、同名、撤回、换分支、摘要重算与重试。以只改前世私值、今日同场含历史和摘要的最终资料保持不变作对照，兼验已授权信息没有误删。关闭组件的显示与模型知情互不干预。

### 书中人

2026-12-28　FATE-08　[先行版 cc240f7e](https://github.com/Tisyaofgit/tisya-tavern/commit/cc240f7ebe94c3b4e80c9fcf4f97940c9fd9d67f)。两份私有定稿指纹为 `8f6b1f96994a` 和 `5b4705ede7d5`。卷二穿越者设来处与回程，穿书者设读者、原书、书中身份与漏读段，攻略目标带着原著分人物原句与读者批注，旁白的红笔只删一字。用邮戳、翻页、活字、红笔做各自的机关。人物名、职业与世界由绑定和本篇给出。八篇共用通用空表方案，同世界的人物、关联对象、篇目三者决定记录归属。

`status/volumes.js` 管来历与可更新字段。`status/fate-guide.js` 的总纲与调控只由玩家手动点开，先预览，借创世连接发一回，逐格采纳再保存。调控仅凭本篇与指定变化。选装、锁定、授权、人物与对象替换留在程序端。旧档与新挂默认只记内页。私稿不进同场、检索和摘要。内部表沿用 Matrix 事务，跳过业务历史副本。通用方案不带授权、读数和私页正文。

`status/chapters.js` 每章分章名、原线、知情、所知、人物、旧印象、机缘、开窗、关窗、改观、外显锚。未知和跳过不补所知，机缘与本人的进度分记。章数由玩家增减。已定原线不交调控改写。有人物见闻时可在本人私页调控中拟改观。

`engine/fate-turn.mjs` 只在启用的正文轮次发所选公开规则、核准动作及已选心事。只有自动续填且核准外显锚时才发当前未完章。首个未核准的未完章会停住。与当轮简表共用 cells，原始段号、行、组、引文字串和归属一起验，原文不匹配回滚整批。碰面可多次，应验、走岔、错过结章，下轮再查下一章。机缘取得、旁落、关闭后停止续填该行。核验时能分开改章况和机缘。程序只比对证据原文，因果判断由作者复核，保留手动校正和撤销。

`tests/fate-turn.test.js` 覆盖跨轮、错段、重放、撤回、并存普通分组及核验编辑。`tests/heart-status.test.js` 验最终消息、保存、草稿、通用空表、遮挡和只含数量与固定错误码的检查项。

### 心事与章况的单轮续填

2026-12-28 · FATE-10 · [先行版 7eb1fac5](https://github.com/Tisyaofgit/tisya-tavern/commit/7eb1fac5b70c6bbf8c7be3702ef19fdf82b878aa)。已确认的私有全文对照 SHA-256 为 `7a47dfbf9117802e2de045d9e929b4d05e6ea1dbf416d9acece2d2efa37bc87c`，适用 `[FATE]` 与 `[FATE.CELLS]`。同轮保留正文、归档、论坛、弹幕、剧场、状态与手机。未增加请求或返修。角色自己付出的代价、改口与后续选择给数值作证。空白是未知，沿用原值和初次落数分开。端点、实测、次数、阶段及自定义问题各守其义。压缩只作用于出站文字，原分组标识及重放依据照旧。

只把已核准的当章线索放到对应组号下的进度行。人在场、问过或有意愿可以碰面，等到明确结果才结章。两个人可用同一句原文分别走岔或应验。机缘开启后不再提示重复开启，已结束就去掉该行。引文逐字存在和章节含义相关分开核读。按需检查中的 `journeyFatePrompt` 仅记启用组数、数值格数、当前章数、对齐行数、机缘数及固定错误码。覆盖同名角色、共用证据、顺序扰动、原值零、撤权与私页保护，见 `tests/fate-turn.test.js`。
