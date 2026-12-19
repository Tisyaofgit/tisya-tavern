# 工程入口

| 想查什么 | 维护位置 |
| --- | --- |
| 产品接续 | [模块与代码](modules.md) · [总蓝图](blueprint.md) · [当前待办](backlog.md) |
| 决策 | [设计依据](design.md) · [分支与旧候选](branches.md) · [工作流](../../skills/tisya-workflow/SKILL.md) |
| 长篇 | [当前表单与定稿](craft-pool-review.md) · [模型与宿主实测](model-check.md) |
| 待审的材料 | [表单填写](form-caption-prompt.md) · [世界面板](world-panel-prompt-review-948ff61.md) |
| 待实现的旅程设计 | [命途](fate-advancement-draft.md) · [角色日常](character-life-blueprint.md) · [完整试算](character-life-full-blueprint.md) · [可选模块](physiology-and-breeding-blueprint.md) |
| 试验与工具 | [互动样稿](../../preview/forum-danmaku/README.md) · [响应对照](../../tools/engineering/audience/README.md) · [模拟器](../../tools/engineering/fate/) · [工程脚本](../../tools/engineering/) |
| 固定的整理前快照 | [手册原树](https://github.com/Tisyaofgit/tisya-tavern/tree/48ba8315a1fc8c4db21189f739ac248e226d76dd) · [产品原树](https://github.com/Tisyaofgit/tisya-tavern/tree/19fde34742b12ff5db8e47723abd6e62099d63e8) |

## 如何接续

先从待办找唯一的编号，再按模块定位实现和测试。已达成的效果写入对应模块，设计取舍写入依据。只有未完成的部分留在待办，避免同时在产品首页、蓝图与日志保留多套进度。过往证据由固定提交回看。真实宿主、真实模型、模拟页面和 Android 分别注明。

旧项合并后，断流接续 PERF-05 归 PERF-10，开头与引导 PERF-06 归 PERF-04，响应导出 PERF-08 归 PERF-07。锚点显示 READ-05 和内置来源 SOURCE-03 保留独立验收。FORM-QUOTE 的版本读取归 ARC-02，FORM-REF 的关联复测归 FORM-FACT。MAIL-01 的真机操作归 TOUCH-01 和 MAIL-02。TEST-03 的全库检查进入发布验证。FATE-01 的首次增量守卫沿 FATE-05、06、09 回归。PRESET-01 和 WORLD-13、14 回到已实现约束。过去重号的 PERF-09 已分为扩展性能与接续两项。

工程脚本按实际工作目录部署。模拟器使用本目录 JSON 草案，其中 `simulate.mjs` 需把产品的 `data/tag-system/builtin.json` 当作首个参数。真实宿主启动脚本需要本地隔离宿主。手册不附带宿主、账号或私人档案。
