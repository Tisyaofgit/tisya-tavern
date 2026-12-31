# 标签、维度与召回

[重构手册](README.md) · [比较、检索与描写方向](tag-directions.md) · [原始标签库](../masters/four-poles.json) · [渡口样书](../examples/ferry-dimensions.worldbook.json) · [发送回归](../tests/record-macro-delivery.test.js)

## 同一座渡口，两句不同的描写

> 船夫用脚跟把跳板往岸上送了半尺，朝候船棚里招了招手。

> 船夫把缆绳又绕了一圈。岸上的茶摊多摆了两条板凳。

样书让当前的潮高和风速选择其中一句。模型可以顺着一个动作往下写。它不用记住两张数值表，作者也可以把渡口改成别的风物。能验证的是本轮请求收到了哪句话。对创作有没有帮助，还要单独试读。

| 概念 | 渡口里是什么 | 谁保存它 |
| --- | --- | --- |
| 维度 | 潮高，单位厘米，定义域 −50 到 150 | 基础库、扩展包或世界书注册含义与范围 |
| 读数 | 此刻潮高 34 厘米 | 现有档案字段、公式或状态的授权结果 |
| 标签 | `ferry.calm`，显示名“宜渡” | 标签库。可以只登记名字和别名 |
| 标签画像 | 风速最多 8，潮高越接近 40 越合适 | 标签定义。每个标签只引用自己需要的维度 |
| 定位结果 | 本轮合宜度 77.5 | 本次调度临时共用。不会给地点永久添上“宜渡” |

“有这个标签”“这次像不像它”“这件事确实发生过”分开判。一个人平常寡言，这一次却抢着答话。前者能帮你找出反常的细节，后者仍然由当时的行为和记忆决定。

## 用两条已有记录试一次

在临时故事的 `T_DYN_GLOBAL_GAUGES` 准备 `tide` 和 `wind` 两条记录，`value` 填数值。导入[样书](../examples/ferry-dimensions.worldbook.json)，让该书参与本次发送。样书只读这两个值，不替故事创建记录。下列定义与样书一致。

```text
@tisya/1
@define 渡口
@package sample.ferry {"version":"1.0.0"}
@dimension tide {"label":"潮高","aliases":["潮位"],"min":-50,"max":150,"unit":"厘米"}
@dimension wind {"label":"风速","min":0,"max":80,"unit":"米每秒"}
@tag ferry.calm {"label":"宜渡","profile":{"潮位":{"target":40,"radius":20,"weight":3},"风速":{"max":8}}}
@macro 水尺 {"table":"T_DYN_GLOBAL_GAUGES","subject":"record","recordId":"tide","field":"value","mode":"value"}
@macro 风表 {"table":"T_DYN_GLOBAL_GAUGES","subject":"record","recordId":"wind","field":"value","mode":"value"}
@locate 合宜 {"profile":"宜渡","values":{"tide":"水尺","wind":"风表"}}
```

另开两个条目，一个要求 `{"macro":"合宜","compare":"gte","value":"70"}`，另一个要求 `{"macro":"合宜","compare":"lt","value":"70"}`。完整的 `@entry`、`@when` 和正文在样书里。

| 潮高 | 风速 | 得分 | 这一册加入请求的内容 |
| --- | --- | --- | --- |
| 40 | 6 | 100 | 跳板 |
| 34 | 8 | 77.5 | 跳板 |
| 30 | 8 | 62.5 | 板凳 |
| 40 | 9 | 0 | 板凳 |
| 40 | 无权读取、缺值或超出定义域 | 未知 | 两句都不发 |

风速 9 是已知的不合格，风速 81 已超出所登记的可解释范围。若一项已超限，另一项读不到，整份画像仍为未知。取反也不会让未知通过。以上数值只为演示虚构玩法。

## 从一个维度到任意组合

[维度计算](../engine/dimensions.mjs)接受有穷数，支持负数、小数和各自的单位。`unit` 只作说明，跨单位的换算交给公式。用稳定编号读档，定义可以按唯一别名引用。一个可见目录最多登记 1024 维，单份画像选 1 到 64 维。无需给对象补齐其他列。

1. 维度自身的 `min`、`max` 定义有效读数。未知、不合法、未授权的读数不会当作零。
2. 画像内的 `min`、`max` 是含端点的硬范围。任一不满足，完整画像得零分。要排除零分，筛选下限取正数。
3. 给出 `target` 时必须给正的 `radius`。贴合度为 `max(0, 1 − |读数 − 目标| / 半径)`。只设范围的维度合格时贴合度为 1。按正权重求平均再乘 100，默认权重 1。半径以外该项不加分，若要否决整项候选，另设硬范围。
4. 潮高 34 的贴合度为 0.7。风速 8 合格，最终为 `(3 × 0.7 + 1) / 4 × 100 = 77.5`。门槛 70 由这本书选择，和全局判定无关。

通常先按权限和硬条件收窄候选，再按贴合度排序。可以让配方挑到替代材料、让清单池筛出当季事件，也可以找出与常态相差最大的几次行为给创作者复查。这些玩法要各自声明使用的读数和门槛，底座不替世界下结论。

## 四极是可选的视图

[标签空间](../engine/tag-space.mjs)保留行动、关系、亲密、冲突四组的 16 个极点。每个极点也是单独可用的 0 到 100 维度。母版保留 425 条来源，当前有 421 个可选概念、73 份画像。标签的初始分、当下分和成长变化见[成长与偏移](tag-journey.md)。冲突四极中的旧称「克制」显示为「冲突自制」。

```text
@axis axis.wind {"label":"航向","x":{"negative":{"id":"west","label":"西"},"positive":{"id":"east","label":"东"}},"y":{"negative":{"id":"south","label":"南"},"positive":{"id":"north","label":"北"}},"quadrants":{"东×北":"东北"}}
@locate 航向 {"axis":"axis.wind","from":"方向分量","output":"quadrant"}
```

这里的 `方向分量` 需另行绑定单值宏，提供形如 `{"west":30,"east":70,"south":10,"north":80}` 的 JSON 文本。也可以为各极用 `values` 绑定数值宏。已登记的极点可直接在 `negative` 或 `positive` 引用其编号。四个独立读数不要求合计为 100。各轴按正极减负极计算，上例为 40、70。某对缺值则该轴未知，任一轴为零或未知时不强分象限。阅读偏移只用于相应的阅读投影，不能改变世界机制。

| `@locate` 的输入 | 返回 |
| --- | --- |
| `{"dimension":"潮位","from":"水尺"}` | 原单位读数 |
| `{"profile":"宜渡","values":{"tide":"水尺","wind":"风表"}}` | 画像贴合度 |
| `{"tag":"宜渡","from":"已有标签"}` | JSON 名单中有为 1，强度表按整数 0 到 4。完整有效名单缺该项为 0，损坏或含未知项时为未知 |
| `{"pole":"外放","from":"基础坐标","growth":"成长"}` | 已知基础值叠加成长。成长不能补造基础值 |
| `{"axis":"行动四极","from":"基础坐标","output":"x"}` | 可改取 `y` 或 `quadrant` |

## 谁能用这些结果

- [世界书声明](../engine/worldbook-tags.mjs)只看本包、声明依赖和内置库。`@locate` 只接受当前授权的单对象 `value` 宏。调度器按需展开依赖，同轮共享字段读数，供条件、状态、公式和模板复用。换档、改值和权限变化后重读。定位结果不开放为写入指令。检查报告只记数量和固定状态。
- [条件引擎](../engine/condition-engine.mjs)接宿主登记的 `registry.space`。`{dimension:'潮位', min:0, max:40}` 检查单维，`{profile:'ferry.calm', min:70}` 检查画像。只接受授权的 `facts.dimension` 中的稳定编号和值。不能从请求里自报一个匹配分。[事件池](../engine/event-pools.mjs)可以先选有标签的池，再筛选可用项目。
- [知识召回](../engine/knowledge-retrieval.mjs)由宿主显式绑定画像。例如 `dimension: {tag:'ferry.calm', min:70, boost:20}`。先核对世界、分支、时间、读者权限、事实和独立文字线索，再设门槛或加分。加分向下取整，总分不超过 100，子项不继承额外分数。换定义需重新绑定。
- [正文记忆](../engine/recall-ranking.mjs)只对已有证据的候选使用内置性格与互动画像。需要相应人物、行为或措辞证据，以及至少两项有效读数。新书登记的标签不会自动遍历全部私人记忆。世界书宏、宿主的知识规则、正文的记忆排序各有可见范围。

检查改动时依次看[维度](../tests/dimensions.test.js)、[注册与定位](../tests/tag-space.test.js)、[条件](../tests/dimension-gates.test.js)、[召回](../tests/knowledge-retrieval.test.js)、[世界书装配](../tests/worldbook-registry.test.js)及[模拟发送](../tests/record-macro-delivery.test.js)。
