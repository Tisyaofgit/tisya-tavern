# 无归属层内容最终化与真实发送验证

日期：2026-12-04

## 范围与隐私

- 修复无消息归属、但最终请求仍含 `<rule>`、`<tisya>` 或 `<DreamMaterial>` 层内容时，模板捕获前可能跳过最终化的问题。
- 使用独立 TauriTavern 2.5.1 测试副本、宿主自带合成角色和本机合法 `<reply>` 回放；不包含用户角色卡、聊天原文、外部模型密钥或私人材料。
- 本证据是真实 Linux 宿主＋合成模型回放，不是外部真实模型、手机或 Android 验收。

## 根因与修复

- `getChatProjection()` 原先只在存在待归位随机资料边界时调用 `finalizeMessages()`。无归属消息即使已经包含需要最终化的层内容，也可能提前返回，使 `captureTemplatePayload()` 找不到 `finalizedCompiled`。
- `engine/native-source-layers.mjs` 现在分别判断 `unplaced` 与 `needsFinalization`：实际存在待归位资料或层内容时必须完成最终化；纯无资料的其他预设完成仍可保持原文。
- 未完成原生资料边界、未归位内容和预设未最终化检查没有关闭，也没有伪造已展开预设或修改模板契约绕过错误。
- `tests/matrix-native-source-layers.test.js` 新增真实 `ChatCompletion` 回归，验证无归属 `<rule>` 内容在模板捕获前进入最终化回调。

## 宿主传输排查

- 最新修复前，测试宿主一度停在 `dispatch.stage = host-fetch`，但本机回放没有收到对应 completion。抓取原生请求后确认已经调用 `generate_chat_completion`，不是仍停在插件预处理。
- 第一个独立卡点是 TauriTavern 的 GTK「Allow custom endpoint?」授权框。该对话框不在 WebView DOM 内，未确认时原生请求一直等待。只对明确认识的本机受控回放端点执行「Trust & Connect」，没有在生产代码绕过宿主授权。
- 第二个独立卡点是测试连接沿用了 `custom_api_format = openai`，宿主后端明确拒绝并要求 `openai_compat`。修正测试连接配置后请求成功；没有放宽插件或宿主校验。
- 曾用旧运行文件完成一次生成，但文件哈希与最新候选不一致，因此该次结果只用于定位，不计作最新候选验收。

## 最新候选真实发送结果

- 隔离宿主中的 `runtime.js` 与当前正式构建 SHA-256 均为 `111c858890dd8ec0e9456e882ee72f8e4ff9db3c954e2c9c8b9d7969b026d073`。
- 重新载入最新运行文件、恢复正常连接后，通过页面实际可见的 `#send_but` 发送「请继续当前场景」。聊天数组由 6 条增至 8 条，依次新增一条用户消息和一条 assistant 回复。
- 本机回放 completion 计数由 2 增至 3，最终请求含 34 条消息；宿主请求日志 `ok = true`、`source = custom`、`stream = false`。
- assistant 正文包含合法 `<reply>` 信封和「链路测速」标题，已写入权威聊天 JSONL；最后一行带引擎归属元数据。页面输入框已清空，`#send_form` 不再处于生成状态，`Tisya.matrix.isBusy() = false`、`active() = true`。
- 该结果证明最新候选可在真实 TauriTavern 2.5.1 中经正常发送入口完成请求、接收回复和落盘，不声称外部真实模型已经验收。

## 构建与回归

- 正式 `npm run build:extension` 与 `npm run build:extension -- --check` 通过：388 localModules、5,920,801 bytes、43 externalImports。
- 原生源层直接套件：32 tests／32 pass／0 fail／0 cancelled／0 skipped／0 todo。
- 最终非手机全库由统一编排器从零执行：287 文件，4,447 tests，2,557 pass，0 fail，0 cancelled，1,890 skipped，0 todo，退出码 0，满足 `4447 = 2557 + 0 + 0 + 1890 + 0`。1,890 个 skipped 均为 `shell.test.js` 精确名称分片的未选中项，不计入通过；30 个手机测试文件按用户要求排除。
- 第一次全库在执行环境项目级中断时消失，没有退出码且 `.git`／`node_modules` 同时丢失，不计入结果。仅从本地归档恢复 Git 元数据与依赖、经正式入口重建缺失预览后，重新执行上述完整第二轮；没有拼接两轮计数。
