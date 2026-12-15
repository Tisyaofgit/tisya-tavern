# PERF-09 · 接续步序标记

本页只保留最初三项提案。按后续要求，审阅以[全请求英文步序对照](english-steps.md)为准。

2026-12-15 · [先行版 6238a1e](https://github.com/Tisyaofgit/tisya-tavern/commit/6238a1e82a47777f462988a27c4108bbfeb8c0fa) · [区块读取复现](history-continuation.md)

唯一入口在 engine/history-layers.mjs 的 projectHistoryLayers 和 historyMessage。协议常量为 recent_situation。以同一 Matrix 预设、相同偏好和三条合成消息核对。历史窗口 10，关闭召回，无其他归档。

## 当前实际内容

正常接续时的完整相关段如下。

```xml
<recent_situation>
上轮用户
推开门。

上轮正文
门开了。

风停了。

雨落下。

本轮用户
继续。
</recent_situation>
```

当任务说明中写有单独的正文起始标签，真实正文被跳过，当前完整相关段如下。

```xml
<recent_situation>
上轮用户
推开门。

本轮用户
继续。
</recent_situation>
```

## 拟改全文

正常和能按收稿规则核对的任务示例两种情况都输出以下内容。

```xml
<recent_situation>
[Previous round of input]
推开门。

[Previous round of output]
门开了。

风停了。

雨落下。

[This round of input]
继续。
</recent_situation>
```

真缺段、重号、重复正文或外层无法核对时不填上轮正文，不生成空标题。

```xml
<recent_situation>
[Previous round of input]
推开门。

[This round of input]
继续。
</recent_situation>
```

## 范围和效果

- 接续里的三种步序标记全部改为英文方括号行。保留原有外壳、消息角色、顺序和转义。没有对应内容就省略该项。首次发送只有当轮输入标记和当轮输入。
- “上轮输出”仍只含可用正文。任务说明、锚点、表单、归档和操作选项不会因为标签改名而带入。任务说明里的标签处理与段号规则分开，段号格式以另行确认的范围为准。
- 权限、资料归属、事实采纳、写作指引均不增删。原消息、存档、正文语言、界面文字、XML 输出协议、预设正文与用户结束指令不变。不增加模型请求，无需迁移配置。
- 三个标记齐全时多 60 个字符，实际令牌数取决于模型。漏读修复增加原本应带入的正文。验收核对最终请求中每个标记和对应内容各出现一次。
