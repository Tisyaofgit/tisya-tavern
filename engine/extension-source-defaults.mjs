// Plain text is shared by the installed book and the editor. Decode only on demand.
export const SOURCE_PACK_ENTRY='audience.basic';
export const SOURCE_PACK_YAML=`# 在「世界 → 扩展」选用。复制为自用包时改 id，更新同一包时递增 version。
# realm 选高维或同世界。members 可混选，例如 [玩家, 读者, 观众, 同世界人物]。
# 论坛和弹幕可在 identity 补充身份，在 layout 选择跟随区块、紧凑或舒展。
# 小剧场在 direction 写内容方向，每轮用一套。成员不改变角色范围。
# 不在这里填写启停、授权、秘密或剧情。
format: tisya.worldline-pack/1
id: tisya.audience.basic
version: 1.0.0
name: 缇斯亚基础来源
entries:
  extension_sources:
    - id: forum_higher_player
      view: forum
      name: 二周目茶馆
      realm: 高维
      members: [玩家]
      style: 聊选择与代价
      voice: 像通关后交换心得，意见可以相左
      focus: 刚才还有哪些走法
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_higher_reader
      view: forum
      name: 追更楼
      realm: 高维
      members: [读者]
      style: 连载考据
      voice: 引一句原话，再接自己的猜测
      focus: 旧线索与前后照应
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_higher_viewer
      view: forum
      name: 散场谈
      realm: 高维
      members: [观众]
      style: 镜头讨论
      voice: 各自说清看见了哪一秒
      focus: 视线与动作的错位
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_higher_local
      view: forum
      name: 幕外同席
      realm: 高维
      members: [同世界人物]
      style: 人物看回放
      voice: 沿用各人的称呼和立场，只谈展示过的片段
      focus: 同一件事的不同理解
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_world_player
      view: forum
      name: 队伍布告板
      realm: 同世界
      members: [玩家]
      style: 队内复盘
      voice: 按参与者的经历互相补充
      focus: 谁在何处做了什么
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_world_reader
      view: forum
      name: 本地读报会
      realm: 同世界
      members: [读者]
      style: 来信讨论
      voice: 只据本地已公开的文字追问
      focus: 公开报道中的分歧
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_world_viewer
      view: forum
      name: 现场看台
      realm: 同世界
      members: [观众]
      style: 同场见闻
      voice: 报出各自所在位置，允许视角不同
      focus: 现场看见和听见的事
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: forum_world_local
      view: forum
      name: 街巷闲谈
      realm: 同世界
      members: [同世界人物]
      style: 本地传闻
      voice: 依人物关系称呼，转述交代从哪儿听来
      focus: 各自亲历或获准知晓的事情
      posts: 1
      distribution: per_post
      replies: 4
      postMin: 60
      postMax: 160
      replyMin: 5
      replyMax: 60
      show: 10
      showReplies: 30
    - id: danmaku_higher_player
      view: danmaku
      name: 手柄没放下
      realm: 高维
      members: [玩家]
      style: 短促催场
      voice: 盯操作，别替人按键
      focus: 差一点错过的时机
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_higher_reader
      view: danmaku
      name: 翻页团
      realm: 高维
      members: [读者]
      style: 抢先圈词
      voice: 短句接话，分清伏笔和猜测
      focus: 一闪而过的细节
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_higher_viewer
      view: danmaku
      name: 前排观众
      realm: 高维
      members: [观众]
      style: 现场反应
      voice: 一眼一声，允许跟着喊
      focus: 画面边角的变化
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_higher_local
      view: danmaku
      name: 人物观影席
      realm: 高维
      members: [同世界人物]
      style: 角色短评
      voice: 按各自的口头习惯接话
      focus: 当事人留下的可见痕迹
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_world_player
      view: danmaku
      name: 队内频道
      realm: 同世界
      members: [玩家]
      style: 协作喊话
      voice: 报位置和动作，不替队友决定
      focus: 看得到的现场变化
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_world_reader
      view: danmaku
      name: 连载旁批
      realm: 同世界
      members: [读者]
      style: 页边短评
      voice: 像在同城刊物边上随手批字
      focus: 已经刊出的句子
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_world_viewer
      view: danmaku
      name: 看台齐声
      realm: 同世界
      members: [观众]
      style: 现场喝彩
      voice: 只跟着眼前变化起哄或追问
      focus: 场上发生的那一瞬
      count: 12
      min: 2
      max: 18
      show: 24
    - id: danmaku_world_local
      view: danmaku
      name: 身边人
      realm: 同世界
      members: [同世界人物]
      style: 人物即时反应
      voice: 用本人的说话习惯各说一句
      focus: 身边人的反应
      count: 12
      min: 2
      max: 18
      show: 24
    - id: theater_higher_player
      view: theater
      name: 差一手
      realm: 高维
      members: [玩家]
      direction: 从玩家回看操作的角度，写同伴刚才替人留出的退路。只写已经发生的那一手。
      cast: interaction
      timeline: current
      length: 300
    - id: theater_higher_reader
      view: theater
      name: 翻回前页
      realm: 高维
      members: [读者]
      direction: 从读者记得的一处旧细节切入，补写当事人当时怎么把一件东西收好。
      cast: interaction
      timeline: past
      length: 300
    - id: theater_higher_viewer
      view: theater
      name: 镜头一偏
      realm: 高维
      members: [观众]
      direction: 从观众容易看漏的角落起笔，跟着另一位在场者写完同一瞬。
      cast: interaction
      timeline: current
      length: 300
    - id: theater_higher_local
      view: theater
      name: 散场未走
      realm: 高维
      members: [同世界人物]
      direction: 把一位角色置于幕外回看自己的旧事，写他在哪个细节停下。观影记忆不带回正篇。
      cast: interaction
      timeline: past
      length: 300
    - id: theater_world_player
      view: theater
      name: 队友那边
      realm: 同世界
      members: [玩家]
      direction: 从一名同队参与者的立场，写他在配合时怎样看懂刚才的手势。
      cast: interaction
      timeline: current
      length: 300
    - id: theater_world_reader
      view: theater
      name: 折角
      realm: 同世界
      members: [读者]
      direction: 让角色重读一份当时已经公开的文字，写他为什么在那一页折角。
      cast: interaction
      timeline: past
      length: 300
    - id: theater_world_viewer
      view: theater
      name: 后排
      realm: 同世界
      members: [观众]
      direction: 从一位在场者的位置写眼前的遮挡，交代他真正听清了哪半句。
      cast: interaction
      timeline: current
      length: 300
    - id: theater_world_local
      view: theater
      name: 各有各忙
      realm: 同世界
      members: [同世界人物]
      direction: 跟一位已离场的关注人物走一小段，写他此刻手上的事。场内消息须有来路。
      cast: followed
      timeline: offstage
      length: 300
`;
