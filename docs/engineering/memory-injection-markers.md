# PERF-09 · 记忆注入分隔标记

2026-12-15 · [基线 02699e6](https://github.com/Tisyaofgit/tisya-tavern/commit/02699e63f61061a47cd4edf8dbb6ee89b112ba03)

范围已收窄到记忆注入。沿用同一预设与偏好，合成一个已确认的记录、一个有段号证据的事件和前后两轮输入。只取匹配的 P1。发送侧每类有内容时才写一次标题，空项连同标题一起省略。

## 当前实际注入

```xml
<history_record>
约定在渡口见面。

统一时间轴召回
e07〈渡口主线〉[雪夜] 第 2 层 P1
青鹭三叩是暗号。
</history_record>

<recent_situation>
上轮用户
推开门。

上轮正文
门开了。

风停了。

雨落下。

本轮用户
青鹭三叩。当时说了什么？
</recent_situation>
```

## 选定的注入格式

```xml
<history_record>
[ARCHIVED_RECORDS]
约定在渡口见面。

[RECALLED_PASSAGES]
e07〈渡口主线〉[雪夜] 第 2 层 P1
青鹭三叩是暗号。
</history_record>

<recent_situation>
[PREVIOUS_USER_INPUT]
推开门。

[PREVIOUS_REPLY_BODY]
门开了。

风停了。

雨落下。

[CURRENT_USER_INPUT]
青鹭三叩。当时说了什么？
</recent_situation>
```

## 标记归属

| 位置 | 作用 |
| --- | --- |
| `[ARCHIVED_RECORDS]` | 已采纳、属于当前范围且经过现有去重的记录 |
| `[RECALLED_PASSAGES]` | 事件命中的原文。沿用原有事件号、楼层和 P 号 |
| `[PREVIOUS_USER_INPUT]` | 上次玩家输入 |
| `[PREVIOUS_REPLY_BODY]` | 上次回复的可核对正文 |
| `[CURRENT_USER_INPUT]` | 本轮玩家输入，按原位置发出 |

只在 engine/history-layers.mjs 与 engine/narrative-recall.mjs 组装 history_record、recent_situation 时分隔内容。engine/review-history.mjs 沿用原来的归档与原文合并顺序。已有的 TimelineSpine、StageSummary、RecalledOriginal 和其他具名材料外壳不重复加标题。原话若恰好独占一行且与保留标题完全相同，仅在发送投影中转义起始括号，避免生成第二个同名分隔行。原始消息和存档不改写。

不新增权限、写作指引、请求或配置迁移。保持同一记忆选取、原文核验、时间线召回、角色可见范围、消息角色与末条指令。示例由 176 增至 257 个 Unicode 字符。该结构区分资料来源与本轮输入，未验证模型长程记忆或召回准确率变化。

[全请求步序稿](english-steps.md)仅作历史方案，本轮不实施。
