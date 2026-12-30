# 重做前服务盘点与小范围对照

[实施分工](../../../docs/engineering/rebuild-plan.md) · [数字和边界](../../../docs/engineering/rebuild-services.md) · [原有回归](../assembly/README.md)

以下命令使用 Node 24.24.0、Git 和两个独立目录。产品固定为 `f3469974a8bad4752d06ae69730092b85ed3e702`，仅用可信、干净的测试检出。校验已跟踪文件，不扫描用户酒馆目录、私人存档或真实 API。静态扫描额外使用 Acorn 8.15.0，装在临时目录即可，不改产品依赖。

```bash
# 在工程手册根目录下设置这两个变量
tool="$PWD/tools/engineering/rebuild"
product=/absolute/path/to/clean-product
tmp=$(mktemp -d)
cp "$tool/services.mjs" "$tool/host-groups.json" "$tmp/"
npm install --prefix "$tmp" --ignore-scripts --no-save --no-package-lock --no-audit --no-fund acorn@8.15.0
cd "$product"
npm ci --ignore-scripts --no-audit --no-fund
node tools/check-module-index.mjs
npm run test:build
node "$tmp/services.mjs" "$PWD" > "$tmp/services.json"
node -e 'console.log(require(process.argv[1]).count)' "$tmp/services.json"
for p in boundaries notify ; do
  node "$tool/$p.mjs" "$PWD"
  node --import "$tool/trial.mjs" "$tool/$p.mjs" "$PWD" --trial
done
```

## 读盘点结果

- [services.mjs](services.mjs) 先使用产品 `tools/architecture/audit.mjs` 的文件集合与依赖边，按语法树查具名导入、直接调用、声明和对象键。单独实例化一次产品宿主，核对实际成员类型。`count` 是口径总表。`groups` 按维护组给出源文件数、跨组进出、示例回归。`files` 给出 651 份源码的归属与可达入口。两者的依赖数沿用 661 个图节点，文件数排除生成物。
- `services` 按公开名后缀列 13 个函数，`assembly` 是入口 70 处直接工厂调用，按来源和导入名去重为 68 个。`insideFunction` 只反映词法位置。该统计不解析同名遮蔽、动态字符串、别名转存后调用、跨文件间接调用及第三方。已按定义和调用点逐项检查显式服务。入口中普通辅助函数也可能以 create 开头。
- `api` 列配置分类、世界登记、原生权限、包贡献、全局键。`publicReads` 仅列形如 `obj.Tisya.x` 的直接读取线索。`exposed` 按宿主成员列类型、直接转发和入口访问位置。`writes` 是宿主文件内部显式持久提交调用。`hostPlan` 来自[用途分组](host-groups.json)，只用于规划，运行时不加载。盘点器检查归属无遗漏、无重名。
- [boundaries.mjs](boundaries.mjs) 用生产宿主、合成状态和 fake-indexeddb 核第一次图鉴准备、拒写、重开、普通引用及 JSON 引用、错误旧值修复。对照里直接写一份坏样本，证明仅改配置服务仍有遗漏。
- [notify.mjs](notify.mjs) 跑真正的历史提炼、预览、确认、重放和退订。只计正式确认阶段，分别统计持久提交、修订增量、事件数、宿主通知和档案回调来源。
- [trial.mjs](trial.mjs) 只在本次 Node 进程中替换已核对的两个确切片段。配置验证改为读取拟提交的记录。图鉴仅在表单组合处停止本地重复注册，独立提炼支持的回调保留。保留内存中的旧集合与清理代码便于缩小变量，生产实现仍需消除已证实无用的路径。切勿在酒馆加载此脚本。

两支试验的原版判据要求已知问题出现。退出成功表示观测符合预期。对照版单独要求通知一次、无效配置拒绝和旧绑定可修。原版缺互动目标到达宿主后报 `REFERENCE_MISSING`，对照版提前报 `WORLDLINE_TARGET_MISSING`。正式实现要检查依赖原错误码的调用方。

## 相邻回归

在上面的产品目录执行，使用 Bash。

```bash
files=(tests/{matrix-atlas,matrix-atlas-cache,matrix-foundation-intake,history-batch,matrix-condition-service,worldline-journey,turn-review-host,world-drawer,worldline-package-workspace}.test.js)
node --test --test-concurrency=2 "${files[@]}"
node --import "$tool/trial.mjs" --test --test-concurrency=2 "${files[@]}"
```

2026-12-30 记录见 [CORE-04](../../../docs/engineering/backlog.md#core-04)。原版与隔离版各 108 项通过，无失败、取消、跳过和待办项。逐项核对用例标题相同，数量不累加。当前仅有隔离复现、原产品构建与相邻回归，不覆盖真实宿主、外部模型、Android、实网协作、个人旧档和发布全量验收。
