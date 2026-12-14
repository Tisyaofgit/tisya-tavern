# 接续时普通连接符误报正文边界

2026-12-14 · PERF-09 · [发现版本 4d694de](https://github.com/Tisyaofgit/tisya-tavern/tree/4d694de87704f13fabbfe5645743645c4b917a3b)

## 复现与原文对照

使用不含私人原文的最小样例。只读检查上一轮回复，沿用相同偏好、会话和本轮命令。提案字段中使用普通半角连接符。

```xml
<reply><body>1 院里响了一声铃。

2 门开了。</body><extra><cells/><vars/></extra><archive/><proposals>【pre】
20：甲&乙</proposals><actions/></reply>
```

旧接续结果，`prepareReviewHistory` 返回 `BODY_UNREADABLE`。

```xml
<recent_situation>
本轮用户
听听门外的动静。
</recent_situation>
```

目标接续结果，原正文完整保留，提案与表单仍不进入接续。

```xml
<recent_situation>
上轮正文
院里响了一声铃。

门开了。

本轮用户
听听门外的动静。
</recent_situation>
```

## 故障与边界

`engine/history-layers.mjs` 的 `historySource` 调用 `extractXMLBody`。检查重复正文时读取尾部文本，默认 XML 处理把裸连接符报为 `TISHA_OUTPUT_XML_ENTITY`。上层捕获所有读取失败并统一报正文不可读。普通收稿原本允许文本中的连接符。使用 20 段、包含署名换行、前后锚点和内嵌表单的合成回复交叉检验，普通连接符导致接续 0 段，换成“和”或合法实体均为 20 段。

拟让只读接续复用已有的普通文本连接符处理。保持闭合、唯一正文、段号、实体、属性、原消息和写入规则，不扩展读取权限、不增加提示词、不触发模型重试。只有此前被该误报排除的完整正文会重新占用对应上下文。
