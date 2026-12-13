# 论坛与弹幕的来源提示词对照

2026-12-14 · SOURCE-01、FORUM-01、DANMAKU-01 · [回到玩法与数量设置](forum-danmaku-draft.md)

**待审稿，仅覆盖随正文发送的来源配置和区块归属。** 基于先行版 [ee06db5](https://github.com/Tisyaofgit/tisya-tavern/tree/ee06db5a6a6650eb89ff6213838585409c7965c5)。下文保留完整相关段。现行段来自生产编译器处理合成数据的输出。拟改段是同一场景下的设计样例，尚未接入宿主。

## 同一轮会改变什么

样例保持世界、预设、当轮公开消息、论坛原计数 2、弹幕 8 条、媒体关闭和空主题相同。现行论坛只有一项数量，本例明确将 2 用作主帖目标，并手动分给两个来源各 1 帖。回帖数和分配方式都是新填写的。正式迁移不自动猜测用户原有数字的含义。

| 项目 | 当前 | 拟改 |
| --- | --- | --- |
| 触发与归属 | 每种区块一个配置，重复同一作用域的记录会报错 | 每种区块仍只保存一个配置，内部选多个来源。新论坛或弹幕区块用 source_key 标当轮来源，程序将短码解析到本世界的稳定引用和版本 |
| 可见范围 | 编译器按当前主体可读范围取材，这可能包含其私信 | 先筛已公开的记录和字段，再与各组的渠道、分支、时点求交集。取并集去重后每组只拿授权编号。空集不生成该组 |
| 写作指引 | 共用观众类型和主题 | 逐组填写身份、画风、口吻、关注点、可知范围与字数。话题可以发散，推测不能当成事实 |
| 计数 | 论坛、弹幕各一个数 | 路人 1 帖每帖 2 回，同行 1 帖本轮共 3 回。直播间 5 条、考据组 3 条。另见玩法页的 3 帖算例 |
| 调用与位置 | 随主请求交付 | 仍一次。论坛或弹幕单开时不携带关闭组。都关时不添加来源说明，原有其他区块及尾部三段不变 |

单次生成中，模型仍能读到叙事部分所需的材料。程序能控制进入扩展的字段、证据和结构化引用。不同观众不互相串话还要靠提示词、接收校验和回读核对。疑似越界的扩展留待核对，保住主回复，不自动重发。

## 入口与校验

- `extension-preferences.mjs` 的 `compileExtensionPreferences` 和 `extension-host.mjs` 的 `compilePreferences` 负责 `[EXTENSION.CONFIG]`。拟将两组重复的公开片段收为一份。样例只投影已核为公开的消息类型与正文。
- `extension-host.mjs` 的 `PRESENTATION_PROMPT_CONTRACT` 在本例的 `[RECORD.PRESENTATION]` 仅增加区块来源字段。沿用 `[MEDIA.CALLS]`。`index.js` 的 `turnDirections` 交给宿主沿原路径加入同一轮。正文区块、心声、翻译、流式、推理参数与最后的交付规则均不改。
- 写入依赖 `extension-presentation.mjs` 的区块、条目定义及当轮获准的简表。当前区块表有偏好引用，没有 source_key。新字段、段落锚定与允许写入的行号须另行核对，不能仅靠提示词要求填写。若本轮没有相应授权表或行，则省略相应生成要求，保留正文。跨来源、未知短码和越权引用不得落库。
- 本例完整相关段从 2064 字符变为 2529 字符，差值 +465，含换行。真实令牌增量与模型、材料重合率和来源数有关，尚未实测。下方第二段使用单行 JSON 以便直接对照发送值。
- 验证时分别检查新旧偏好、世界切换、同名来源、并发改动、撤回权限、启停、零条、材料为空、断流和历史快照。确认请求内只出现一次公开片段，主提示词末尾顺序不动。同一模型再核对实际条数、分组语气与信息边界。

## 已核对的边界

在先行版上用合成记录复现了三个行为。第二条同范围论坛配置会报 `TISYA_PRESENTATION_PREFERENCE_AMBIGUOUS`。明确选中当前主体自己能读的私信时，该文本会进入世界观众材料。换作他人的未授权记录则报 `TISYA_EXTENSION_SOURCE_UNAVAILABLE`。本次仅在本地编译，没有把私信发往外部。

现有扩展专项 59 项通过。零条只停用对应区块。模拟追加两次没有重复发送，保留了交付末三段。新方案待实现后再测，特别要验证公开记录中夹带的非公开字段被排除。

## 现行完整片段

```text
[EXTENSION.CONFIG]
{"view":"forum","count":2,"kinds":["forum"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"world":[{"source":{"kind":"record","tableId":"T_DYN_MESSAGE_CONTENT","recordId":"clip"},"role":"world","content":{"visibility":"public","kind":"news","text":"直播全景里，选手走到台侧递出耳返，歌声还在继续。"}}],"audience":[],"rules":["仅使用当前获准材料；来源选择不扩大人物知情或可见范围。","观众模板不是已存在的角色或真实在线人数。","本世界观众只依据该世界已公开或明确获准的信息，不默认在场或已知私密。","内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。","多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。"]}
[/EXTENSION.CONFIG]
[EXTENSION.CONFIG]
{"view":"danmaku","count":8,"kinds":["danmaku"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"world":[{"source":{"kind":"record","tableId":"T_DYN_MESSAGE_CONTENT","recordId":"clip"},"role":"world","content":{"visibility":"public","kind":"news","text":"直播全景里，选手走到台侧递出耳返，歌声还在继续。"}}],"audience":[],"rules":["仅使用当前获准材料；来源选择不扩大人物知情或可见范围。","观众模板不是已存在的角色或真实在线人数。","本世界观众只依据该世界已公开或明确获准的信息，不默认在场或已知私密。","内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。","多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。"]}
[/EXTENSION.CONFIG]
[RECORD.PRESENTATION]
扩展呈现只读取最新版表单。消息子类型记录在 T_DYN_MESSAGE_CONTENT：kind=text|transfer|voice|image|news，正文text，title标题；transfer_ref引用X_FIN_TRANSACTIONS，media_ref引用T_SYS_MEDIA_ASSETS，不复制金额、不创建假音源。小剧场/论坛/弹幕使用 T_DYN_EXTENSION_BLOCKS(kind=theater|forum|danmaku,title,text) 及关联 T_DYN_EXTENSION_ITEMS(block_ref,author_ref,text,floor,quote_floor,at_seconds,deleted)，仅填适用字段。区块与条目的visibility、owner_ref、audience_refs须逐条有真实依据；引用不扩大角色知情。新内容只通过当前授权的 <cells> 表单事务写入，不根据风格偏好冒充事件发生。正文使用〔消息:@record{"kind":"transfer","tableId":"T_DYN_MESSAGE_CONTENT","recordId":"已登记记录ID","snapshotId":"@message"}〕转账记录〔/消息〕；语音/图片可用〔媒体:@record{同样字段}〕标签〔/媒体〕；论坛/弹幕/小剧场可用〔引用:@record{同样字段，tableId为T_DYN_EXTENSION_BLOCKS，kind为forum/danmaku/theater}〕标签〔/引用〕；实际参数仍须标准JSON。@message仅绑定本条已接纳回复的不可变快照，不是最新行。记录须在当前授权的表单事务中实际存在；未知记录不补造；渲染不付款、不发声、不上传或推进时间。原有25类内容标记与引用/媒体语法继续有效。
[/RECORD.PRESENTATION]
[MEDIA.CALLS]
角色立绘｜角色名：情绪名称
条件CG｜CG名称：场景描述
通用表情｜通用表情：表情名
缇斯亚心声｜缇斯亚心声＋n个可选表情名称
只调用当前已绑定且获准的媒体；CG必须已由条件服务判定通过，描述不能替代条件。
[/MEDIA.CALLS]
```

## 拟改完整片段

```text
[EXTENSION.CONFIG]
{"public":{"E1":{"kind":"news","text":"直播全景里，选手走到台侧递出耳返，歌声还在继续。"}},"views":[{"view":"forum","kinds":["forum"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"sources":[{"source":"F1","name":"路人广场","identity":"路过的观众","style":"闲聊盖楼","voice":"口语，爱追问","focus":"临时离开和现场反应","access":"已播全景","evidence":["E1"],"posts":1,"replies":{"mode":"per_post","count":2},"postChars":[60,160],"replyChars":[5,60]},{"source":"F2","name":"匿名业内组","identity":"匿名同行","style":"举证纠错","voice":"先讲具体操作，再争判断","focus":"设备与收音","access":"已播画面和声音","evidence":["E1"],"posts":1,"replies":{"mode":"total","count":3},"postChars":[90,240],"replyChars":[10,100]}]},{"view":"danmaku","kinds":["danmaku"],"media":{"enabled":false,"kinds":[]},"audienceKind":"world_fans","topics":[],"sources":[{"source":"D1","name":"直播间","identity":"直播观众","style":"短句接梗","voice":"脱口而出","focus":"镜头边缘","access":"到当前时点的直播","evidence":["E1"],"count":5,"chars":[2,18]},{"source":"D2","name":"舞台考据组","identity":"多次看演出的听众","style":"踩点讨论","voice":"短评，存疑处留白","focus":"声部和节拍","access":"到当前时点的直播和已发布录像","evidence":["E1"],"count":3,"chars":[6,28]}]}],"rules":["每组只用本组 evidence 列明且已公开到该时点的材料。观众身份、口吻与关注点不增加知情。禁止引用私信、心声、幕后资料、未播内容或其他组独有信息。","按各组画风写不同人，允许误会、纠正、追问和跑题。传闻标明出处，猜测保留疑问。","每帖一个论坛区块，标题与主帖分填 title、text，回帖逐条关联本帖。per_post 为每帖回帖数，total 为本组本轮回帖总数。弹幕按组建区块，逐条对应已播时点或公开段落。","区块的 source_key 填本组 source。各组独立计数，字数区间只计单条可见正文。公开依据不足时少发或省略。","观众模板不是已存在的角色或真实在线人数。","内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。","多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。"]}
[/EXTENSION.CONFIG]
[RECORD.PRESENTATION]
扩展呈现只读取最新版表单。消息子类型记录在 T_DYN_MESSAGE_CONTENT：kind=text|transfer|voice|image|news，正文text，title标题；transfer_ref引用X_FIN_TRANSACTIONS，media_ref引用T_SYS_MEDIA_ASSETS，不复制金额、不创建假音源。小剧场/论坛/弹幕使用 T_DYN_EXTENSION_BLOCKS(kind=theater|forum|danmaku,title,text,source_key) 及关联 T_DYN_EXTENSION_ITEMS(block_ref,author_ref,text,floor,quote_floor,at_seconds,deleted)，仅填适用字段。区块与条目的visibility、owner_ref、audience_refs须逐条有真实依据；引用不扩大角色知情。新内容只通过当前授权的 <cells> 表单事务写入，不根据风格偏好冒充事件发生。正文使用〔消息:@record{"kind":"transfer","tableId":"T_DYN_MESSAGE_CONTENT","recordId":"已登记记录ID","snapshotId":"@message"}〕转账记录〔/消息〕；语音/图片可用〔媒体:@record{同样字段}〕标签〔/媒体〕；论坛/弹幕/小剧场可用〔引用:@record{同样字段，tableId为T_DYN_EXTENSION_BLOCKS，kind为forum/danmaku/theater}〕标签〔/引用〕；实际参数仍须标准JSON。@message仅绑定本条已接纳回复的不可变快照，不是最新行。记录须在当前授权的表单事务中实际存在；未知记录不补造；渲染不付款、不发声、不上传或推进时间。原有25类内容标记与引用/媒体语法继续有效。
[/RECORD.PRESENTATION]
[MEDIA.CALLS]
角色立绘｜角色名：情绪名称
条件CG｜CG名称：场景描述
通用表情｜通用表情：表情名
缇斯亚心声｜缇斯亚心声＋n个可选表情名称
只调用当前已绑定且获准的媒体；CG必须已由条件服务判定通过，描述不能替代条件。
[/MEDIA.CALLS]
```
