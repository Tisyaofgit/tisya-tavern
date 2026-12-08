# 世界整合包、实时面板与前置区块验收

日期：2026-12-07。范围：候选工作树，不包含外部真实模型、手机或 Android 验收。

## 正式生成物

- `npm run build:extension` 与 `node tools/build-extension.mjs --check` 通过。
- `runtime.js`：489 localModules，6,247,427 bytes，43 externalImports。
- SHA-256：`26c6c9e5e3dcf2082e744155a5e96e0cac59d71722749cda8403e363604f9ee4`。
- `schemas/worldline-pack.schema.json` 可解析；`examples/worldline-pack/minimal.yaml` 经正式解析器读回 1 个角色、1 张表单和 1 个动效。
- `git diff --check` 通过。

## 直接与相邻回归

- 世界包、世界书、ZIP、schema、面板、绑定、图鉴、区块演出、媒体、创意工坊及表单引用／审核集中回归：161 tests，161 pass，0 fail。
- Git、受信程序包、故事包原子 schema 与配置相邻范围：85 tests，85 pass，0 fail。该批与上一批有重叠，不累计为全库。
- 壳层夹具补入真实世界包服务后，首个 APP_READY 精确用例通过；随后完整重跑全部 16 个名称分片。

## 非手机全库

测试目录共 338 个文件，按既定范围排除 30 个 `*phone*.test.js`，实际执行 308 个文件。

首轮从零分片结果为：4657 tests，2608 pass，129 fail，0 cancelled，1920 skipped，0 todo。失败范围为：

1. `matrix-settings-save.test.js` 1 项仍要求已经确认删除的重复“世界图鉴”入口；只修改旧断言，完整文件重跑 14／14。
2. `shell.test.js` 128 项都在初始化前因夹具缺少世界包服务注入而失败；补入真实服务，不删除业务断言。16 个名称分片完整重跑为 2048 tests，128 pass，0 fail，0 cancelled，1920 skipped，0 todo。

生产逻辑未在这两项夹具／断言修正中变化。按完整普通文件结果与壳层重跑替换首轮对应分片，最终有效口径为：

```text
FILES 308（307 个普通文件 + shell.test.js）
TOTAL 4657 tests / 2737 pass / 0 fail / 0 cancelled / 1920 skipped / 0 todo
恒等式：4657 = 2737 + 1920
```

1920 个 skipped 全部是壳层精确名称分片的未选中项，不计入通过。执行环境曾重启并清除临时加载器；从已验证本地归档恢复 Git、依赖和基础预览后重跑，没有把中断进程算作结果。

## TauriTavern 2.5.1 Linux 真实宿主

使用官方 2.5.1、持久化合成工作区和当前运行时。先发现持久目录为新版、冷启动快照仍为旧版的问题；重建快照后，归档内与仓库运行时 SHA-256 均为上述值，进程内实际出现 `worldlineWorkspace／worldDrawer／worldlinePanelRuntime／worldlineStory`。

合成验收：

1. 当前聊天接入 Matrix；尝试直接写实体派生 `name` 被 `DERIVED_WRITE` 正确拒绝，改用人物档案原点＋稳定引用后建档成功。
2. 世界抽屉进入真实“内容包与程序包”页，通过文件输入选择最小 YAML；页面显示 1 条导入差异，底部一次保存。
3. 保存后读回 1 包、1 角色、1 表单、2 资源、1 面板、1 动效；当前故事生成稳定 `T_WORLDLINE_*` schema，全局工作区存在对应 `workshop:` 包记录。
4. `character-dossier` 实际挂载，显示合成主控名称与生命阶段；写入世界扩展字段 `favor=7` 后，同一实例实时显示新值，订阅数保持 1。
5. 青年字段实际命中 `world.hostvalidation:hero.youth`，规则为 `match`；自定义动效 ID 已注册。
6. 通过原生 `addOneMessage` 添加不持久化的合成消息，真实 WebKit DOM 为 2 个前置区块、段号 P6／P7、旧 `reading-paragraph` 为 0。
7. 卸载时原生确认框明确只撤销 1 项贡献并保留故事／聊天；确认后包记录、资源、面板和自定义动效全部撤销。
8. 清理合成人物、扩展状态和世界配置后，实体／档案回 0，面板订阅回 0。未保存的合成区块消息已从内存和 DOM 移除。

上述结果是 Linux 真实宿主＋合成数据，不是外部真实模型、手机或 Android 证据。

## 尚未执行

- 外部真实模型生成质量与区块协议输出验收。
- 手机接入和 Android 实机验收。
- 候选／`main` 发布状态以 Git 远端回读为准，本文件本身不代表已经合并 `main`。
