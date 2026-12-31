# 从工作区到实际请求

2026-12-31 · CORE-04 · [重构分支 c9d981b6](https://github.com/Tisyaofgit/tisya-tavern/commit/c9d981b6c611dc3a1ae42361284679bfcc21393e) · [工作区读写](workspace-operations.md) · [故事宏](record-macros.md) · [触发与骰子](record-triggers.md)

**同一轮的资料由工作区调度器统一收取、核对和分发。** 存档、全局定义和宿主原文各有自己的来源。预先拼好稳定的部分，正式生成时再绑定本轮数值、命中条目和真实历史。只有传输层看到了对应请求，检查页才能称其为已发出。

## 从一次验票看先后顺序

在测试故事里，把任务名称从“夜航”改为“潮汐号”。进度是 0，达到 1 才展示验票。模板使用 `验票 · <%= macro("简报") %> / <%= macro("计量") %>`。同一轮另有自动检定、世界标签和一条以条件触发的世界书资料。

| 时点 | 发生的事 | 检查依据 |
| --- | --- | --- |
| 预览 | 骰子显示未投，验票还没有出现 | 进度、机会、存档版本和网络请求数都不变 |
| 正式准备 | 自动宏按本轮事实结算，进度变为 1 | 以写入回执重新取故事材料。检定显示两枚骰面、修正、合计和结果 |
| 标签与世界书 | 两个独立机会各成立一次。重复扫描相同世界书条目只认原决定 | 一条自动宏写入和两条机会回执共推进三个版本。两条机会各记一次，不能相互抵消 |
| 交付 | 验票显示“「潮汐号」，1次 / 1次”，命中的“末班船已靠岸。”只出现一次 | 一个 WorldContext、一处已选世界书和一处命中标签。消息与模拟 fetch 读回一致 |

这里的“一次”以来源、权限、阶段和操作身份为准。不同条件、不同机会、同文不同角色、有意重复的原文和第二次真实网络请求都各自保留。队列串行提交有关联的写入，事务仍由原服务负责。宿主在后面取消发送，不会撤销先前已被接受的判定。

## 调度范围与失效

| 消费者 | 入口与可复用部分 | 何时必须重新取得 |
| --- | --- | --- |
| 工作区调度 | `engine/lifecycle.mjs` 的 `preassemble`、`takePreparation` 和 `openContext`。每次访问至多保留一份待用的预装配结果 | 访问改变、超出本轮或取消便释放。未就绪直接按当前资料准备，晚到的结果无权覆盖 |
| 读取与写入 | `engine/host.mjs` 等待本地写队列、配置、全局定义、宏与类型保存。Matrix 写入共用 `enqueue`，在途写通过 `barrier` 汇合 | 确认故事和全局存储标识、修订号与所有者。即使修订号相同，有新存储标识也会拒绝旧输入。传统内存测试存储没有该标识时只能核对修订号 |
| 历史与材料 | 保留 IndexedDB 的冷启动投影。以原文证据及所选楼层位置核对材料，召回只带所需的两张全局表 | 同条数改隐藏位置、改变可见窗口都需重新投影材料。旧版派生缓存自动失效，正式存档格式不变 |
| 预设与动态槽 | `engine/config.mjs` 的 `preparePromptPlan` 先处理启用顺序、配置与输出路由。交付时绑定动态资料。原生预设管理器使用实际启用顺序 | 预设内容、顺序、角色、身份、模板开关或会话变化会拦截。管理器另选一套配置时单独编译。每次合并创作引导使用独立目录 |
| 自定义宏 | 只预编译已启用的只读路由。条件、字段可见性、日历数值、自动指令和骰子保留在对应时点求值 | 自动宏改变故事后重新投影并读取扩展。可继续使用相同版本的定义，数值只取新快照 |
| 扩展和世界书 | `index.js` 的 `turnDirections` 从本轮隔离视图取资料。同一资料书供扩展和扫描共用，按书名合并读取 | 发送核对另读一次，既能发现改书，也不会让一次核对重复加载同一本。正文和附加材料分开验证 |
| 扩展条目 | [按册编译](worldbook-program.md)，共用本轮书源和读者字段。先结算已授权的自动指令，再判断条件、抽取并拼接 | 预览不消耗机会。正式发送复核书源和工作区版本，重试重新核验可见性 |
| 世界书条件 | `worldbook-conditions.js` 同轮共享在途扫描，交叠批次只判新增项。重扫已见条目时核对最新证明 | 条目地址相同但规则、机会或版本变化时拒绝。发送须等已开始的扫描完成。取消、超时和换轮不会借用旧结果 |
| 最终交付 | `payloadReady` 对同一个请求对象的并发回调共享核验。原生模板按原消息身份解除边界，校验通过后才替换请求消息 | 再次调用仍复查来源。校验期间宿主改了消息就保留宿主的版本并拒发。已派发的请求保留独立记录 |
| 请求检查与世界抽屉 | 先读轻量目录，再按请求编号读取选中项。复制与导出前重新取该项。私有响应只在明确查看或导出时取值 | 仅当前账号、故事与聊天能领取对应传输观察。换档后即便请求字节相同也不能代领。结束时释放未派发的观察 |

低内存模式跳过后台预装配。使用散文身份时也不提前固定外部身份资料。完整成品、临时模板标记、宏展开值和私有响应不会被存成下一轮的提示词缓存。

## 模板和写权限

- 自定义叙事模板沿用双花括号及受限的 EJS 风格取值，如 `<%= macro("计量") %>` 和 `<%= dice("侦查").total %>`。现有字段、规则与模板授权仍然生效。
- 原生 EJS 扩展由酒馆运行。缇斯亚先标明消息出处，再收取宿主展开的世界书出口。系统原文、附加资料、历史和工具各保留出处。宏结果在原生展开后按数据插入，档案里形似脚本的文字不会再求值。没有新增脚本执行器。
- 标签包原文仍供作者编辑。普通材料与具名宏不能从世界原表抄出未命中的标签。
- 只有携带本轮许可、基于本轮版本、且不含业务改动的条件机会回执能接续本轮的版本。其他写入走原有权限和比较后提交。手动写入无法借世界书扫描改业务表。
- 组装确认与实际发出是两个阶段。发出前重复处理同一未变请求只保留一份待发记录。观察器读取的是宿主实际提交的消息、工具和脱敏参数。真实重发、另一份请求、改动工具或参数分别记录。不会把网络重发强行吞掉。

## 回包与后续装配

[回包和审核](workspace-operations.md#回包和审核)沿用同一个调度器。一个原生生成的重复结束通知、同一候选的确认和同一审核操作各自在途共享。已提交视图驱动变更订阅、缓存及下一次预装配，仍在待审的改动保留在原有审核流程。

## 复验

`contextAssembly` 只给固定状态与计数。先查 `macroPlanHits`、`promptPlanHits`、`promptCompiles`、`bookReads` 和 `templateMerges`，再看 `checks`、`joined`、`captures`、`reused`。遇到拒发，分别核对 `sourceRejected`、`gateConflicts` 和 `scopeRejected`。不要把私有响应、正文、书名或字段值写入诊断。

```sh
npm run test:build
node tools/check-module-index.mjs
node tools/architecture/audit.mjs --check
node --test --test-concurrency=2 tests/workspace-dispatch.test.js tests/matrix-native-layer-host.test.js tests/record-macro-delivery.test.js tests/worldbook-native-condition-scan.test.js
node --test --test-concurrency=2 tests/matrix-context-recorder.test.js tests/context-inspector.test.js tests/reading-workbench.test.js tests/blank-context.test.js
```

构建检查、模块归属和架构审计通过。38 组继续维护 689 个应用脚本。183 个测试文件去重后覆盖 2,282 项，含相邻回归 1,541 项、其他直接使用编译器或工作区的调用方 685 项、模拟酒馆 56 项。初跑有 1 项失败。仅编译预设、未传动态资料时访问了空值。补齐空对象默认值后，原失败文件 25 项全部通过。再跑 35 个直接调用与联动测试文件，507 项全部通过。本轮覆盖的用例已全部通过，各批无跳过、取消或待办。本轮未跑全部 514 个测试文件。

另以 [3c410161 的原编译器](https://github.com/Tisyaofgit/tisya-tavern/blob/3c410161ad17768ddcc8bc728b77709b0a26b1bf/engine/config.mjs) 为对照。两套顺序，四种人称选择（含默认），有无手写风格覆盖，风格条目开关，以及八组动态资料，合计 256 组。各组预编译后绑定、即时编译的序列化结果都与原编译器相同。另核对省略资料参数的结果，且修改上一份目录不会污染下一份。对照只覆盖编译结果，命中哪些标签和历史资料由实际取材回归另验。

扩展回归可在上述重构提交用下面的命令复跑。第二组排除已经跑过的文件，模拟酒馆单列。

```bash
d=$(mktemp -d)
ls tests|grep -E '^(matrix-(condition|native|preference|context|main-|tags|host|reply|request|section|config|prompt|history|material|work|display)|record-|workspace-|tag-|context-|blank-context|projection|final-projection|history-|inspection-report|database-identity|native-|text-transport|universal-transport|main-response|private-response|journey-mail-|world-reading|.*prompt-boundary|material-|worldline-(story|theater|worldbook)|extension-|worldbook-native|template-|preference-|preset|configuration|builtin-preset|communication|phone-turn-host|phone-host|prompt-ending|reading-workbench|scene-preferences|request-layer|world-drawer)[^/]*\.test.js$'|sed 's|^|tests/|' >"$d/adjacent"
ls tests/shell{,-dispatch,-inspection,-record-macros,-object-types,-archive-shelf}.test.js >"$d/shellfiles"
rg -l 'compilePrompts\(|createMatrixHost\(|createWorkspaceDispatcher\(' tests/ -g '*.test.js' | sort | grep -Fvxf "$d/adjacent" | grep -Fvxf "$d/shellfiles" > "$d/more"
node --max-old-space-size=3072 --test --test-concurrency=3 $(cat "$d/adjacent")
node --max-old-space-size=3072 --test --test-concurrency=2 $(cat "$d/more")
node --test --test-concurrency=1 $(cat "$d/shellfiles")
rm "$d/adjacent" "$d/more" "$d/shellfiles"
rmdir "$d"
```

正式环境待验。选两个临时故事，用真实酒馆启用 EJS 和一条条件世界书。先预览再发送，核对本轮判定数、注入位置、出口文本与请求检查。再做跨窗改书、原生预设切换、同文跨档、取消后重试。Android 另测长档首开、连续发送和峰值内存。合成数据不能代表真机耗时。
