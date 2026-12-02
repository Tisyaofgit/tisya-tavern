# 全程逐条定稿恢复验收记录

日期：2026-12-03。

## 原始证据

- 完整会话：11,696 行，持久审计目录 `approved-history/full-conversation.txt`。
- SHA-256：`b6ba29cc0d739f963ecce608c3126bdf74eabf65d6baca3c10002ac3e5bccfb8`。
- 恢复范围：26 个固定提示词条目、49 个配置组、235 个配置选项。后续编译兼容修复不改变用户最后裁定。
- 完整会话只用于审计，不复制到测试 fixture、技能包或私人材料目录。

## 源码与编译验收

- `presets/Tisya-Matrix.json` 与定稿映射逐条比对无差异。
- 26 个固定条目包含 `[RULE.*]`、配置容器、KB、创作引导、输出骨架、多媒体、提案和交付链。
- 235 个选项逐一验证进入实际产物；默认选项、无默认组、开放 KB、自定义扩展、删除槽位和缺失源失败关闭均覆盖。
- 多组同槽宏全部注入后统一清除；`Pref_Narrative`、`Pref_Player`、`Pref_Format` 与 N11-A 译注正确归位。
- 内置预设升级合并同 identifier 的历史摘要，修复“新修订号＋旧正文”。个人补充、角色、顺序、删除槽位和原生设置保留。
- 相邻 15 文件共 133 项通过；内置升级两个文件共 22 项通过；最后三个修复文件共 17 项通过。
- Matrix 与扩展均由正式入口构建，只读 `--check` 通过。当前 `runtime.js`：387 localModules、5,899,448 bytes、43 externalImports。

## TauriTavern 2.5.1 真实宿主

- 使用持久 ready-host、合成 LayoutTester 和 Seraphina，不复制私人资料。
- 强制调用 `installBuiltInPreset(...,{force:true,activate:true})` 后，原生预设管理器读回与当前对象一致。
- 当前内置修订：`6ed74890ef33629d30683abab73767d9a7d3312f09ce5dfb74d659ec2480aa07`，回执 `status=current／active=true`。
- 正式预设 71 条逐 identifier 内容差异为 0；宿主额外 4 条原生条目保留。
- 编译产物确认 `<Pref_Narrative>`、`<Pref_Player>`、`<Pref_Format>`、人称与主控绑定存在，未出现 `@POV` 或 `<StyleResources>` 旧结构。
- 紧凑媒体目录只含实际 ID。`[MULTIMEDIA]` 与 `[/MULTIMEDIA]` 各出现一次，`tisya.mood` 正确列出表情，未出现 type／meaning 元数据。
- 酒馆助手为 `Agent ready / Waiting for a run`，语言环境为 en-US。

## 最终回归

最终非手机全库从零执行：281 文件，4,427 tests，2,537 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0。满足 `4427 = 2537 + 0 + 0 + 1890 + 0`。1,890 个 skipped 均为壳层精确名称分片的未选中项，不计入通过。此前失败、超时和局部通过未拼接进该结果；30 个手机测试文件继续按用户要求排除。
