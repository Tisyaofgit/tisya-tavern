# 从一个请求到一次结算

[手册](README.md) · [公共工具与参数](service-index.md) · [应用导出索引](api-index.md) · [对象装配](object-models.md) · [宿主回归](../tests/service-engine.test.js)

东堤的储能到达 10，港区第一次取得供电资格。之后用掉 4，储能跌到 6。港区当前供电条件不再成立，但已经取得过资格的记录仍在。打开档案、重绘页面或重复预览都不扣电。

## 谁负责哪一段

| 入口 | 长期负责的事 | 交给下一层的内容 |
| --- | --- | --- |
| [工作区与总调度器](../engine/host.mjs) | 确认访问者、世界和存档，读取同一版本，核验授权与已结算事件，统一提交 | 已授权字段、任务声明与规则 |
| [共用合批服务](../engine/service-batch.mjs) | 收拢同一次同步提交的申请，汇总重复读，按原位置分发。保留各调用方的撤销、超时和读权 | 一次读取或计算的独立结果 |
| [共用执行器](../engine/service-engine.mjs) | 依赖、优先级、分批并发、批间读回和提案合并 | 最终字段差异、获准结算与必要记录 |
| [登记表](../engine/service-registry.mjs)和[工具](../engine/service-tools.mjs) | 解析名称，组装参数，转交已有公式、条件、检索、术语和参数 API | 标量或获准的投影 |
| [演化](../engine/evolution.mjs) | 把事件、时钟、增减、动态上下限和阈值编译成通用任务 | 数值变更、进度、解锁标记和历史计数 |
| 对象和提示词 | 读取有依据的字段，按当次受众的权限选择、表现 | 宏、条件、受限 EJS 和工具读数 |

共用服务可以从工作区、模块或测试单独调用。对象没有演化引擎实例。世界量表可以独立使用。实际存量、游标、习得标记仍存在绑定的 Matrix 表中。优先考虑 `T_DYN_GLOBAL_GAUGES`、`T_DYN_ENTITY_GAUGES`、`T_DYN_TASKS` 等已有字段，使用 `createParameterRegistry(...).forField(tableId, field)` 取正式参数键。每个实例仍需指定记录。一个变化来源只登记一个结算者。

## 名称与复用

先在[导出索引](api-index.md)按名称或路径找原实现，再查[工具登记与原子字段](service-index.md)。同一实现有多种叫法时，给已有登记加别名。工具名和参数键分别在各自的定义域内唯一。同一函数引用不能用两个工具名重复登记。全角、大小写和首尾空白按原术语系统归一。别名既不能抢占其他定义的正式键，也不能让一份请求两次填写同一项。不同对象、不同表列和不同事件使用各自的稳定标识。

- `window.Tisya.matrix.serviceRegistry.describe('计算')` 可查工具、参数表单和原 API。`parameter('基础值')` 归到 `base`。`forms` 列出工作和演化声明。运行时只公开元数据。
- 注册工具扩展时在 `tools` 传入 `pure: true`、`compute` 和 `validate`。可指定 `label`、`aliases`、`fields` 和 `required`。扩展自己的字段用 `parameters: [{id, label, type, aliases}]` 声明。已存在的字段只引用正式键。字段说明用于组装，实际取值由工具与类型规则复核。仅传入 `tools` 时扩展只供本组使用。需要跨组复用时先用 `registerServices` 声明目录。
- 主目录中一张表内的字段键唯一。跨表的「数量」分别按表和字段定位。世界中的同名人、同名地按身份、范围和可见性处理。
- 静态索引列出具名导出和可解析的转发关系，同名项需核对用途。两个不同实现是否语义等价，需要读定义和测试。动态挂载的方法以运行时目录和宿主接口为准。

## 只读工具

以下是受信宿主模块的代码。`current` 和 `permit` 必须来自当前的工作区授权，分别验证访问有效性和模块的字段或工具权限。普通世界书不能借参数构造任意脚本。

```js
const matrix = window.Tisya.matrix
const queue = matrix.openQueries({ services: true, current, permit })
try {
  const view = queue.bind('MAP')
  const [a, b] = await Promise.all([
    view.call('计算', { 基值: 2, 运算步骤: [{ 运算符: 'add', 字面量: '3' }] }),
    view.call('calculate', { base: 2, steps: [{ op: 'add', value: '3' }] })
  ])
  // 两项都返回 5。授权时按 calculate 核对，只计算一次。
} finally {
  queue.close()
}
```

计算只用调用方已经获准的数据。`parameters` 可以预检一组参数映射，持久化仍走已有定义事务。`search` 从所给的候选投影筛选，`locate` 返回文本位置。世界书的 `@locate` 有自己的图形读数语法。工具遇到未知、零、假值时保留区别。已注册的计算只在同一有效访问和版本中复用。写入、撤权、切档或新的一批任务都需要重新核验。同一事件内输入相同的纯结果可跨批复用。

## 模块开头列一次，批量处理许多目标

下例接[模块装配](../engine/service-modules.mjs)和[工作区测试](../tests/service-registry.test.js)里的两列库存。宿主提供已授权的 `current`、`permit`。例中 `T/a` 的 `left`、`right` 初值都为 10。把字段换成两条记录的坐标也可以用同一任务。

```js
const matrix = window.Tisya.matrix
const registry = matrix.registerServices({
  parameters: [{id:'stock', label:'库存', type:'integer'}]
})
const stock = {owner:'MAP', ref:'stock'}
const supply = matrix.openServices({
  id:'depot', version:'1', registry, current, permit,
  parameters: {eastQty:stock, westQty:stock},
  bindings: {
    eastQty:{tableId:'T',recordId:'a',field:'left'},
    westQty:{tableId:'T',recordId:'a',field:'right'}
  },
  modules: [{
    id:'MAP',
    params:{qty:{east:'eastQty',west:'westQty'}},
    tools:{calc:'计算'},
    tasks:[{
      id:'supply', each:['east','west','east'],
      reads:['qty'], writes:['qty'],
      async run({tools,values}) {
        const qty = await tools.calc({base:values.qty,steps:[{op:'add',value:'2'}]})
        return {changes:{qty}}
      }
    }]
  }]
})
try {
  await Promise.all([
    supply.run({intentRef:'ship1',targets:['MAP.supply']}),
    supply.run({intentRef:'ship1',targets:['MAP.supply.east']})
  ])
  // 东 12，西 12。一笔提交。
  await supply.run({intentRef:'ship2',targets:['MAP.supply.west']})
  // 东 12，西 14。第二笔提交。
} finally {
  supply.close()
}
```

- **登记和使用分开。** 同一宿主、同次访问里，把 `registry` 传给其他 `openServices` 或 `openQueries` 即可。它只提供定义，不转交权限或结果缓存。不能同时传入另一套 `tools`。切档后原目录失效。单次服务组也可像下例直接提供 `check` 校验函数。
- **引用层次。** `stock` 是可复用的整数定义，`eastQty` 和 `westQty` 各自绑定一个值，`qty` 是模块内的短名。任务按声明取值，只能通过已声明的短名提议写回。服务参数的 `ref` 复用标量校验，支持 `integer`、`number`、`boolean`、`text`、`string` 和 `scalar`。复杂规则可自行提供 `check`。工具的 `fields` 列出同一目录已有的正式键。
- **循环和汇总。** `each` 使用稳定目标键。同组重复键只展一次。模块、任务和目标标识都用不含点号的工作键。`needs:['supply']` 在同一模块内引用上游任务，跨模块用 `MAP.supply`。带 `each` 的下游按同一目标键等上游，不带 `each` 的下游等整组。可用 `uses` 将模块引入的工具进一步限定给某个任务。
- **避免混用两类登记。** 数据库目录里的 `atom` 约定字段契约。例子是 `[{atom:'inventory.amount',field:{key:'quantity',type:'INTEGER'}},{table_id:'A',ref:'inventory.amount'},{table_id:'B',ref:'inventory.amount'}]`。传给 `prepareCatalogParameters` 可同时取得候选目录和登记表。也可先用 `parameters` 纯工具预检。首次声明要有绑定，后续按 `ref` 增加引用。`atomFor` 查定义，`references` 反查正式键。这些操作不创建记录、授予写权或改旧档。

## 同一条规则带多个演化槽

同一座仓库有东、西两个库位，补货规则相同。上面的示例展示自定义处理函数。这次只写规则，交给[演化编译器](../engine/evolution.mjs)。从一份新的合成记录 `T/a` 开始，两边各有 10 份。`current` 和 `permit` 由宿主提供。

```js
const matrix = window.Tisya.matrix
const registry = matrix.registerServices({
  parameters: [{id:'stock',label:'库存',type:'integer'}]
})
const stock = {owner:'MAP',ref:'stock'}
const depot = matrix.openServices({
  id:'delivery', version:'1', registry, current, permit,
  parameters:{eastQty:stock,westQty:stock},
  bindings:{
    eastQty:{tableId:'T',recordId:'a',field:'left'},
    westQty:{tableId:'T',recordId:'a',field:'right'}
  },
  modules:[{
    id:'MAP',
    params:{qty:{east:'eastQty',west:'westQty'}},
    slots:[{
      id:'grow', each:['east','west','east'], field:'qty', event:'delivery',
      when:{macro:'qty',compare:'gte',value:'0'},
      steps:[{op:'add',value:'2'}], max:20
    }]
  }]
})
try {
  await depot.run({intentRef:'ship1',trigger:{event:'delivery'}})
  // 东、西各 12。一次条件判断、一次加法，两份独立变化。
  await depot.run({intentRef:'ship1',targets:['MAP.grow'],input:{event:'delivery'}})
  // 同一动作的同一批目标，取回执。
  await depot.run({intentRef:'ship2',targets:['MAP.grow.west'],input:{event:'delivery'}})
  // 东 12，西 14。
} finally {
  depot.close()
}
```

模块内的 `slots` 和 `tasks` 共用 `params`、`each`、`needs` 及同一组名。模块槽由所属模块认领。每个目标单独绑定当前值、进度游标、等级和解锁标记，读取的时钟、速率与上限可以共用。顶层任务可依赖整个 `MAP.grow`，按项任务会等同名目标。普通任务也可作为槽的前置。显式依赖保证前置任务已执行，某一步是否达标仍应从字段和条件判断。

| 申请写法 | 哪些任务会入选 |
| --- | --- |
| `trigger:{event:'delivery'}` | 只选订阅该事件的槽及前置项。事件自动进入 `input.event` |
| `trigger:{clocks:['tick']}` | 登记时引用 `tick` 的槽及前置项。使用实际读回的时点和游标计算到期步数 |
| `trigger:{event:'storm',clocks:['tick']}` | 两种来源的并集。不会执行无关交易、扣减或旁支任务 |
| `targets:['MAP.grow.west']` | 只申请指定目标及前置项。调用方自行传入事件输入 |
| 两者都省略 | 延续原有整组执行方式 |

`trigger` 与 `targets`、手填 `input.event` 互斥。按声明中的事件名或时钟引用定位，未命中返回 `skipped`。同一事件的自动触发和手动目标使用相同输入、相同依赖集合即可取同一回执。宿主通过 `run` 派发已确认的事件或时间变化，查看页面不会推动时钟。

## 多维读数怎样驱动演化

让东库的补货规则同时看两处库存。东库不超过 10 份且西库至少有 5 份时，给东库补 2 份。西库只提供依据，库存保持不变。

下面是受信宿主的示例。从新的测试记录 `T/a` 开始，两列初值都是 10。宿主提供 `current`、`permit`，允许模块读两列、写东库、使用 `score`。

```js
const matrix = window.Tisya.matrix
const stock = {owner:'MAP',check:Number.isSafeInteger}
const service = matrix.openServices({
  id:'restock',version:'1',current,permit,
  parameters:{east:stock,west:stock},
  bindings:{
    east:{tableId:'T',recordId:'a',field:'left'},
    west:{tableId:'T',recordId:'a',field:'right'}
  },
  modules:[{
    id:'MAP',params:{local:'east',nearby:'west'},
    slots:[{
      id:'supply',field:'local',event:'arrival',
      scores:{fit:{
        dimensions:[
          {id:'stock',label:'本库',min:0,max:100},
          {id:'reserve',label:'邻库',min:0,max:100}
        ],
        profile:{stock:{max:10},reserve:{min:5}},
        current:{本库:'local',邻库:'nearby'}
      }},
      when:{macro:'fit',compare:'gt',value:'0'},
      steps:[{op:'add',value:'2'}]
    }]
  }]
})
try {
  for (const intentRef of ['cargo1','cargo1','cargo2']) {
    await service.run({intentRef,trigger:{event:'arrival'}})
  }
} finally {
  service.close()
}
```

首次到货，读数为 100，库存变为 12 和 10。重试同一事件只取回执。第二次到货时东库已经超过 10，得 0 分，因此没有再补货。临时的 `fit` 不进数据库、宏清单或正文。

| 想做的事 | 声明和边界 |
| --- | --- |
| 在多个目标上使用 | 在模块开头用 `params` 绑定字段，`each` 选择目标。`scores` 每项沿用[评分工具](service-index.md#form-score)，把数值换成参数引用。每个槽最多 64 个临时读数，名字不得遮住模块别名或展开后使用的字段。 |
| 比较两个对象 | 用 `comparison` 替换 `profile`，提供 `current` 和 `reference` 两组引用。可选 `similarity`、`difference` 或单轴的 `offset`，后者保留当前值减参照值的正负号。 |
| 比较变化趋势 | 单轴 `trend` 的 `current` 为 `{at:'now',values:{stock:'qty'}}`。`reference` 提供至少两个同形的历史采样。时点也引用参数，顺序须严格递增。 |
| 使用读数 | 在 `when`、步骤、上下限的公式和比较中引用。读数直接绑定获准字段，彼此不能互引。缺失与越界为未知。结算依赖未决的值时以 `EVOLUTION_VALUE` 中止整笔。 |
| 追赶多个时点 | 每一步按该步开始时的量与时点取值。先算门槛所需的部分，门槛未通过就略过只供算式使用的读数。触发时钟接受已登记的名称、别名和正式键，同一订阅只进一次。 |
| 检查执行次数 | `scores` 统计实际评分，`scoreHits` 统计复用。是否推进另看 `steps` 和 `applied`。诊断只保留计数和固定状态。 |

[雾中声光联测](../tests/record-macro-delivery.test.js)使用[同一份样书](../examples/fog.worldbook.json)。第一轮，来客的声响从 10 增至 30，灯光从 35 增至 55。重开后重试，读数保持不变。下一轮只有灯光满足条件，升至 75。测试逐次核对批读、预览与模拟传输捕获的消息。这里由宿主派发已确认事件，导入样书或打开资料页不会自动运行演化。

## 一次工作里哪些东西可以共享

| 范围 | 可共享 | 各自保留 |
| --- | --- | --- |
| 同次访问的同一工具目录 | 只读队列正在计算的相同纯调用 | 权限、超时、取消、结果副本和本地缓存。最后一方退出才取消计算 |
| 一次执行的多批任务 | 相同输入的纯工具结果、按实际引用取值的公式和条件 | 每一批重新核权，变化的输入重新求值，所有目标独立写回 |
| 同一存档的公开工作 | 依次进入执行，前一项提交或失败后再读最新状态 | 不同事件各有一笔回执。相同动作重新核权后回放，版本或输入冲突则拒绝 |
| 一次历史装配与召回 | 已索引的消息裁决、来源段落、文本摘要和规范化片段 | 各入口独立判断可见性、原文一致性、事件触发和评分 |

诊断中 `graphs` 统计实际建立的求值器，`evaluated` 统计实际求值，`evaluationHits` 统计复用，`steps` 和 `applied` 统计业务步数。两次不同的入库不能因结果相同就少记一次。测试中 256 个槽各追赶 16 步，初值、步长和加法相同，4,096 个业务步骤只需 16 次公式求值。改变其中一项的初值后，下一次推进出现两种结果。可复跑[演化](../tests/evolution.test.js)、[调度](../tests/service-engine.test.js)和[批量声明](../tests/service-modules.test.js)。

同一服务组内允许并行。跨组的前后关系放进同一组声明依赖，避免任务等待同档下一笔提交。调用方应把提交、抽签与发送留给获准的执行入口。工具必须完全由显式输入确定，不能从闭包偷读变化中的偏好、时间或权限。求值器和临时结果有容量上限，淘汰只导致重算。跨批保留的结果会为本批新值腾出位置。

## 同一槽位的两个入口

在写卡台定下船夫的求知为 84，每小时加 2，达到 85 发出计划，回落至 65 才重新准备。场外规则又登记同一条求知。重复推进的检查走[场外事务](../tests/offstage-life.test.js)、[活动池和旅程](../tests/event-pools.test.js)与[分段计时](../tests/offstage-precision.test.js)。

- 人物档案已有明确的本能或六欲槽时，匹配的场外规则共用此值。字段明确未知时保持未知，未登记的一端仍可独立使用量表。档案已有现值时，规则里的初始值不重新赋值。光端与影端分别登记。
- 以每小时 60 分钟计，候选在第 30 分钟以 85 发布。第 60 分钟读到 86，一条计划、一个待办、一项活动。完成计划会同时收尾，仍保留 86。另有满足的事实才减 30 至 56。再次达到阈值才有下一条。分段重开和自定义每小时 7 分钟也要对照直接推进。
- `ratePath` 按当前周期计算到达阈值的第一步。余数跟随本次写入保存在记录元数据里，读数被改动后重新取起点。`indexCharacterIdentities` 按当次数据核对双向归属。`projectOffstageSlots` 供活动池和旅程按可见范围查看。档案支撑的量表候选提供 `ruleId`、`dossier` 和 `path`，只有真实量表行提供 `id`。
- 旧档已有两份有效来源、规则参数不合、身份歧义或任务已改派时，相关写入失败，保留原记录。冲突码包括 `OFFSTAGE_PERSONA_SOURCE_CONFLICT`、`OFFSTAGE_PERSONA_RULE_CONFLICT`、`CHARACTER_IDENTITY_AMBIGUOUS` 和 `OFFSTAGE_PERSONA_PLAN_CONFLICT`。诊断只给数量。未自动迁移有冲突的存档。

## 条件与状态怎样复用

[持续状态](../tests/duration-settlement.test.js)与公开服务按同一宿主、同一存档排队。先取最新回执，再规划下一笔。两个入口同发一次唤醒，后到者重新核权并回放。任务内部等待同一存档的另一笔排队写入会造成循环等待，依赖项应声明在同一服务组内。

[世界书](../tests/worldbook-registry.test.js)先读本次获准的资料，再让状态转移，选中的文字可沿用转移后已算过的公式。预览、另一份书、另一次授权或新一轮发送各自核验。初读与周期边界使用同一个公式依赖图。子条件结果没有改变时，父条件可以复用。未知仍是未知。掷骰、触发次数、消费和写入分开计数。

统一报告的 `ruleEvaluations` 和 `ruleHits` 分别统计实际判断和沿用上次判断的次数。`durationPlanBuilds` 与 `durationPlanHits` 只统计本轮计时定义的编译。16 层引用初读后又观察 256 次，中间切换一次有效输入，实测计算 32 次、复用 4,080 次。见[条件回归](../tests/record-trigger-templates.test.js)。

## 一次完整的执行

下面重现[合成电网测试](../tests/service-engine.test.js)。已有一条 `POWER/grid` 记录，初值由表创建者一次性填写。`tick` 和 `last` 为 0，`energy` 为 4，`rate` 为 3，`cap` 为 20，`level` 与 `reserve` 为 0，`available` 和 `learned` 均为 false。表与时钟单位可替换。调用前由宿主提供 `current`、`permit`，结束使用后调用 `group.close()`。

```js
const names = ['tick','last','energy','rate','cap','level','reserve','available','learned']
const bindings = Object.fromEntries(names.map(field =>
  [field, { tableId: 'POWER', recordId: 'grid', field }]))
const parameters = Object.fromEntries(names.map(key => [key, {
  owner: key === 'reserve' ? 'MAP' : 'WORLD',
  readers: key === 'level' ? ['MAP'] : [],
  check: ['available','learned'].includes(key)
    ? x => typeof x === 'boolean' : Number.isSafeInteger
}]))
const level = {
  level: 'level',
  thresholds: [{ at: 10, active: 'available', acquired: 'learned' }]
}
const group = window.Tisya.matrix.openServices({
  id: 'harbour', version: '1', current, permit, bindings, parameters,
  tasks: [{
    id: 'advance', owner: 'WORLD', priority: 30,
    reads: ['tick'], writes: ['tick'],
    run: ({values}) => ({changes: {tick: values.tick + 7}})
  }],
  evolution: { slots: [
    { id: 'charge', owner: 'WORLD', field: 'energy',
      clock: {at:'tick', cursor:'last', every:2},
      when: {macro:'tick', compare:'gte', value:'4'},
      steps: [{op:'add', macro:'rate'}], min:0, max:{macro:'cap'}, ...level },
    { id: 'use', owner: 'WORLD', field: 'energy', event: 'use',
      steps: [{op:'subtract', value:'2'}], min:0, ...level },
    { id: 'reserve', owner: 'MAP', field: 'reserve', event: 'storm',
      needs: ['charge'], steps: [{op:'add', macro:'level'}] }
  ] }
})
const event = {intentRef:'harbour:day:1', input:{event:'storm'}}
await Promise.all([
  group.run({...event, targets:['advance']}),
  group.run({...event, targets:['reserve']})
])
```

1. 同一服务组、同一事件标识和相同输入的两个同步申请合并。`reserve` 声明的前置项 `charge` 一并加入。`use` 没被申请。同时省略 `targets` 和 `trigger` 会申请本组所有任务。
2. 第一批把时钟从 0 推进到 7。第二批依次经过 2、4、6。时点 2 的条件为假，后两次各加 3。游标停在 6，余下的一个时间单位留到以后。能量达到 10，等级变成 1，当前可用与已取得均为真。
3. 第三批读到新等级，储备加 1。全部批次共用一份事务内的临时结果。最后按原版本核验，把差异和回执一次写入 Matrix。任何批次失败都会撤销本次尚未提交的变化。
4. 重开后用同一 `intentRef`、输入和等价任务集合重试，只取回执。再用 `use:1`、`use:2` 两个独立事件各申请一次 `targets:['use']`，并传 `input:{event:'use'}`。能量回落到 6，等级 0，当前可用为假，已取得为真。

## 执行边界

- 依赖优先。已经就绪的任务沿用时间轴的优先级、速度、匹配度、次序和稳定键。独立任务按并发上限执行。前一批全部成功才放行下一批。显式 `initial` 读取开局快照。`needs` 还要求前项实际执行，跳过的前项会阻断显式子任务。共用字段引起的排序只传递已确认的值。
- 任务用 `uses` 声明可调工具，在 `run({call})` 中使用 `await call(name, input)`。同批相同纯调用只算一次，超过 4096 个不同调用拒绝本批新增计算。跨模块传出额外结果必须显式配置 `gives`。任务只返回变更提案，回滚不涵盖回调私自执行的外部副作用。
- 同一个 `intentRef` 在收集结束后不能再改变输入和实际参与的任务集合。不同的扣减事件即便结果相同也单独保留。演化定义纳入回执指纹。受信代码、自定义工具或其语义变化时需更新 `version`。
- 事件、时钟由宿主或已登记的模块驱动。每次调用会自动补算本槽到期的完整周期，默认最多 4096 步，超额、时钟倒退、读数未知或上下限矛盾均拒绝整笔。一次补算时其他槽是本批的输入快照。两个槽若要每个时点相互反馈，需要按时点分别派发。任务间的循环依赖在登记时拒绝。
- 这套入口不自动接管已存在的专用任务、场外规则、角色成长或所有世界书。旧流程可按同一事实所有者逐项迁移。当前支持的统一批次范围是同一份已注册服务组和同一事件，互不相关的存档或服务组各自核验。
