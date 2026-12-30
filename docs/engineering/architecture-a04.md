# A04　命令、事件、事务与调度

[统一写入与同字段顺序](workspace-settlement.md) · [模块与生命周期](architecture-a03.md) · [操作与效果标识](architecture-contract.md#once) · [统一访问](architecture-a02.md) · [迁移验收](architecture-a10.md)

一张通行证能用两次。正文、地图、背包和任务同时确认这一次过闸，应该还剩一次。下一个人过闸，哪怕动作和金额完全一样，也得再扣一次。两个人抢最后一张票，落选的人不能拿到别人的回执。

**设计建议**　以业务来源分辨一次发生，用现有联动服务确认、查回和撤销。入口可以有四个，登记、计算和持久化的职责各归一处。保留主库原有历史、操作号与存储格式。

## 1　这条调用链能复用到哪一步

以下对应产品 `f3469974`。从公开入口到持久化分别核查，避免把服务层的通过当成四个页面已经接通。

| 位置 | 现有能力 | 接入时必须保留 |
| --- | --- | --- |
| [action-entries.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/action-entries.mjs#L33) | `open` 绑定来源和范围，每个 `at` 入口单独核提议、确认、查阅等权限 | 页面只回传获准的目标、次数和标量。预览凭据属于本次打开的入口，复制、换页和关闭后均不可复用 |
| [state-linkage.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/state-linkage.mjs#L115) | 同一世界、会话、分支与 `event.source` 定位一笔业务。规则与事件内容的指纹另核 | 同一资格从不同页面到达须复用同一来源。换版、重试、见证顺序变化不能凭空产生第二次资格 |
| [state-execution.mjs](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/state-execution.mjs#L13) | 登记时检查字段归属与前置转变，拒绝依赖环。执行时按依赖验证提案 | 只引用已经核准的前置转变。整笔仍在同一份期初快照算金额 |
| [联动计划](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/state-linkage.mjs#L151) 与 [整数结算](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/settlement.mjs#L9) | 同一个 `line` 的目标、方向、金额或公式必须相容，且需目标自身的提案。重复声明合并，独立明细分别计算 | 先核成本再核收益，不能靠本笔将发的奖励垫钱。超支、超容量或结果节点不符时停止整笔 |
| [宿主接线](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1374) 与 [正式提交](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1542) | 同一宿主队列内重核历史及修订，带 `execution` 的原单复核计划，再由 Runtime 与持久层比较修订并提交 | 所有实际余额、资格消耗、必要证据、索引与回执同成同败。单个宿主的排队无法替代跨窗口竞争校验 |
| [撤销](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1482) | 校验原回执、逆向补丁、历史末项和撤销凭据，再经历史协调恢复整笔 | 不越过后来的操作去补发。确需在后续历史退款时交独立业务动作并引用原单 |

[宿主导出](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/host.mjs#L1665)已有 `openActionEntries`。在本版非生成产品 JS 中按此符号查找，未找到四个实际页面直接调用它的证据。动态调用仍需逐入口跟踪。先核对领域已有的确认路径，保留一个提交方。仅把四个按钮指向同一个函数，仍可能因各自产生新来源而重复扣费。

### 先核对扣的是哪一份库存

- [旅程的背包投影](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/journey-projection.mjs#L86)从 `T_DYN_HOLDINGS_INVENTORY` 读取数量、耐久和剩余次数。下文的四入口试验只扣持有记录上的 `charges`，未扣道具定义，也未同时扣物品数量。
- [任务尝试](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/quest-events.mjs#L124)另有一条成熟的物件使用路径。它在本次尝试的事务里调用 [useForEvent](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/object-assemblies.mjs#L300)，由[物件库存](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/inventory.mjs#L145)核对持有人、借期和余量，实际耗用 `remaining` 并推进时间。任务侧复核消耗与用时。后续见证不通过，已经完成的尝试成本仍然有效，见[原有回归](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tests/quest-events.test.js#L50)。

如果要将某件物品同时展示在这两个入口，先核是否为同一实例、同一单位和同一类额度。核明后只由一个归属模块扣减，其他入口查回结果。已经在 `useForEvent` 中消耗并推进的时间，外层不得再扣或再推进。未证实等价时保留为两个来源，禁止凭同名或相同数字自动合账。

## 2　入口、发生与回执

按 [A03](architecture-a03.md) 的归属与生命周期装配。每个领域在可信侧提供自己的资格、对象、受众、有效时间和规则。四个页面使用相同资格时调用同一登记，页面名只决定该入口能做什么。对自由发起的购买，在第一次预览时就保留该意图的稳定来源，直到确认、放弃或失效。下一次主动购买分配新来源。跨窗口需要共享的是业务资格，禁止持久化可直接确认的页面凭据。

| 现场 | 处理 | 不能做的事 |
| --- | --- | --- |
| 确认后收到 `committed` 或 `replay` | 按当前权限读最新状态，原单回执说明当次结果。后到的旧回执只供核对 | 让页面再扣一次或用旧余额覆盖新余额 |
| 两笔不同来源争用同一修订 | 失去竞争的提交先核本单回执。仍为空则重做预览，余额不足就保留拒绝结果 | 偷换成胜者的操作号，或悄悄把下一笔钱也花掉 |
| `stale`、`unavailable`、超时或确认后页面失效 | 先重核上下文与查看权限，在原归属查同一操作的回执。查不到依据时保持待核 | 把空白界面或失去权限解释为付款失败，自动补偿或重发 |
| `conflict`、脱离历史或凭据损坏 | 暂停该项，保留原始证据。只在有权限的当前历史中提供恢复入口 | 给同一发生换号重试，跨分支搬运已失效的待办 |
| 撤销后重新核准 | 核对原指纹，重新预览。新修订有自己的授权检查 | 复用旧按钮、生成额外随机奖励或把后续历史一并回退 |

**提交后只做两类工作。** 可丢弃的刷新按受众与修订合并。必须履行的义务由原事务保留可恢复的目标、归属、截止与完成依据，重开从这些正式记录重建。优先复用既有任务、日程、消息或归档状态。需要独立确认的后续动作持有自己的来源，并能追到前因。窗口通知不能成为唯一凭据。

## 3　时钟和事件各自能做什么

沿用[世界时序](timeline.md)和[锚线边界](architecture-a01-05.md#order)。时点、阶段、优先度只是选择下一项的依据。最终执行前仍需重查资格。

- **故事时间。** [Runtime.tick](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/runtime.mjs#L86) 进入 [advanceWorld](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-timeline.mjs#L151)。日程、效果、资源周期以 Matrix 中的记录为准。[Timeline](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/timeline.mjs#L6) 建立可丢弃的队列，依次比较时间和阶段，再按优先度、速度、匹配度降序，最后按显式 `order` 和稳定键升序。速度、匹配度、`order` 缺省均按 0。现有[世界日程](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-timeline.mjs#L40)只提供时点、阶段、优先度与键作为排序依据，前三项相同时按键排列，与加入队列的先后无关。每处理一项重读队首。超过限制停止本次推进，禁止截去后半段后当作成功。
- **同刻竞争。** [推进逻辑](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/world-timeline.mjs#L86)先把时钟和资源推进到该刻，再处理到期项。默认行动日程在检查条件前先关闭一次性项，或更新周期项的下一时刻。条件未满足意味着本次跳过。需要等下一份补给的行动必须登记继续等待的依据和下次检查点，不能指望失败的日程自动回来。
- **事务归属。** [Runtime.transaction](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/runtime.mjs#L73) 在已有事务内直接执行子回调。即使日程动作传入了自己的编号，也不能据此推断产生了单独回执。与推进同成同败的步骤归父事务。要跨事务继续的步骤，必须能从已提交的业务记录证明上次处理到哪一步。
- **显示时间。** [消息事件调度](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/message-event-scheduler.js) 可以合并同楼层刷新，缺楼层证据时退回全刷。装饰、读取、定时刷新和切换工作区均无权拨动世界时钟。工坊经营分钟与战斗回合在声明换算关系前保持独立。

[离场试验](architecture-a01-30.md#cross)已记录另一类边界。只比较最终余额，可能错过首次达线的时刻。下方同刻竞争测试验证的是已登记的日程，不能替代首次达线、动态插入或中途撤权的验收。

## 4　两个宿主实例争最后一次使用权

[settlement.mjs](../../tools/engineering/assembly/settlement.mjs) 使用合成上下文、正式 Matrix 宿主和产品 IndexedDB 适配器。两个宿主实例共享同一内存 IndexedDB，各自拥有独立队列。并发实验在进入持久比较前等待双方都到达，因此能区分**两次尝试**和**两次生效**。下表从两次可用额度开始，排除建档。关键提交和撤销后另开宿主核实持久状态。

| 动作 | 观察结果 | 剩余 | 相对修订 | 有效消费回执 |
| --- | --- | ---: | ---: | ---: |
| 同一宿主的正文、地图、背包、任务同时确认 A | 尝试 1 次，生效 1 次。其余 3 个入口返回重放 | 1 | 1 | 1 |
| 重开，查 A 并撤销 | 撤销成功，恢复原额 | 2 | 2 | 0 |
| 两宿主重新核准同一 A | 尝试 2 次，生效 1 次。另一方读回原单 | 1 | 3 | 1 |
| 仅改 A 的版本重新预览 | 返回冲突 | 1 | 3 | 1 |
| 两宿主分别确认 B、C | 尝试 2 次，生效 1 次。另一个预览失效，回执为空，重算余额不足 | 0 | 4 | 2 |
| 试图越过最后一笔撤销 A | 被拒绝，保留历史顺序 | 0 | 4 | 2 |

另起一份 Runtime。第 3 分钟补给一份，同时有两个一次性日程要求消耗一份。高优先度任务先执行，低优先度任务当场失去资格。第 6 分钟又有一份补给，最终余一份，两个日程都已关闭，独立子日程回执为零。比较一次推进 6 分钟和反向登记后分 2、1、3 分钟推进，逐步序列化重开并重放原事务，执行者、执行时刻和余额均一致。处理器由试验注册，未模拟真实联机或外部支付。

## 5　接入和退回

1. 选择一项已有真实业务资格的消耗。先按入口记录受理次数、存储尝试、有效提交、重放、冲突和剩余额度的**断言结果**。诊断仅提供阶段、固定码、计数和布尔值，禁止记录操作号、姓名、金额和请求内容。
2. 将同一资格的预览和查回先接到一个真实页面，保留旧提交端。核对换页、失去权限、原单过期与历史分叉。再让多页面读同一资格，证明来源一致后一次切换写入责任，禁止新旧路径共同提交。
3. 按[迁移验收](architecture-a10.md)核真实点击、跨窗口、重载、撤销、丢回执和竞争。发现双写、回执错归、审批权限漂移或历史无法恢复，立即暂停该领域的新提交，保留原件并核对已入账操作。误触发的原单不得靠批量退款掩盖。

本章验证了服务与时序。页面原生按钮、真实多标签、实际断电、Android 和跨设备协同仍待验证。
