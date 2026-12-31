# 缇斯亚 · 重构手册

**要改什么，先看它属于哪一处。** 例子用船夫、船灯和手铃，换成另一个世界也要能按同样的路径核对。

| 想弄清的问题 | 入口 |
| --- | --- |
| 新功能该由谁提供，数据放哪，谁可以改 | [公约](contract.md) |
| 多本世界书怎样拼装，换版后怎样保护单位、状态和证据 | [工坊研究与试验](assembly-research.md) · [升级公约](contract.md#包升级时保护什么) |
| 同一槽位从两处登记，要查哪个来源 | [场外推进与收尾](services.md#同一槽位的两个入口) · [下一项跨入口验收](blueprint.md#先让一个人走通两个入口) |
| 概念、读数和来路怎样一起描述一个人 | [母版试算](design.md#一句迟来的回答能说明什么) · [四组八端](design.md#从概念到一条人生轨迹) |
| 先查哪些工具、字段和函数，怎样只写一次任务 | [工具和参数总索引](service-index.md) · [应用导出索引](api-index.md) · [模块与批量用法](services.md) |
| 如何让同一组维度影响演化，再从档案读到新值 | [多维评分与演化](services.md#多维读数怎样驱动演化) · [对象模板](object-models.md) |
| 一次触发怎样推进多个对象，哪些计算可以共用 | [演化槽与触发](services.md#同一条规则带多个演化槽) · [复用边界](contract.md#怎样避免同一段代码反复运行) |
| 当初为什么这样选，哪些体验应当留下 | [设计思路](design.md) |
| 从工坊改一个值，到图鉴、正文和实际请求，经过哪些入口 | [框架结构](structure.md) |
| 世界、数据库、调度、创作和扩展怎样一起验收 | [重构蓝图](blueprint.md) |
| 十二项有哪些依据，如何用同一个模板绑定人物、地点和物件 | [覆盖对照](object-coverage.md) · [对象装配](object-models.md) · [雾中声光](../examples/fog.worldbook.json) |
| 怎样让许多对象共用一组顶点，从同一个终点读出不同的来路 | [对象、时点与观察](tag-geometry.md) · [末班车](../examples/platform.worldbook.json) |
| 旧称怎样合并，两个同样放纵的人为什么会有不同的动作 | [标签与成长偏移](tag-journey.md) · [散席以后](../examples/candle.worldbook.json) |
| 怎么查相似、差异、偏移和趋势，让同一个标签关联几类描写 | [同一把伞，三种写法](tag-directions.md) · [一把伞样书](../examples/umbrella-directions.worldbook.json) |
| 一维门槛、多维画像和四极如何共用，哪些记忆能参与匹配 | [标签、维度与召回](dimensions.md) · [渡口样书](../examples/ferry-dimensions.worldbook.json) |
| 哪一份文件放原文、玩法选项或某张表的某一栏 | [分类型母版](../masters/README.md) |
| 去哪里找曾经讨论过的细节、反例和验证用例 | [旧手册原件索引](sources.md) |
| 哪些内容还没移交，何时可以停写旧手册 | [替代与回退](transition.md) |

## 现在从哪里继续

重构期间，公约、设计、框架和蓝图跟着本分支更新。**任务和交接仍只在[现行待办](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/backlog.md)与[接续记录](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/handoff.md)更新。** 重构完成后按切换清单核对增量，迁入未结事项，再把旧入口改为只读指引。

从根目录开始，先读[仓库约定](../AGENTS.md)，按[维护组](../docs/modules.md)和[文件索引](../docs/module-files.md)找到调用方、归属和测试。只查母版可直接运行第一条。其余命令使用已装好依赖的检出，完整复查另见[架构工具](../tools/architecture/README.md)。

```sh
python3 tools/master-files.py --check
node tools/architecture/master-forms.mjs --review
node tools/architecture/master-forms.mjs --key '库.T_STATIC_ITEMS_SKILLS.material'
node --test tests/table-map.test.js
```

## 一次变更怎么留记录

**决定**写明哪件体验需要保留、哪个反例改变了判断。**实现**指向定义、归属、调用者和相应测试。**验收**标明适用版本、复现输入、预期结果和未测环境。调整同一项时更新原处。历史理由用固定提交追溯，当前代码用相对链接。不要把个人存档、会话记录或实际请求带进公共仓库。
