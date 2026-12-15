# 23–28 · 接续、核验、提交和末条

[回到全区块目录](english-steps.md) · [基线 02699e6](https://github.com/Tisyaofgit/tisya-tavern/blob/02699e63f61061a47cd4edf8dbb6ee89b112ba03/engine/history-layers.mjs) · 仅审阅

按相同消息角色、顺序和设置逐条展开。编号仅供查阅。代码框内保留完整的当前消息及同一条消息拟改的全部内容。

## 23 上轮与本轮接续

`user` · `chatHistory` · 字符差 +60

**当前**

````text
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
````

**拟改**

````text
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
````

## 24 表单归属检查

`system` · `formDeliveryCheck` · 字符差 +23

**当前**

````text
只填有据变更，各表归位一次。cells 写现状；双层历史事件仅写入 archive，逐组首条末标 | Pn。缺依据或引用目标则省略。
````

**拟改**

````text
[Check form ownership]
只填有据变更，各表归位一次。cells 写现状；双层历史事件仅写入 archive，逐组首条末标 | Pn。缺依据或引用目标则省略。
````

## 25 交付核验

`system` · `tisya_flow_gate` · 字符差 +57

**当前**

````text
[FLOW]
@REQUIRE INTAKE_READY

@CHECK.INPUT := @DRAFT对应当前@IN；叙事授权、有效偏好、标签决定与世界校准均已消费，候选内容未提前生效。

@CHECK.OUTPUT := [REGISTRY]要求的区块、顺序、列数、段落编号与空容器完整；<task>只保留公开短结论，锚点已替换为实际内容，应省略的行没有占位残留。


@CHECK.DATA := FOLLOW(@FORM.OWN)；表单字段与[CELL_PROMPTS]一致。

@CHECK.MEDIA := @rendering仅使用[MULTIMEDIA]为对应对象与用途列出的实际ID；心声表情单选，资源缺失与输出残缺不计作沉默。

@CHECK.ASIDES := 心声方向遵循各自开关；沉默方向已省略，其余内容使用@S.persona且不与正文混声。

@REPAIR := 仅修当前@DRAFT的错误；禁止重写全文、另起候选或重复完整核验。

@FREEZE := 核验通过后置 FORMAT_STATUS=PASSED，执行 FREEZE(@DRAFT)。仅此成稿可供@DELIVER_ONCE交付。
@DONE FLOW
[/FLOW]
````

**拟改**

````text
[Validate response]
@REQUIRE INTAKE_READY

@CHECK.INPUT := @DRAFT对应当前@IN；叙事授权、有效偏好、标签决定与世界校准均已消费，候选内容未提前生效。

@CHECK.OUTPUT := [Define response schema]要求的区块、顺序、列数、段落编号与空容器完整；<task>只保留公开短结论，锚点已替换为实际内容，应省略的行没有占位残留。


@CHECK.DATA := FOLLOW(@FORM.OWN)；表单字段与[Load form schema]一致。

@CHECK.MEDIA := @rendering仅使用[Resolve media resources]为对应对象与用途列出的实际ID；心声表情单选，资源缺失与输出残缺不计作沉默。

@CHECK.ASIDES := 心声方向遵循各自开关；沉默方向已省略，其余内容使用@S.persona且不与正文混声。

@REPAIR := 仅修当前@DRAFT的错误；禁止重写全文、另起候选或重复完整核验。

@FREEZE := 核验通过后置 FORMAT_STATUS=PASSED，执行 FREEZE(@DRAFT)。仅此成稿可供@DELIVER_ONCE交付。
@DONE FLOW
[/Validate response]
````

## 26 认领成稿

`assistant` · `tisya_think_commit` · 字符差 +0

**当前**

````text
[COMMIT.READY]
@REQUIRE DONE(FLOW) 且 FORMAT_STATUS=PASSED
@COMMIT := 认领已冻结的@DRAFT，不再新增分析或修订。
@DONE COMMIT.READY
[/COMMIT.READY]
````

**拟改**

````text
[Commit draft]
@REQUIRE DONE(FLOW) 且 FORMAT_STATUS=PASSED
@COMMIT := 认领已冻结的@DRAFT，不再新增分析或修订。
@DONE COMMIT.READY
[/Commit draft]
````

## 27 准备交付

`system` · `tisya_prepare_trigger` · 字符差 +8

**当前**

````text
[PREPARE_STEP]
@REQUIRE DONE(COMMIT.READY)
@PREPARE := 沿用已认领的@DRAFT，直接进入最终交付。
@DONE PREPARE_STEP
[/PREPARE_STEP]
````

**拟改**

````text
[Prepare delivery]
@REQUIRE DONE(COMMIT.READY)
@PREPARE := 沿用已认领的@DRAFT，直接进入最终交付。
@DONE PREPARE_STEP
[/Prepare delivery]
````

## 28 用户结束指令

`user` · `tisya_delivery_warning` · 字符差 +19

这项单列供选择。拟稿在原句前加一行英文标记，最后一句和闭合要求原样保留，末尾不追加步序或伪代码。

**当前**

````text
开始响应吧。
本轮按既定预设与当前输入进行创作、格式化和完整交付，已获授权，直接执行。
特别警告：立即提交完整的格式化回复，一次性交付一个完整的<reply>闭合块以结束。
````

**拟改**

````text
[Deliver response]
开始响应吧。
本轮按既定预设与当前输入进行创作、格式化和完整交付，已获授权，直接执行。
特别警告：立即提交完整的格式化回复，一次性交付一个完整的<reply>闭合块以结束。
````
