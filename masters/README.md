# 缇斯亚 · 未编译母版

[预设](preset.json) · [游玩偏好](play-preferences.json) · [全表字段](forms.json) · [写卡台](genesis.json) · [重构手册](../handbook/README.md)

这里按用途查原稿。起点是 [L14 五份无实例原件](https://github.com/Tisyaofgit/tisya-tavern/tree/586b1fcedc0a0d0b991403ef52528b8d67ffa156)。这一版保留了未启用项、不同方案和原始顺序。文件里没有本局玩家的选择。产品仍从各自的正式入口读取，改这里不会自动改变酒馆实发。

## 我想改一句话

| 要找的内容 | 从哪里看 | 如何定位 |
| --- | --- | --- |
| 预设及发送配置 | [完整预设](preset.json) | `prompts` 按标识保存 70 项，含原角色和槽位。`prompt_order` 另存宿主启停与顺序 |
| 候选开篇与默认提示 | [入口](entry.json) · [各槽默认原文](default-prompts.json) | 入口分 `system`、`pact`、`scene`。先分清要改的版本 |
| 本体与人格 | [本体保全档](original.txt) · [五种人格](personas.json) | 原始基线留作对读。人格用 `CP-01` 至 `CP-05` 定位 |
| 创作方法与正文部件 | [取向](creative-guides.json) · [通用引导](creative-direction.json) · [部件](prompt-parts.json) | 104 组取向，156 个部件，含 127 个原生回写段。用稳定标识查文本和宏 |
| 任务、上下文与交付 | [分派](jobs.json) · [上下文](context.json) · [输出约定](delivery.json) | 区分 51 项任务、角色与历史窗口、输出顺序和格式 |
| 游玩偏好与联动 | [原定义和选择](play-preferences.json) · [选项文案](option-text.json) · [联动](preference-links.json) | 49 组、235 项。按组号找选项，沿 `affected`、`variants` 和 `merge_slots` 追到预设 |
| 备用配置与参数 | [备用选项](alternate-options.json) · [参数对照及示例](parameters.json) | 另存带扩展标记的定义。保留原有差异 |

**以 `N04-A` 为例。** 在偏好中先看 `groups` 的原定义、`defaults` 的原始默认和 `chosen` 的参考组合，再比备用配置的 `effect` 与[产品选项](../engine/preference-options.json)。这一处有原文差异，整表同步会掩盖它。`TECH`、`CORP` 两组的完整默认也不能从单个选项的标记重算。本局实值仍从已授权的工作区获取。

## 我想改一栏资料

| 想做什么 | 从哪里看 | 边界 |
| --- | --- | --- |
| 选创世项目 | [世界手稿](genesis.json) · [对象手稿](objects.json) | 68 项创世、10 项对象。手稿与采用后的数据分别追溯 |
| 找字段与原表 | [字段注册](forms.json) · [运行表](runtime-tables.json) · [公共字段](common-fields.json) | 19 个命名空间，472 张表或视图、6255 个键。运行表占其中 231 张、3481 栏 |
| 改读法、写法和路由 | [资料区](reading.json) · [填写模板](form-writing.json) · [原生路由](form-routes.json) | 读取分组、`字段名@类型` 和原生行位分别核对。127 个段共 1687 个行位 |
| 查登记与绑定 | [登记规则](form-rules.json) · [原生来源](form-sources.json) · [参数绑定](bindings.json) | 分开查程序维护、用户填写、模型可见与可写。登记本身不授予权限 |
| 查状态与专项 | [状态与自建栏](status.json) · [命途与章节](journey.json) · [心事](heart.json) · [手机](phone.json) | 定义、显示和本档实例分开 |
| 查扩展 | [来源包](extensions.yaml) · [呈现](presentation.json) · [四极与标签](four-poles.json) · [维度用法](../handbook/dimensions.md) | 作为资料阅读。装载另走世界书的登记与权限校验 |
| 查重构新增项 | [运行补录](runtime-supplement.json) | L14 之外已定位的 14 个按需表标识。只记源码、性质和使用范围，不参与历史复原 |

**以手铃材质为例。** 用 `库.T_STATIC_ITEMS_SKILLS.material` 查原键，按表号及原键查运行表，用完整代码查填写模板。`创世.` 开头的同名栏是手稿入口。采用后如何读到最新材质见[框架结构](../handbook/structure.md)。代码中可能含转义点号，切勿按每个点号拆分。

6255 个键中有 6078 个已有独立源码证据。上次余下的 256 个键中，79 个找到了实际消费者，168 个只能在母版内核对，9 个仍需辨认。没有据此新增可写行。用[核对工具](../tools/architecture/README.md)的 `--review` 查 9 个疑项，用 `--key` 看单项依据。40 个段的 77 行提示差异也保留原样。[首轮核对记录](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/master-forms.md)列出范围。按包生成的表仍由当前工作区查询。

## 原件如何复原

[路径表](index.json)按根数据、备用配置和全表分册的原顺序组织。`文件名#键` 取文件的一项，`@data/…` 与 `@extra/…` 复用已登记定义。预设的顺序列表和按标识索引从 `prompts` 还原。原件所需的重复形式只在导出时拼回。

- [原始来源和摘要](provenance.json)、[空实例](empty-session.json)、[五件校验清单](SHA256SUMS)标出版本和边界。
- [封面](reference/cover.txt)、[历史产品基线](reference/product-baseline.txt)、[逐键对读版](reference/forms-view.txt)、[宏与选项索引](reference/macro-index.txt)保留原件排版和历史对照。占位只用于还原原段。查当前定义请从上表进入。
- [原编译器](reference/compiler.txt)以文本封存。[拆装工具](../tools/master-files.py)只处理文本与 JSON，不执行存放的代码。换行固定为 LF。

在仓库根目录用 Python 3.10 或更新版本执行。导出与反拆要求目标目录尚不存在。下方两条 Node 核对命令需先安装仓库依赖。

```sh
python3 tools/master-files.py --check
python3 tools/master-files.py --export ../L14-export
python3 tools/master-files.py --split ../L14-export ../L14-split
python3 -B tools/test-master-files.py
node tools/architecture/master-forms.mjs --key '库.T_STATIC_ITEMS_SKILLS.material'
node tools/architecture/master-forms.mjs --check
```

导出得到根母版、提示词全览、配置全览、全表单全览、本体保全档和摘要清单。反拆只接受固定来源。独立补录、说明和换行设置不属于五份原件。

**换版时**先按稳定路径保留候选与现行差异，在独立版本中审核原稿、分册及编译效果。确认来源后同步更新路径表、来源版本、校验清单和工具固定值。反拆到新目录，审阅差异，再检验导出、按键查询和实发。禁止用重算摘要的方法把误改当成新基线。旧版始终可从固定提交复原。
