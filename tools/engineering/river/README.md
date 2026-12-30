# 燕子过河 · 复跑 A01-28 至 31

[设计与验收](../../../docs/engineering/architecture-a01-31.md#verify) · [活待办](../../../docs/engineering/backlog.md#core-04)

在手册分支根目录用 Node 24.24.0 运行。仅用合成数据。第一个命令无需产品，第二个命令需要本地已核实的 [产品检出 f3469974](https://github.com/Tisyaofgit/tisya-tavern/tree/f3469974a8bad4752d06ae69730092b85ed3e702)，第三组在该产品检出运行相邻测试。无需模型、宿主、网络连接或外部依赖包。

```bash
node tools/engineering/river/verify.mjs
product=/path/to/tisya-tavern
git -C "$product" rev-parse HEAD
node tools/engineering/river/baseline.mjs "$product"
(cd "$product" && node --test --test-concurrency=4 tests/{actor-registry,archive-lifecycle,branch-recovery,character-knowledge-adversarial,character-knowledge-projection,effect-runtime,event-chain-identity,event-memory,event-pools,event-relation-identity,evidence-lists-holdings,fate-effects,fate-turn,forum-interactions,global-object-identity,initialization-worldline,knowledge-atlas,knowledge-disclosure,knowledge-evidence,knowledge-retrieval,knowledge-revisions,matrix-memory-archive,matrix-memory-flow,message-event-scheduler,narrative-evidence,narrative-material-rebuild,offstage-life,organization-mandates,phone-clock-integration,phone-life-full,phone-life-social,quest-events,relation-attitudes,rule-references,state-linkage,tag-conditions,timeline,world-genesis-dossier,world-operations,worldline-git,worldline-story}.test.js)
```

- `simulation.mjs` 是固定场景的独立试演。调整 `settings` 内的选项可以重演一天。四个受限视角只从各自取得的片段读取。全场对照包含合成幕后信息。标识和效果按一班船、一份需求、一案一名额设计，不能用作正式持久化或权限验证。
- `verify.mjs` 穷举条件组合，把直达结果与逐时点 JSON 重开对照。比较有效事件、顺序、效果、等待和时刻，忽略不同的操作批次。另验错误重放、选择分叉、失败不污染原对象、提早知道姓名和阈值计算。预期 `cases=4608`、`views=129024`、`forks=1080`、`checks=37820`。组合数量包含没起作用的选项，不代表有这么多独立剧情。
- `baseline.mjs` 在内存中调用真实产品模块。前半部分刻意断言当前反例，包括无关角色可读传闻、两案同来源分别签发、分段漏触发、初始进度偏移及异线混合内存的在场判断。修复后相应断言应失效，不能拿脚本退出成功当成产品正确。末段只复用产品 Timeline，整数累计是另写的对照方案。预期 `verified=2400`。
- 41 份相邻回归在指定版本合计 518 项通过。与反例的合成数据、独立试演、离线浏览器各自计数。模型和真实设备另验。
