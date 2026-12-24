# 角色能力与自主行动

## 从街区经营试起

打开世界 → 工坊 → 街区经营 → 技能。主控和三名居民共享世界定义，各自保留基础值、熟练度、余额、状态和冷却。角色页上方可切换查看。只有主控有手动使用按钮。

内置世界的专注从 4 开始。听针校表耗 2 点专注、20 分钟，巧手和熟练度各加一，两小时内手稳。隔水辨钟要求校表熟练度至少 2，且有手稳。接着施放时再花 1 点专注、10 分钟，手稳叠到两层，直击力量由 4 升至 6。两层从最后一次施放完成起计时，准点失效后回到 4。巧手和熟练度保留。闭目听潮可回 3 点专注。

旧局没有个人定义时，在技能页按「登记内置能力」。旧局尚未启用世界行动时，先到账本启用。新局可在造物的世界规则编辑整份 YAML。现有局在「本局登记 · 新增定义」粘贴四类新增条目，先预览，采用后手动保存。只允许新编号，拒绝覆盖旧项。未保存可撤回。重开新局会替换经营进度。

## 在局中追加一组能力

下面整段可直接放入内置世界的技能页。玩家可消耗自己的封蜡来用技能。居民有求知计划时会考虑去有工作台的修理铺。听力不足、缺蜡或工作台不可达时，居民会保留计划。

```yaml
attributes:
  hearing: {title: 听力, start: 3, max: 10}
resources:
  wax: {title: 封蜡, start: 2, max: 5}
statuses:
  echo:
    title: 余音
    max: 1
    duration: 60
    modify: {hearing: 2}
skills:
  seal:
    title: 把潮声封进信里
    desc: 滴一滴蜡，趁它还热，听一遍海。
    start: 1
    max: 8
    minutes: 5
    practice: 1
    cooldown: 10
    when: {attribute: hearing, min: 3}
    use: {cost: {wax: 1}, add: {echo: 1}}
    auto:
      site: shop
      fixture: desk
      drive: 求知.light
      priority: 10
      prefer: {tag.craft.watch: 3}
      text: 她把信递到耳边，听了半晌，转手投进了寄往内陆的信筒。
```

## 世界定义和当前值

| 字段 | 所有者与用途 |
| --- | --- |
| `systems.actors.attributes` | 属性包含 title、start、max，可选 desc。bonus 选 power、hp、speed 之一，把当前有效值加到直击力量、入场生命上限或先手速度上。 |
| `resources` | 每人独立的有上限余额。世界公共资源继续由 `systems.slots` 及原绑定提供。 |
| `statuses` | max 为层数上限，duration 为经营分钟，0 表示持续到移除。modify 对各属性按层加减，先合计再限幅。叠层同时刷新持续时间。 |
| `skills` | start 为初始熟练度，0 表示尚未学会。owner 可选 player、resident、all。minutes 为时长，cooldown 从完成时起算，practice 为每次成功的熟练度增量。 |
| `profiles` | 按 player、resident_1、resident_2、resident_3 分配 attributes、resources、skills 初值及 tags、poles。编号按本局角色位，改显示名不会重新发资源。 |
| `interval` | 30 至 1440 的整数分钟。内置值 240。省略时仅开班处理居民行动。活动间隔可以按世界设定。 |

属性、资源、状态、技能每类最多登记 64 项。使用小写字母开头的编号，可含数字和下划线。正式定义写在 `systems.actors` 下，四张表均需提供，空表填 `{}`。技能页新增时只需填发生变化的表。

- `when` 可用 attribute、resource、status、skill 检查角色有效属性、个人余额、状态层数、熟练度，也可组合标签、四极、时间和相似度。无状态为 0，未注册的编号不能作条件。
- `use` 指定 cost、drain、gain、train、practice、add、clear。出手预扣个人 cost，完成时才发收益、学习、附加或清除状态。技能自己的 practice 是一个数，use.practice 是技能编号到增量的映射，可以用来教另一招。
- 仅 owner 为 player 的技能可用 worldCost、worldGain 及 slot 条件联动原账本。居民行动不会转走主控钱袋、背包或库存。任何一步失败，整次操作不提交。
- 世界行动、奖池条目或触发器用 actor 给予主控个人变化。例如 `actor: {practice: {seal: 1}}`。消耗型个人 cost 只写在技能中。主控成功施放可用 `on: ["skill:seal"]` 连接世界排程。普通行动和触发器也可读取角色条件。
- `auto` 只给自主行动使用。site 指向房型，fixture 可指定家具。drive 使用求安、求享、求亲、求认、求胜、求知与 light 或 shadow 的组合。没有 drive 则必须有 auto.when，例如专注不足时自行休息。priority 调整动机分数，prefer 在同分时比较向量。relief 指定办完后回落的强度，text 记录个人行动。

## 自主行动的时机与边界

居民页可关闭自主行动，也可只在开班时行动。空闲活动按经营时间跨过的整间隔结算，开班时只走该班流程。暂停时间会冻结闲时检查、状态和冷却，手动开班仍按当下条件结算。关闭页面没有现实时间补跑。

开班按出行条件、体力、饥饿、休息日、约定、场地与席位安排到场者。冷却在班内结束且还来得及做完时，允许稍后开始。空闲活动在时点检查本人是否在本地、设施是否可用、是否还有空座、是否满足技能条件。每人每次检查最多办一件事。空闲活动不重复收取营业费用，不发营业收益。无机会时保留原计划。完成行动与缓解欲望分别记账。最近五次记录在居民页。

工坊按各自角色公开字段投影标签与四极，按命令临时读入。禁止借用主控偏好和其他人的坐标。新注册的自定义资料没有新增外发段落。已有主控资料中的力量、生命上限沿用当前有效值和原分享权限。自主执行限当前街区居民，正式叙事场外候选沿用原有确认规则。

## 工程入口

- `engine/actor-registry.mjs` 负责定义校验、初始分配、读取、结算、冷却、状态和自主候选。公共入口为 registerActors、readActor、changeActor、beginSkill、finishSkill、autonomousSkills。
- `engine/atelier/actor-world.mjs` 管理内置规则、角色位和追加预览。`engine/atelier/actor-panel.js` 提供查询与操作。`engine/atelier/agency.mjs` 读取可达机会、结算个人日记。`engine/world-mechanics.mjs` 在真实时点刷新条件，复用[时序与结算](timeline.md)。
- 存量随当前局一起进入 Matrix。统一诊断只带计数和固定错误码。回归用 `node --test tests/actor-registry.test.js`。
