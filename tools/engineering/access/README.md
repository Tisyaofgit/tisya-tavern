# A02　用合成数据复跑读取与提交

[设计](../../../docs/engineering/architecture-a02.md)　·　[观察和限制](../../../docs/engineering/architecture-a02-evidence.md)

工具放在工程手册分支，运行时从参数指定的可信产品检出载入模块。不会接入真实用户档案、模型或原生书。工具不会随产品构建。`inventory` 调用产品现有的 git 盘点工具，使用干净检出。其余每项在独立 Node 进程运行，避免计数时暂时包裹的原型影响其他测试。

在手册仓库根目录，用 Bash 传入另一份产品检出的绝对路径。基线使用 Node 24.24.0。`npm ci` 只在专用测试检出安装依赖。

```bash
set -eu
product="${PRODUCT:?请将 PRODUCT 设为独立产品检出绝对路径}"
test "$(git -C "$product" rev-parse HEAD)" = f3469974a8bad4752d06ae69730092b85ed3e702
test -z "$(git -C "$product" status --porcelain -uno)"
(cd "$product" && npm ci --ignore-scripts --no-fund --no-audit)
dir=tools/engineering/access
node "$dir/inventory.mjs" "$product"
for probe in adopt storage narrative scope phone phone-forms books projection
do
  node "$dir/$probe.mjs" "$product"
done
```

| 脚本 | 检查范围 |
| --- | --- |
| [inventory](inventory.mjs) | 复用产品审计，额外输出源码级线索、各组命中数、交集和逐文件清单 |
| [adopt](adopt.mjs) | P01、工坊、导入、改名、再采用、长名、草稿与冷开 |
| [storage](storage.mjs) | 真实适配器和内存 IndexedDB。五人一改，计整包读写、姓名处理、回执和持久索引分歧 |
| [narrative](narrative.mjs) | 合成请求与模拟 DOM。主控兼关注、两条改名链、标题与对话候选 |
| [scope](scope.mjs) | 独立段落授权与证据，异步切聊、改写历史前后对照 |
| [phone](phone.mjs) | 小手机通讯录与本地短信，内存提交计数，私人备注不外发 |
| [phone-forms](phone-forms.mjs) | 两类手机投影的称呼来源及下层函数依赖的绑定校验 |
| [books](books.mjs) | 本地提交与模拟书同步、重试、损坏、显式旧快照导回 |
| [projection](projection.mjs) | 独立算法试验。固定引用，末态对照全量计算。只使用 Runtime 与索引函数 |

**基线反例有意断言现状。** `adopt`、`storage`、`narrative`、`phone` 记录当前实际差异。产品修复后请在新基线上改为断言预期行为，保留本提交复跑旧行为。字节数、姓名提及数和用时为观察数据。正式验收以实际读者能看到的值、边界和回执为准。

### 相邻测试

```bash
(
  cd "$product"
  node tools/check-module-index.mjs
  node tools/architecture/field-check.mjs
  suite=(
    database-identity database-snapshot idb-framework
    matrix-atlas matrix-atlas-cache matrix-identity
    matrix-identity-save matrix-host-lifecycle matrix-legacy-write-boundary
    matrix-message-identity-boundary matrix-native-preset-layers matrix-narrative-source-policy
    matrix-request-layers phone-database-host phone-database
    phone-directory phone-workspace phone-progressive-database
    phone-life-social preference-persistence state-linkage
    story-dossiers workshop-genesis-identity workshop-genesis-transfer
    workshop-genesis-materials workshop-service workshop-atlas
    world-genesis-dossier world-atlas-transfer world-atlas
    worldline-package-workspace projection-cache final-projection-cache
    workspace-tasks user-identity-service user-identity-page-save
  )
  files=()
  for name in "${suite[@]}"; do files+=("tests/$name.test.js"); done
  node --test --test-concurrency=3 "${files[@]}"
  node --test tests/chat-archive-book.test.js
)
```

以下两条旧反例在本基线上各自退出 1。分开运行并核对错误码，不能只凭非零退出就判定成功复现。

```bash
(cd "$product" && node tools/architecture/atlas-check.mjs)
```

预期 `ATLAS_INDEX_DIVERGENCE`。同一键先删除后新建，增量索引与重算不同。

```bash
(cd "$product" && node tools/architecture/watchlist-check.mjs)
```

预期 `WATCHLIST_DRAFT_DROPPED`。未显式保存的关注勾选在切互动后消失，对照组先保存则保留。
