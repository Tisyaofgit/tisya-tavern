# A03 至 A10　工程复现实验

[全库路线](../../../docs/engineering/architecture-roadmap.md) · [A02 访问盘点](../access/README.md) · [迁移与退役](../../../docs/engineering/architecture-a10.md)

## 环境和入口

2026-12-30 在 Node 24.24.0、独立产品检出 [f3469974](https://github.com/Tisyaofgit/tisya-tavern/tree/f3469974a8bad4752d06ae69730092b85ed3e702) 上执行。需要 Git、npm 以及产品锁文件中的开发依赖。手册与产品放在两个目录。只在干净、可信的测试副本运行，勿使用安装中的酒馆目录。脚本校验 HEAD 与已跟踪文件的状态，不检查所有未跟踪文件。采用合成输入、模拟宿主或进程内存储，不使用个人存档和 API 密钥。构建检查在产品副本中运行。

```bash
# 当前目录是 docs/tisya-engineering-handbook 分支根目录
product=/absolute/path/to/clean-product
runner=tools/engineering/assembly/verify.mjs
node "$runner" "$product" plan
(cd "$product" && npm ci --ignore-scripts --no-audit --no-fund && npm run test:build && node tools/check-module-index.mjs)
node "$runner" "$product" baseline
node "$runner" "$product" probes
node "$runner" "$product" tests
node "$runner" "$product" compare
```

| 模式 | 读取结果 |
| --- | --- |
| `plan` | 校验基线、文件清单、八个试验的语法。并不运行试验 |
| `baseline` | 原产品的图鉴和关注草稿检查**应当失败**，核对退出码、具体错误和对照组。若产品已修复，应在新版本上另做正向检查，不能把这里的预期失败当作发布条件 |
| `probes` | 分进程执行下表。可追加一个或多个脚本名，省略后缀。例 `probes cycles cutover`。有些脚本断言原问题可复现。出现 `tests 0` 时看脚本自身的断言和退出码，导入的 Node 测试辅助库没有注册测试用例 |
| `tests` | 以文件去重运行同一清单，进程并发上限 2。下表证据来自分组执行后核对去重 |
| `compare` | 重复运行同一组 12 文件，先原版、再直连校验、最后共享解析。使用 Node 的模块钩子进行内存替换，顺序执行三个独立批次 |

## 八个试验各自证明什么

| 文件 | 在本次基线上观察到的结果 | 范围限制 |
| --- | --- | --- |
| [cycles](cycles.mjs) | 静态互依组由 10 个成员减至 2 个，第二次拆分后无静态环。身份入口可达 136 → 69 | 排除三个生成文件。未量测启动速度或动态加载 |
| [lifetime](lifetime.mjs) | 重复就绪维持 43 个订阅。先关界面再退出残留 3，换事件源一组残留 12。捕获原事件源并接回现有释放动作后两组均为 0 | 模拟 DOM、宿主与事件源。不能按这个数字推算设备泄漏量 |
| [settlement](settlement.mjs) | 同一消费四次送达，一次扣减，三次重放。两份不同请求争最后一件，一份成功、一份过期 | 通过业务层及模拟存储进入，四个实际按钮接入仍待验 |
| [field-views](field-views.mjs) | 19 和 0 均保留「潮年」进入正文请求，心声采用「岁」，工坊样本省略年龄。同人多身份完整档一次 | 本地截获请求，另做宏与换算试验，无模型调用 |
| [workspace](workspace.mjs) | 关注草稿在切换、重绘或关闭时有丢失路径。另接现有草稿与离开组件，双击保存只提交一次 | 未替换实际抽屉 |
| [contribution](contribution.mjs) | 同版重装零写入。只改必填时挂载与存储定义不同，移除后原记录与零值保留 | 该扩展表样本，不涵盖所有包和所有版本 |
| [recovery](recovery.mjs) | 六种持久化情形。丢失确认时持久侧已变，内存未变。另核迟到释放和报告失效 | 用受控保存器复现时序，未测真实网络 |
| [cutover](cutover.mjs) | 原版写入两处偏差，候选重开仍为两处。拒写不污染，显式校正后六批操作逐批重开，含维护共七次重放。原版回读姓名与存在性一致。产品原有图鉴检查在候选上两条路径均返回 OK | 同一模拟库、内存替换，限定已知档案和实体。未修改产品，未迁移用户数据 |

## 测试口径

下列组名在 [verify.mjs](verify.mjs) 中对应明确的测试文件，`tests` 和 `compare` 直接取同一份清单。九组均无失败、取消、跳过和待办项。

| 覆盖 | 文件数 | 原版通过 | 与前组重叠 |
| --- | ---: | ---: | ---: |
| cycle · 身份、创作、回稿 | 12 | 178 | 0 |
| system · 宿主、生命周期、诊断 | 20 | 243 | 0 |
| restore · 配置和恢复 | 8 | 85 | 0 |
| settlement · 联动和消息 | 3 | 92 | 4 |
| timeline · 锚线 | 1 | 18 | 0 |
| inventory · 任务和物品 | 2 | 30 | 0 |
| views · 字段和请求 | 11 | 104 | 6 |
| workspace · 工作区和包 | 8 | 95 | 5 |
| drafts · 草稿 | 1 | 4 | 0 |
| 去重后 | **63** | **834** | 已扣除 15 项 |

重复文件依次是 `message-event-scheduler`、`story-dossiers`、`worldline-panel-runtime`。核过不含耗时的用例标题集合。两种依赖调整的 178 项与原版逐项同名且全部通过，不重复计入 834 项。构建检查和模块索引检查通过，索引为 38 组、664 份脚本。前一轮 A02 与本轮有交集，不相加。

**发布仍有阻断项。** 原版 `ATLAS_INDEX_DIVERGENCE` 和 `WATCHLIST_DRAFT_DROPPED` 均复现。此处没有执行全库发布测试、真实宿主、个人旧档迁移、真机、实网联机或模型验收。完整切换条件见 [A10](../../../docs/engineering/architecture-a10.md)。
