# 复跑人物采用与写卡台换版

[设计与示例](../../../docs/engineering/person-adoption.md) · [上一个稳定身份试验](../identity/README.md) · [A02 原产品对照](../access/README.md)

在干净产品检出使用 Node 24.24.0 和锁文件的开发依赖。需已有两个分支的修订。手册试验放在临时目录，宿主用合成聊天和内存 IndexedDB。全程不访问真实人物、模型或私人书目。

```bash
set -eu
test "$(git rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
export TISYA_PRODUCT="$PWD"
handbook=$(git rev-parse origin/docs/tisya-engineering-handbook)
tmp=$(mktemp -d)
git archive "$handbook" tools/engineering/{base,store,delta,dispatch,assembly,atlas,identity,access,adoption} | tar -x -C "$tmp"
t="$tmp/tools/engineering"
node --test --test-concurrency=2 "$t"/{dispatch/*.test,base/*.test,store/workspace.test,delta/graph.test,atlas/*.test,identity/*.test,adoption/*.test}.mjs
for name in access/adopt identity/controls identity/trial adoption/trial
do
  node "$t/$name.mjs" "$TISYA_PRODUCT"
done
npm run test:build
node tools/check-module-index.mjs
node --test --test-concurrency=2 tests/{global-object-identity,source-definition-identity,source-definition-closure,workshop-genesis-identity,workshop-genesis-transfer,world-atlas-transfer,database-identity,matrix-identity,matrix-identity-save,user-identity-service,user-identity-origin-recovery,object-archive,object-assemblies,branch-recovery,field-history,matrix-atlas,matrix-atlas-cache,matrix-minimal-forms,matrix-creation-sheets,database-snapshot,character-knowledge-adversarial,inspection-report,worldline-theater-characters,unified-identity-settings,character-knowledge-projection,prompt-boundary}.test.js
git status --short
```

## 2026-12-30 的结果

手册 204 项通过，包含此前 173 项和本次 31 项。产品基线另测 26 份相邻回归，共 312 项通过。两组无跳过。构建校验及 38 组、664 个脚本的归属校验通过。下面四个独立脚本单列。

| 入口 | 预期 |
| --- | --- |
| [原图鉴导入](../access/adopt.mjs) | `peopleAfterSecondImport=2`。改名后再导入同一人，旧入口多建一份。原样保留这个对照 |
| [原人物原点](../identity/controls.mjs) | `ambiguousOnReopen=true`。原宿主允许只改引用造成冲突 |
| [稳定身份](../identity/trial.mjs) | 空档首笔写入 1 次，10 个同名对象共 14 行，原点保护、撤权、重放、旧线拒绝通过 |
| [跨世界联测](trial.mjs) | 含[写卡台四次保存](edition-trial.mjs)。保存 4 次，重开 4 次，工作区原单重试没有新版本。用回读的已审人物和另一存档的角色进入南岸。首次 9 行，名单 4 个位置对应 2 人，主控配置保存 1 次，目标世界成功提交 5 次、通知 5 次 |

联测的五笔是初次采用、当地改名、更新声线、确认双边姓名冲突并更新另一人，以及明确另建。分叉后重复选择已有人物没有再建档。撤回后人数从四人回到三人，同一操作不能跨历史搬用。来源与平行线在目标操作前后分别核整包不变。主控绑定单独走原配置服务。

首轮故障发生在新消息已加入而身份尚未同步时。守卫向外抛出了 `MESSAGE_IDENTITY_MISSING`。试验改成先拒绝失效装配，等同步完成再取新的历史证据。另复现了漏核元数据、跨版恢复字段权限误判、同版快照变化、删后同号重建丢失对应等问题，保留为回归。

## 试验入口与覆盖

| 文件 | 项数 | 关键依据 |
| --- | ---: | --- |
| [edition-links.test.mjs](edition-links.test.mjs) | 4 | 定稿书目、原单、上版沿用、新作品、篡改和撤权 |
| [genesis.test.mjs](genesis.test.mjs) | 5 | 已通过字段、主稿和关联人物、跨版移动、权限与隐藏信息 |
| [shared.test.mjs](shared.test.mjs) | 5 | 原档与来源绑定、锁定真名、派生值及公式排除 |
| [person.test.mjs](person.test.mjs) | 8 | 逐栏判定、争议、私下核对、明确清空、独立实例、旧档、授权与统一报告 |
| [gaps.test.mjs](gaps.test.mjs) | 4 | 字段版本、档案与原点元数据、同版来源变化、删除重建 |
| [bindings.test.mjs](bindings.test.mjs) | 5 | 实际身份服务、改名回读、主控和关注去重、错挂与失权 |

### 受信端边界

- [写卡台](edition-links.mjs)的 `planEdition` 调用原 `planWorkshop`，在同一书目行附带 `metadata.editionLinks`。每次只追加一份定稿。`previous` 选择上一版或明确新作，`from` 选择上一版人物或明确新人。原单重复读取复用首轮分配。`editionResolver` 只返回本次指定条目的人物依据。编排样本与旧稿回读分别见 [genesis-fixture.mjs](genesis-fixture.mjs) 和 [genesis.mjs](genesis.mjs)。
- [跨世界读取](shared.mjs)从已核对所有者和版本头的来源快照解析人物。服务收到 `namespace`、`sourceId`、`version` 和获准字段。来源的最新性和可见性由宿主维护。没有独立角色缓存。
- [采用计划](person.mjs)与[确认入口](../identity/operations.mjs)沿用 `author.objects`。受信服务逐项核 `grant`、覆盖范围、当前源版本及摘要、目标字段授权。另建实例需要独立且可重用的 `copy` 标记。`review` 不派发命令，`compare(position)` 重核后只给授权编辑者展示一人的差异。`ready` 才能确认 `cast.person.adopt({intentRef})`。`reuse` 没有保存动作，`replayed` 取原回执。
- 当地 `metadata.personAdoption` 只保存关联、原点定位和每个已比较栏的摘要与版本。试验的比较基准是最后一次认可的来源。摘要不用于外部文件鉴真。`ADOPTION_REVIEW` 表示依据不足，`ADOPTION_STALE` 表示原决定过期，`ADOPTION_DENIED` 表示访问被拒。
- [本地名单](bindings.mjs)先按当前主控和各关注位置分别核授权，再使用既有 `bindFields`。示范字段为姓名、声线和情境性格。错挂、撤权或切换后整批停止。原服务的 `identitySlots` 只核绑定回读，没有更改发送内容。
- [统一检查](../atlas/diagnostics.mjs)通过 `author.adoptions` 读取预览检查与异常计数及固定结果码。冲突是可处理的业务结果。普通检查不读取差异和档案内容。已测空、正常、异常、不可用、超时、迟到和隐私标记。

本次未跑全仓、真实宿主、外部模型或设备。试验用内存快照及同步失效信号模拟不同存档的授权变化，实际连接的跨设备一致性、旧档映射迁移和多表依赖另验。
