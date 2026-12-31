# 重构蓝图

[手册首页](README.md) · [公约](contract.md) · [设计](design.md) · [框架](structure.md) · [现行待办](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/backlog.md#core-04)

**验收从一个人开始。** 写卡台创作一位船夫，采用到世界，再改一次名字。从地图、图鉴、手机和下一轮正文分别找他。每次都能确认这是哪一个人，谁看得见改名，旧称为什么还可能出现在当年的信里。再让他卖出最后一盏船灯，断线重试一次。从显示名到真扣款，检验的是同一套身份、历史和提交规则。

## 十个专题共用一条验收路线

编号沿用旧稿。左列可查原设计和反例，中列给出当前可检查的入口。右列是接替旧路径前要达到的条件。具备入口不代表专题已经完成。

| 设计专题 | 从哪里查 | 怎样算走通 |
| --- | --- | --- |
| [A01 世界与身份](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a01.md) | [身份](../engine/identity.mjs)、[图鉴转移](../engine/atlas-transfer.mjs) | 写卡台、工坊和叙事认得同一实例。同名者分开，跨世界采用可追溯，分叉和重开保全源档 |
| [A02 数据库与统一访问](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a02.md) | [控制器](../engine/controller.mjs)、[定向查询](../engine/workspace-queries.mjs) | 一次打开恢复基线。只查姓名不会把全档交给调用者。改名、删除重建及重载后读数一致 |
| [A03 模块与生命周期](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a03.md) | [维护组](../docs/modules.md)、[工作区生命周期](../engine/lifecycle.mjs) | 每项能力有维护者、依赖和退出动作。重复进入不叠加监听，切档后旧任务无权写入 |
| [A04 命令、事件与调度](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a04.md) | [任务调度](../engine/workspace-program.mjs)、[结算回归](../tests/workspace-settlement.test.js) | 最后一盏灯成交一次。重复送达沿用回执，冲突无半笔扣款。独立任务改变返回顺序仍得同样结果 |
| [A05 字段、公式与模板](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a05.md) | [字段定义](../masters/forms.json)、[参数](../engine/parameter-registry.mjs)、[条件](../engine/condition-engine.mjs) | 同一读数可参加计算、触发、显示和叙述。缺值、零值、互相矛盾与不可唯一反推的值各有明确结果 |
| [A06 工作区与交互](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a06.md) | [玩法表单](../engine/book-tables-ui.mjs)、[更新回归](../tests/workspace-changes.test.js) | 选择对象、预览、保存、撤销与离开沿用共同规则。只刷新受影响的视图，保存冲突保留待处理草稿 |
| [A07 资料、宏、预设与请求](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a07.md) | [预设装配](../engine/native-preset-layers.mjs)、[传输回归](../tests/record-macro-delivery.test.js) | 预览后改一次偏好或字段，下一次实际请求只含本轮获准的新值。主控兼关注人物只注入一次。换时点、撤权后不复用旧结果 |
| [A08 工坊与扩展包](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a08.md) | [世界书登记](../engine/worldbook-registry.mjs)、[玩法表](../engine/worldbook-tables.mjs)、[样式回归](../tests/worldbook-skin.test.js) | 装包能登记自有字段和原表投影，禁用后入口撤销、数据保留。依赖不全或冲突时保住旧版本 |
| [A09 配置、权限与恢复](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a09.md) | [存档库](../tests/archive-shelf.test.js)、[快照](../tests/database-snapshot.test.js) | 删聊天仍能保留获准导出的对象。越权查询无旁路，正式档案缺失时不会由空壳覆盖。诊断可定位且无私文 |
| [A10 迁移与退役](https://github.com/Tisyaofgit/tisya-tavern/blob/bf7d495282de5cd39b142f01182b84bcb0fafc7f/docs/engineering/architecture-a10.md) | [仓库迁移原则](../AGENTS.md)、[手册切换](transition.md) | 同一事实只有一个活跃写入者。旧版本可追溯，显式迁移可预览，替代入口实测通过再移除旧入口 |

## 通用对象装配

从[十二项对照](object-coverage.md)选择已有事实、图和服务。先用[雾中声光](object-models.md)验证多个对象共享一组定义，再用角色视角验证同一记录换人观察后的可见范围。拆出新专项前，先确认现有字段映射、条件、公式、时点和已授权投影确实无法表达目标。

[工作区批读](object-models.md#工作区批量读取)、宏、受限 EJS 与向量条件共用定向读取。对象提供事实和引用。[独立演化与模块批量调用](services.md)已接通工作区。回归要核对跨批读回、相同输入合算、不同实例各自落值、曾获与当前达标分离、重开后不重复结算。旧玩法逐个核对接入点。

## 先核对哪些事实

用[一把伞](tag-directions.md)验证同一标签的多种用途。把两个观测时刻改成一样，只撤下依据不足的趋势描写。再关掉审美方向，时序恢复后叙事词条能重新出现，关闭的引导不回流。

用[渡口样书](dimensions.md)做跨专题检查。世界书为潮高登记含义，图鉴保存读数，调度器按权限取值，条件、公式和状态共用结果。把风速撤权，不能回落到“风小”。再查看同一人物的旧记忆，当前潮位只影响候选顺序，不会改掉旧信里的天气。

1. **从原稿到采用。** 以[创世 68 项](../masters/genesis.json)与[对象十项](../masters/objects.json)定位作者填写位置。世界可以从法则、自然与生命、文明与社会、地方与组织、个体与关系五层查看。层次用来查找和组合，事实归属仍按世界、历史、对象和字段判断。
2. **从采用到改名。** 分别记录改稿前、本档已有变化和新稿差异。对只补口头禅、同字段冲突、重名、同键删建逐一复核。按读者权限确认哪些是世界现值、哪些是当年称呼、哪些属于听说。
3. **从改名到送达。** 查询、公式、状态、宏和页面都从同一修订取材。先让模板预览旧名，再保存新名。核实重载、下一次传输、当前对象摘要及失效订阅。失败后查操作回执，不能靠重放全部动作补救。
4. **从一个世界到另一条历史。** 在成交前分叉。新线可以改变交易，也能按明示授权让重生者带回一段记忆。旧线的余额、任务结算和其他人的见闻仍留在旧线。切换回去检查原线可继续。
5. **从局部替换到退出。** 对照新旧行为及实际读取次数。先接一处已存在的能力，验证启用、停用、恢复与原数据归属。登记旧入口最后一个调用者和最后一项未验条件。联机、多端同步与分块存储分别评估，不能由本地事务测试推断。

## 母版与运行时的交界

[核对工具](../tools/architecture/README.md)区分母版登记、工作区实际存在的列、可写入行位和具体世界书开放的视图。四者不能互相替代。重构专用的[按需表补录](../masters/runtime-supplement.json)指出哪些表属于定义、设置、处理中数据、回执、历史与私页。新增玩法先查现有登记和原子字段，有权复用的先引用。新增原子定义由所属包提供，实例走原事务。

[历史原件索引](sources.md)保留 A01 的 31 节、服务清单、样例与旧证据。日后调整本页，先把设计变化写进[取舍](design.md)，再改对应边界、调用路径和可复查的验收条件。具体进度只登记在现行待办。
