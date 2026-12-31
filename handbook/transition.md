# 旧手册的去向与切换条件

[手册首页](README.md) · [重构蓝图](blueprint.md) · [现行工程入口](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/README.md)

**当前仍由旧手册维护[唯一待办](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/backlog.md)和[工程接续](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/handoff.md)。** 查进度、接手或登记新事项都去这两处。此页只说明重构完成后怎样接替。下表链接固定在盘点时的提交，查最新变化请用上面的现行入口。

## 按资料用途决定去向

盘点基线为 [`bf7d4952` 的工程目录](https://github.com/Tisyaofgit/tisya-tavern/tree/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering)，共 **132 个文件**，含 120 份 Markdown、11 份 JSON、1 份 YAML。数量按原文件互斥归类，不能据此推断迁移完成度。

| 资料与原件举例 | 件数 | 去向与验收依据 |
| --- | ---: | --- |
| 首页、待办、接续、[分支与恢复位置](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/branches.md) | 4 | 新首页保留导航。切换时按最后的有效版本转交任务和交接说明，保留历史编号合并关系与可恢复提交 |
| [架构路线](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-roadmap.md)、A01 至 A10 及分篇、总蓝图、设计依据 | 42 | 边界归[公约](contract.md)，取舍归[设计](design.md)，实施范围归[蓝图](blueprint.md)。旧稿特有的反例、退出条件和未验项要能从对应主题追到原文 |
| [服务盘点](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/rebuild-services.md)、模块索引、底座复审与改造计划 | 7 | 在[框架结构](structure.md)解释调用关系，用[源码反查](../docs/module-files.md)定位维护者和测试。逐项核实公开接口、调用者及停用路径，区分原型与产品 |
| 工作区、存储、字段分发、影响合成和[实际请求](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/context-workspace.md) | 8 | 按打开、读写、刷新、发送、回包复核当前代码。至少能从预览追到同一轮传输，并查到切档后过期结果如何处理 |
| 历法、术语、条件、公式、持续状态、[宏与触发](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/record-triggers.md) | 17 | 保留规则优先级、未知值、时点和重复执行的边界。用现行注册入口与合成回归证明适用范围，过期语法只作历史查阅 |
| [母版核对](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/master-forms.md)与[运行表关系](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/table-map.md) | 2 | 由[母版目录](../masters/README.md)和[核对工具](../tools/architecture/README.md)重查。无法核实的键保留原出处及缺失的证据，禁止凭同名推定可写 |
| [世界书公约](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/worldbook-program.md)等四篇与[铸铃街](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/bellfoundry.worldbook.json)等七册样例 | 11 | 规则接到装配入口，样例与对应版本、依赖和测试一起定位。成套书要能按原组合加载，停用后仍能复核本档记录 |
| [写卡台](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/genesis.md)、人物、物件、地图、图鉴、存档与[重生](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/rebirth.md)等业务专题 | 19 | 从[模块一览](../docs/modules.md)追到各自入口和领域约束。核对手稿采用、同名对象、跨档及分支隔离，保留写卡台细项与验收依据的对应关系 |
| 长篇、提示词、功能评审及[宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/host-retest.md)和[模型](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/model-check.md)实测 | 13 | 结论连同版本、样本、环境、未验范围留在原证据页。合成、真实宿主、模型、Android 分栏，禁止拿旧版本成绩替新版本签收 |
| [日常模拟](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/character-life-full-blueprint.md)、生理、场外推进草案与校准数据、视角样包 | 9 | 保留草案状态及对应脚本或试用环境。获采纳的部分才进入现行设计或母版，样包继续与用户数据隔离 |

**目录外还要查依赖。** 同一提交另有 [186 个工程工具文件](https://github.com/Tisyaofgit/tisya-tavern/tree/bf7d495282de5cd39b142f01182b84bcb0fafc7f/tools/engineering)、[论坛与弹幕样稿](https://github.com/Tisyaofgit/tisya-tavern/tree/bf7d495282de5cd39b142f01182b84bcb0fafc7f/preview/forum-danmaku)、六个离线素材、独立依赖清单和[仓库入口](https://github.com/Tisyaofgit/tisya-tavern/tree/bf7d495282de5cd39b142f01182b84bcb0fafc7f)。保留原件也可以完成交接，前提是新入口能定位固定版本，复跑说明覆盖工作目录、输入与依赖。产品树里的[界面基线](../docs/engineering/ui-integration-baseline.md)继续跟随产品代码。

## 切换前复查

在包含远端仓库的检出中执行。第一组命令固定本次复核的源提交，差异覆盖整棵手册树，包含目录外的工具和说明。

```sh
git fetch --no-tags origin refs/heads/docs/tisya-engineering-handbook
source_commit=$(git rev-parse FETCH_HEAD)
baseline=bf7d495282de5cd39b142f01182b84bcb0fafc7f
git rev-parse "$source_commit" HEAD
git ls-tree -r --name-only "$source_commit" docs/engineering
git diff --name-status --find-renames "$baseline" "$source_commit"
git grep -n -E 'docs/tisya-engineering-handbook|docs/engineering/(README|backlog|handoff)' HEAD -- '*.md'
```

1. **核对增量。** 对新增、改名、删除或内容变更的原件确定现行归属。每份都能找到新版承接处或带版本的原件及保留理由。历史引用留在原提交，指向当前工作的入口才跟着改。
2. **从新检出试走。** 从首页分别定位一条未结事项、一条已合并旧编号、一条母版键、一份玩法样例和一次真实验收。核对链接、锚点、依赖及复跑结果。涉及私有档案或请求的证据只留获准公开的说明。
3. **交接前再读远端。** 用 `git ls-remote origin refs/heads/docs/tisya-engineering-handbook` 对照 `source_commit`。如有新提交，重查差异。记录最后可恢复的源提交、接替提交、最近通过的检查与未验范围。

## 交接与回退

重构完成且上述复查通过后，短暂停止旧入口写入，核对最终增量。将未结编号、依赖、验收条件和最近一次接续转给同一个新入口。同步更新产品首页、[工程导航](../docs/engineering/README.md)、仓库维护说明及工具链接。旧入口只读并给出新地址。从远端重新打开核对，确认只有一处可以继续登记，再恢复写入。

切换前若有缺件，继续使用旧入口。切换后若发现漏项、双写或证据无法恢复，先暂停登记，保留两侧提交。按原编号逐条核对切换以来的变化，将新增进度补回旧入口，冲突保留双方依据供复核。恢复原导航并验证接续可用后再开放旧入口。回退限于文档与指向，不重置产品、母版或存档。
