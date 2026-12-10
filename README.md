# 缇斯亚历史候选 · 叙事与运行时

这里保留每条原分支的完整提交和历史，用于复验与回溯。产品开发入口见[工程索引](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/README.md)。

| 原分支 | 原提交 | 内容与复用关注点 |
| --- | --- | --- |
| `checkpoint/alpha32-recovery-20261013` | [`07ba47f`](https://github.com/Tisyaofgit/tisya-tavern/tree/07ba47fe4aa6d32f86a74772766c41d897f26f5a) | 27 个早期创世／规则／候选／偏好／重骰提交，21 个缺路径。含原点选择、来源锚点、角色草稿与跨会话守卫的旧实现。 冻结。只迁移仍缺的具体规则，当前表单与权威来源继续沿 Matrix。 |
| `codex/memory-archive-acceptance-20261017` | [`1024078`](https://github.com/Tisyaofgit/tisya-tavern/tree/1024078aeee55be91bcd518d9d14557668c15c91) | 旧表单与档案快速链、角色知情、四工具归档整合，以及坏输入隔离试验，53 个缺路径。 以可复现缺口筛选夹具，现有归档链继续作为生产入口。 |
| `codex/w35-native-fullflow-fixes` | [`dedd4ce`](https://github.com/Tisyaofgit/tisya-tavern/tree/dedd4ce72e6d51511efc7b44153e6811a2a4125c) | 原生开局人物选择、图鉴映射、晚到初始化不盖掉用户导航，以及可恢复测试台，187 个缺路径多为证据和测试台。原记录未完成端到端宿主验收。 用现行宿主跑同一场景，迁仍可复现的行为保护。其余作为历史证据。 |
| `codex/w78-format-tolerance` | [`040638e`](https://github.com/Tisyaofgit/tisya-tavern/tree/040638ea83a887ec2960741701513ae4d856aee1) | 格式容错、英文语义和质量／响应速度设置试验，含冻结预设及模型夹具。 如确有缺口，提出逐条提示词与解析器差异，用户定稿后再接。 |
| `work/onepass-w56` | [`06a5b75`](https://github.com/Tisyaofgit/tisya-tavern/tree/06a5b75f7c9321416b4d14cb3137a9e3a21a6069) | 单回复流程旧实现，保留两份创作摘要、独立表单和进度测试。 用当前装配和解析覆盖同类行为，保存仍独有的验证例后可清理。 |

查看原文件可打开对应提交树。恢复原分支可在该提交上创建同名分支。
