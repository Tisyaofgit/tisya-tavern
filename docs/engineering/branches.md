# 分支与历史候选

2026-12-18 · [main 发布与先行版性能对照](audience-performance.md)。主线 ce5eb4c 和上一先行版 d26a069 的文件树相同。先行版 afd7cde 保留新版论坛与弹幕。

2026-12-11 · 当时的产品核对基线为 `main` 的 `5dfceed`。旧候选按用途归档，每条原分支保留完整提交及祖先。历史候选的后续功能复验列在[当前待办](backlog.md)。

## 工程及资源入口

| 分支 | 用途 |
| --- | --- |
| [`main`](https://github.com/Tisyaofgit/tisya-tavern/tree/main) | 上一次可运行的回退标准。 |
| [`preview/tisya-next`](https://github.com/Tisyaofgit/tisya-tavern/tree/preview/tisya-next) | 唯一先行产品测试分支。 |
| [`docs/tisya-engineering-handbook`](https://github.com/Tisyaofgit/tisya-tavern/tree/docs/tisya-engineering-handbook) | 工程索引、蓝图、待办、设计依据和工作流。 |
| [`assets/worldline-images`](https://github.com/Tisyaofgit/tisya-tavern/tree/assets/worldline-images) | 世界图片资产包入口，原提交 `a270a61`。 |
| [`assets/worldline-audio`](https://github.com/Tisyaofgit/tisya-tavern/tree/assets/worldline-audio) | 世界音频资产包入口，原提交 `e91c73b`。 |
| [`resources`](https://github.com/Tisyaofgit/tisya-tavern/tree/resources/font) | 阅读字体分片和许可证入口，原提交 `cfc9d8c`。 |

## 历史归档

- [Matrix、世界与来源](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/matrix-world) · 4 条原分支
- [叙事与运行时](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/narrative-runtime) · 5 条原分支
- [视觉回溯标签](https://github.com/Tisyaofgit/tisya-tavern/tree/archive-visual-r5) · 1 条原分支
- [手机](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/mobile) · 1 条原分支

| 原分支 | 原提交树 | 归档 | 独有内容与后续复验 |
| --- | --- | --- | --- |
| `candidate/p4-framework-unification-20261127` | [`a66c40c`](https://github.com/Tisyaofgit/tisya-tavern/tree/a66c40cde5d0544c309ca7d901b97016ab106da5) | [`archive/matrix-world`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/matrix-world) | 世界媒体与旅程、表单前向引用、整合包与面板、歌单与三合一存档的候选。56 路径与 `main` 同字节，49 路径已在主线继续变化，主线没有缺少候选新增路径。 主线以当前世界／旅程实现为准。候选优先作为验收回溯，核出具体行为缺口才移植。 |
| `candidate/matrix-integration-20261106` | [`a11747c`](https://github.com/Tisyaofgit/tisya-tavern/tree/a11747cc24ec3cad18f50b1701718b43ce01ba9d) | [`archive/matrix-world`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/matrix-world) | 早期 Matrix 组合、独立身份和源归属，附 51 个 `main` 缺少的独立路径，主要是审计夹具、差异日志及验证快照。 只存确有复现用途的证据，避免恢复早期产品组合。 |
| `work/source-character-use-20261113T111142Z` | [`70380aa`](https://github.com/Tisyaofgit/tisya-tavern/tree/70380aa0f67949d7dbce70a9753fe345eb173be3) | [`archive/matrix-world`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/matrix-world) | 把来源角色用途贯穿审阅创建与持久绑定，独有两个浏览器夹具，另改动身份 UI、引擎及回归。 优先核应有用途字段和冷重开。迁仍缺的回读保护与夹具。 |
| `work/unified-sources-20261113T102525Z` | [`54b3970`](https://github.com/Tisyaofgit/tisya-tavern/tree/54b3970028448d509b8422548ce1fb748b8f5683) | [`archive/matrix-world`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/matrix-world) | 世界书采用、故事偏好与共享条件扫描的早期纵切。独有方案、偏好来源模块和测试 4 路径。 对照现行世界书作用域和条件引擎，移植仍缺的来源所有权与验收用例。 |
| `checkpoint/alpha32-recovery-20261013` | [`07ba47f`](https://github.com/Tisyaofgit/tisya-tavern/tree/07ba47fe4aa6d32f86a74772766c41d897f26f5a) | [`archive/narrative-runtime`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/narrative-runtime) | 27 个早期创世／规则／候选／偏好／重骰提交，21 个缺路径。含原点选择、来源锚点、角色草稿与跨会话守卫的旧实现。 冻结。只迁移仍缺的具体规则，当前表单与权威来源继续沿 Matrix。 |
| `codex/memory-archive-acceptance-20261017` | [`1024078`](https://github.com/Tisyaofgit/tisya-tavern/tree/1024078aeee55be91bcd518d9d14557668c15c91) | [`archive/narrative-runtime`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/narrative-runtime) | 旧表单与档案快速链、角色知情、四工具归档整合，以及坏输入隔离试验，53 个缺路径。 以可复现缺口筛选夹具，现有归档链继续作为生产入口。 |
| `codex/w35-native-fullflow-fixes` | [`dedd4ce`](https://github.com/Tisyaofgit/tisya-tavern/tree/dedd4ce72e6d51511efc7b44153e6811a2a4125c) | [`archive/narrative-runtime`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/narrative-runtime) | 原生开局人物选择、图鉴映射、晚到初始化不盖掉用户导航，以及可恢复测试台，187 个缺路径多为证据和测试台。原记录未完成端到端宿主验收。 用现行宿主跑同一场景，迁仍可复现的行为保护。其余作为历史证据。 |
| `codex/w78-format-tolerance` | [`040638e`](https://github.com/Tisyaofgit/tisya-tavern/tree/040638ea83a887ec2960741701513ae4d856aee1) | [`archive/narrative-runtime`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/narrative-runtime) | 格式容错、英文语义和质量／响应速度设置试验，含冻结预设及模型夹具。 如确有缺口，提出逐条提示词与解析器差异，用户定稿后再接。 |
| `work/onepass-w56` | [`06a5b75`](https://github.com/Tisyaofgit/tisya-tavern/tree/06a5b75f7c9321416b4d14cb3137a9e3a21a6069) | [`archive/narrative-runtime`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/narrative-runtime) | 单回复流程旧实现，保留两份创作摘要、独立表单和进度测试。 用当前装配和解析覆盖同类行为，保存仍独有的验证例后可清理。 |
| `codex/ocean-chat-integration-20261017` | [`a09e0ff`](https://github.com/Tisyaofgit/tisya-tavern/tree/a09e0ff263952eef645a1c204d8f9af453fce4cf) | [`archive-visual-r5` 标签](https://github.com/Tisyaofgit/tisya-tavern/tree/archive-visual-r5) | 与记忆分支共用早期链路，海洋风场、发梢与男相 R5 眼部效果已由 `ee6886e` 吸收。归档提供原候选及旧实现证据。 |
| `candidate/phone-clock-isolation-20261110` | [`e8230a3`](https://github.com/Tisyaofgit/tisya-tavern/tree/e8230a3653e05470fcb9bf77372f700d69530b78) | [`archive/mobile`](https://github.com/Tisyaofgit/tisya-tavern/tree/archive/mobile) | 独立时钟适配、隔离检查和回归样例，4 个缺路径并改动手机数据库。 保留到手机重做；将守卫和测试用例与现行手机持久化逐项比较。 |

归档分支和视觉回溯标签以专用索引为树，原提交均已连入归档历史。在指定 SHA 可逐文件浏览旧版本，也可从该提交恢复原分支。


## 等待裁定的后续处理

现有归档仍提供独有候选的原提交。本轮执行文档与工作区整理。任何进一步移植、合并或清理都先核当前缺口，并以用户裁定为准。资源分支继续作为下载入口。

- Matrix 与世界候选先查来源角色用途、采用后的冷重开、世界书使用对象与共享条件。已有生产实现的文件只作差异依据。
- 叙事与运行时候选优先保留可复现问题的夹具与行为保护。旧审计台、冻结预设和早期运行时继续按原提交查阅。
- 视觉归档用于回看旧实现。男相 R5 眼部叠层、制作原图和发梢模块与现行源码逐字节相同。现行海面与风场增加噪声贴图、粒子缓存和密度变化，现行水相还接入下半部水纹形变。手机归档保留时钟隔离与相应回归，待手机接入恢复时再核。

## 分支素材定位

比对十一条历史候选各自的共同祖先与归档原提交，增量中有三份独立视觉素材。三份都已在现行产品树找到同一 Git blob。已在项目的原件定位表补登来源、用途、产品路径和校验值。

| 素材 | 当前来源 |
| --- | --- |
| 男相 R5 眼部运行叠层 | [male-eye-detail.webp](https://github.com/Tisyaofgit/tisya-tavern/blob/5dfceeddcde6c4c1c723bef5117292462ed542b9/assets/home-v1/male-eye-detail.webp) |
| 男相 R5 眼部制作原图 | [male-eyes-r5.png](https://github.com/Tisyaofgit/tisya-tavern/blob/5dfceeddcde6c4c1c723bef5117292462ed542b9/tools/art-sources/male-eyes-r5.png) |
| 控制球图标 | [control-orb.svg](https://github.com/Tisyaofgit/tisya-tavern/blob/5dfceeddcde6c4c1c723bef5117292462ed542b9/assets/control-orb.svg) |
