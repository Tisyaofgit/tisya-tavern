# 同一把伞，三种写法

[重构手册](README.md) · [原始标签库](../masters/four-poles.json) · [维度、四极与召回](dimensions.md) · [一把伞 · 可导入样书](../examples/umbrella-directions.worldbook.json)

> 到了檐下，撑伞的人拧了一把自己的袖口。同行人肩头落了朵干槐花。

“偏伞”说的是伞心偏向了同行人。谁在照顾谁，出于喜欢、礼貌，还是为了护着对方怀里的纸包，都要回到这两个人的处境里去看。

## 标签可以带来什么

创作者在世界书的定义表单中登记维度、标签和定位宏。要把已有的条目挂到这枚标签上，打开触发条目或清单池项，展开「关联标签与描写方向」，填定位宏名、条目用途和门槛。仍然可以另设条件和概率。

| 这次需要的材料 | 样书怎样写 | 怎样单独取用 |
| --- | --- | --- |
| 释义 | 伞心越过两人中线，偏向了同行人那边。 | `summary` |
| 描写倾向 | 可以写两件外套各要晾多久，心思留给读者去猜。 | `tendency` |
| 设定词条 | 东门借伞处有两排木夹子，供赶路的人晾衣。 | `setting` |
| 叙事词条 | 撑伞人的袖口、同行人肩头的干花，或回望之前的动作 | `narrative` |
| 审美引导 | 在这一刻可以留白，作者可以选择别的写法 | `aesthetic` |

释义与倾向是标签本身可重复使用的一小段话。后三行是可以有多条内容、各自带条件的材料。同一条目能同时属于几枚标签。两枚标签都命中时，这条记录只参与一次。标签本身不产生回忆、关系或任何存档写入。

## 先跑一遍样书

在测试故事的 `T_DYN_GLOBAL_GAUGES` 放入下列六条记录，`value` 用数字。导入[一把伞](../examples/umbrella-directions.worldbook.json)并让这本书参与本次发送。这里借用现有数值表演示，正式作品可以把宏绑定到自己的字段。

| 位置 | 时间记录与值 | 偏距记录与值 |
| --- | --- | --- |
| 桥头 | `first` = 1 | `bridge` = 10 厘米 |
| 巷口 | `second` = 2 | `lane` = 14 厘米 |
| 门前 | `now` = 4 | `door` = 22 厘米 |

- 初次发送，门前的偏距符合画像。比桥头多 12 厘米，三个时刻的趋势为每单位时间增加 4 厘米。巷口与此刻最相似，桥头与此刻差异最大。四个条目都可以进入请求。
- 把 `second` 改为 4，时序不再严格递增。依赖趋势的袖口与槐花那句消失。借伞处的设定、独立比较和审美引导仍有依据。
- 将 `door` 改为 10，当前读数不符合画像。再把值改回 22 并撤销读取权限。两次都不应发出这组条目，后一次在检查报告里记作未知。

## 一处登记，按需要取材

以下展示样书里的部分声明。每行 JSON 写在同一行。`门前` 是有权读取当前数值的单对象 `value` 宏，完整登记见样书。

```text
@dimension lean {"label":"伞心偏距","aliases":["偏距"],"min":0,"max":50,"unit":"厘米"}
@tag rain.shelter {"label":"偏伞","aliases":["斜过去的伞"],"summary":"伞心越过两人中线，偏向了同行人那边。","tendency":"可以写两件外套各要晾多久，心思留给读者去猜。","profile":{"偏距":{"min":15,"target":22,"radius":15}}}
@locate 偏伞程度 {"profile":"偏伞","values":{"lean":"门前"}}
@locate 动作 {"describe":"偏伞","part":"summary"}
@locate 笔意 {"describe":"rain.shelter","part":"tendency"}
```

新建一个触发条目，只在需要留白时取倾向。

```text
@tisya/1
@entry 留白
@guide {"via":"偏伞程度","channel":"aesthetic","min":70}
---
{{笔意}}
```

- `via` 填定位宏名。`profile` 按 0 到 100 分，`tag` 按清单成员或 0 到 4 的强度。最低值默认为 1，须大于零。可以给 1 到 16 个宏名组成的数组，任一达标即可。另有 `@when` 时还须通过该条件。设定、叙事和审美方向可以用不同门槛。
- 只想使用设定和叙事，可在 `偏伞程度` 声明中增加 `"channels":["setting","narrative"]`。不填允许三种，空数组暂停这些关联。显式使用 `{{笔意}}` 或数值的其他模板各自按自己的条件执行。
- `describe` 只读公共定义。写作者可以把释义、倾向或某类资料作为宏显式使用。它不会自己判定谁拥有这个标签。要跟随对象的实况，请将模板挂在 `@guide` 下。正文词条仍归原书管理，依赖书只能复用声明。
- [原件](../masters/four-poles.json)保留 425 条记录。使用时按[归并与成长规则](tag-journey.md)取 421 个概念的对应资料。`space.direction(id)` 从所关联的语料取世界规则、可观测细节与后果，从链条取首段简述，从技法取简述。优先用作者写的 `tendency`，缺少时可取首个可用技法的目的。没有资料的地方留空。不会自动推进链条，也不会将整套材料塞进每次发送。
- 写卡台「选标签」可以搜释义和描写倾向。选择后在「本稿命中」查看。这里使用写卡台已装配的标签库。某本故事书的局部标签不会被提升为全局定义。

## 通用检索的四个问题

| 模式 | 回答什么 | 算法 |
| --- | --- | --- |
| `offset` | 往哪个方向变了多少 | 单维当前值减参照值，保留符号和原单位 |
| `similarity` | 哪个最接近 | 100 减差异度 |
| `difference` | 哪个反差最大 | 每维绝对差除以该维定义域宽度，按正权重求平均并换成百分制 |
| `trend` | 一段时间里总体怎样变 | 至少两个历史点加当前点，按实际时间做一元线性最小二乘拟合，取斜率 |

相似和差异可以同时使用 1 到 64 个维度。偏移和趋势一次取一维，避免把厘米和温度相加。时间必须在同一尺度上严格递增。趋势看整体方向，途中可以有回落。缺读数、越界、时间点重复或倒序时结果未知，不能拿零代替。时间点由调用者绑定，计算不会翻查其他分支的档案。

```text
@locate 偏了多少 {"comparison":{"mode":"offset","weights":{"偏距":1}},"values":{"lean":"门前"},"reference":{"lean":"桥头"}}
@locate 越走越偏 {"comparison":{"mode":"trend","weights":{"偏距":1}},"values":{"lean":"门前"},"at":"此刻","history":[{"at":"初刻","values":{"lean":"桥头"}},{"at":"次刻","values":{"lean":"巷口"}}]}
@locate 相近处 {"comparison":{"mode":"similarity","weights":{"偏距":1}},"reference":{"lean":"门前"},"candidates":{"桥头":{"lean":"桥头"},"巷口":{"lean":"巷口"}},"min":70,"topK":1}
```

用 `values` 取一个数，或用 `candidates` 从一组具名候选中检索。画像同样支持候选。趋势候选各自包含 `at`、`values` 和 `history`。世界书每次最多 64 项，默认降序取首项。可指定 `order` 为 `asc` 或 `desc`，用 `min`、`max` 限定闭区间，用 `topK` 限制数量。只返回入选的候选名称，多项以顿号分隔。候选名由作者公开填写。若都不合格，定位值为空。

画像搜索默认排除零分，刻意查找零分才填 `min: 0`。比较中的零值保留，例如零偏移和零差异。直接调用引擎按传入顺序处理同分项，世界书里的对象键先按统一格式规范化。若先后有剧情意义，应给出有效的区分条件。

## 调用边界与核验

- [底层](../engine/dimensions.mjs)的 `dimensions.compare(spec)` 和 `dimensions.compile(profile)` 都提供 `search(keys,{allow,read,min,max,order,topK})`。最多 4096 个键，先去重，逐项明确准入后才调用 `read(key,ids)`。读数按稳定编号提供。返回的 `{key,score}` 不携带原记录。
- [条件引擎](../engine/condition-engine.mjs)接收 `{comparison:{mode:'offset',weights:{lean:1}},min:5}`。授权事实使用 `dimension` 与 `dimensionReference`。趋势使用 `dimensionTime` 与 `dimensionHistory`，历史点为 `{at,values}`。知识召回可在 `when` 里使用，见[跨分支和权限回归](../tests/knowledge-retrieval.test.js)。比较不能取代事实、授权或独立文字证据。
- [装配](../engine/worldbook-registry.mjs)时绑定提供方定义。[调度](../engine/record-macros.mjs)先核每个字段的权限，同轮同一提供方的同一读数及全部输入一致才复用。换书、改值和换读者不能沿用旧结果。读数和排序不写回数据库。
- [统一检查](../inspection-report.js)披露比较、候选检索、描述、关联、已选关联条目、复用和未知的计数，不带正文、标签名、候选名或读数。关联条目数是抽取后交给模板的数量，最终缺字段的片段还可能被省略。
- 核对[标签原文](../tests/tag-space.test.js)、[条件](../tests/dimension-gates.test.js)、[跨书装配](../tests/worldbook-registry.test.js)、[表单往返](../tests/worldbook-condition-ui.test.js)和[模拟发送](../tests/record-macro-delivery.test.js)。请求里出现正确素材和模型能否写出差异，是两项独立的验收。
