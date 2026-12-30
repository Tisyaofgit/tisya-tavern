# A03　模块登记、依赖与生命周期

[全库路线](architecture-roadmap.md) · [维护归属](architecture-contract.md#areas) · [A02 人物读取](architecture-a02.md) · [A04 事务](architecture-a04.md) · [复跑](../../tools/engineering/assembly/README.md)

**先做两件小改造。** 让身份服务直接取表单层的校验函数。让安装编辑历史的宿主负责释放它。两件事都能复用现有代码，分别消除一条绕路和一处遗漏。产品尚未切换。

## 1　人物查询为什么会牵动回稿与工坊

在产品基线 [f3469974](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/docs/module-files.md) 上，[配置读取](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/config.mjs#L3)和[偏好](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/preferences.mjs#L5)取身份资料。[身份服务](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/identity.mjs#L7)为校验采用方案从创作服务导入 `validateCreationProposal`，而[创作服务](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/creation.mjs#L17)只是把表单层的 `validateMatrixProposal` 换名导出。两者在这个版本指向同一个函数。

因此即使只为读取身份而导入模块，依赖图也经过创作、回稿、提议和工坊，再经偏好返回身份。另一处直接互引是回稿调用提议处理，提议的专项重绘又要读取回稿外壳。静态依赖只说明哪些模块可达，不能证明一次改名实际执行了整条链。

| 隔离方案 | 图中模块数 | 人物身份入口可达 | 配置入口可达 | 最大互依组 |
| --- | ---: | ---: | ---: | --- |
| 原版 | 661 | 136 | 136 | 10 个模块 |
| 第一步　身份直接引用表单校验 | 661 | 69 | 86 | 仅回稿和提议两个 |
| 第二步　两边共用原封不动的外壳解析函数 | 662 | 69 | 86 | 无静态环 |

[试验脚本](../../tools/engineering/assembly/cycles.mjs)按原审计口径保留三大生成文件之外的脚本节点，含入口自身。用 esbuild 在内存重建两张图，并在独立 Node 进程将相同替换应用于测试。可达数不能换算为启动耗时、包体积或内存节省。原版、直连与共用解析三组的 12 份测试均通过同一批 178 项。

- **第一步单独提交。** 从 `../tables/foundation/engine.js` 取 `validateMatrixProposal as validateCreationProposal`。保留原导出供其他调用者使用。若实现不再同一，停止这一步。
- **第二步单独提交。** [回稿的 envelope](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/reply.mjs#L47) 与其直接依赖放在单独的解析文件中，归 CHECK。回稿保持公开导出，[提议解析](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/main-proposals.mjs#L6)从解析文件取得同一函数。试验文件后缀仅供区分。正式文件纳入现有模块索引。不得重写词法、块顺序、错误码或模板内容。
- **再收窄读接口。** 即使没有环，读取绑定仍会带入编辑和导入依赖。下一步沿 `storyAvatar`、`avatarReference`、`projectDatabaseIdentity` 分离纯读取。`readProseIdentity` 含外部来源与切聊复核，交给有来源权限的服务。先保留旧入口转接并比对最终请求。禁止在多个页面复制实现。

## 2　能力登记在何处结束

把 [index.js](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L393) 当作装配入口。它拿到平台服务，创建领域对象，并把能用的方法交给工作区。每个领域在自己的公开入口导出声明和实现。构建从这些声明生成可检查的能力清单，沿用现有模块归属。运行时按作用域持有实例，不另设数据库或全局可写服务表。

| 层级 | 登记与约束 | 延续现有实现 |
| --- | --- | --- |
| 代码维护 | 文件归属唯一。构建核对公开方法、允许的依赖方向、新增静态环和生成物 | [维护索引检查](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tools/check-module-index.mjs) 与产品审计 |
| 领域查询与动作 | 按 [命名公约](architecture-contract.md#names) 登记版本、所有者、输入、输出、权限、依赖、事实范围、释放及回执规则 | 现有身份、档案、表单、宿主与联动服务。只有入口能拿到所需的受限方法 |
| 内容贡献 | 包声明需要的贡献点和版本。领域验证字段、资源、面板等各自的类型 | [世界注册表](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-registries.mjs) 与 [A08 包装配](architecture-a08.md) |
| 可信原生程序 | 保留独立的逐项授权、激活代次、依赖和撤销。运行在宿主环境，声明本身不能提供进程隔离 | [程序宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/native-plugin.mjs#L47) |
| 页面 | 声明所需的查询、预览和动作，接收只对本次打开有效的句柄 | [世界面板](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-panel-runtime.mjs)、[工作区草稿](architecture-a06.md) |

### 用同一个名字打通入口

[可运行样本](base-contract.md#caller)把用途和时点提前绑定到宿主创建的作用域。调用者只传人物位置和字段。下方 YAML 展示设计语义，试验声明与代码由同一处提供，授权工具清单可以按调用者生成。

示例沿用 A02 的输入和输出。格式为提议，正式登记随领域代码维护。包、页面和业务表不得另存同一能力定义。

```yaml
id: cast.person.read
version: 1
owner: CAST
kind: query
scope: story
inputs: [people, fields, purpose, at]
permissions: [read-visible-person-fields]
dependsOn: [world.identity.resolve]
reads: [person-binding, dossier-fields]
writes: []
returns: [revision, items, positions]
receipt: none
onDisable: invalidate-read-handles
checks: [same-person-two-positions, visibility-isolation]
```

**接线顺序**

1. 宿主核身份与生命周期。按 `id` 找唯一提供者，校验版本和依赖，不兼容时隔离依赖该能力的入口。多个实现作为明确的版本替换处理，禁止最后注册者覆盖旧定义。
2. 区分代码依赖、运行时所需能力和数据引用。硬依赖在挂载前排序并查环。可选能力缺失只撤去对应动作。人物互相认识属于数据关系，不能因此判定模块成环。
3. 同一作用域内核对一项事实的正式决策者。写卡台调用 `cast.person.adopt` 规划来源，CAST 核档案，ID 判人物归属，STORE 统一提交。写者冲突不能靠按钮优先级裁决。
4. 在未公开的候选集合上完成全部验证。预览不得发通知。通过后切换可读版本，再按同一版本刷新。通知失败记录固定错误和待刷新对象，不能再把已被读出的版本假装成从未发生。
5. 以作用域、激活代次和实例标识登记清理函数。释放可重复调用，挂载失败逆序回收已成功部分。一项清理报错仍继续其他清理。迟到返回的句柄就地释放。

[小试验](../../tools/engineering/assembly/lifetime.mjs)在两个真实世界注册表上复现了第 4 条的风险。预览期间通知为零。正式批处理先让观察者甲看见两项新定义，观察者乙抛错后两张表都回退为空。甲所见的结果收不回来。现有 [finish、changed 与 cancel](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-registries.mjs#L6) 位于同一异常处理内。迁移时需把装配验证失败和发布后刷新失败分开，并禁止刷新订阅者自行发奖或扣款。

## 3　创建一次，究竟跟谁一起结束

| 生命周期 | 入口与现状 | 结束时要做什么 |
| --- | --- | --- |
| 宿主页面 | [启动与宿主监听](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L1877) 使用 `bootTask`。用户编辑历史在 [bootHost](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L1958) 接入 | 页面进入往返缓存时保留。普通退出时注销宿主监听与文档监听，撤销仍在等待的资源 |
| 当前聊天与历史 | 切换聊天检查上下文与历史，关闭对应面板并离开旧工作区 | 旧结果不可改写新窗口。已提交命令按原回执处理 |
| 自定义界面 | [init、stopUI](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L1703) 和界面自己的计时器、观察器 | 用户返回原生界面时移除界面监听，继续保留原生聊天需要的服务。捕获登记时的事件源与事件标识 |
| 面板与读请求 | [面板运行时](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/engine/worldline-panel-runtime.mjs#L9) 按代次隔离渲染根，撤销订阅与旧动作 | 重开只更新当前面板。迟到结果即使成功也不复活旧引用 |
| 扩展激活 | 同名包卸载再安装产生新的激活实例 | 撤销旧权限，销毁旧实例。已采用的人物、历史和独立表数据保留 |

### 现场对照

[合成宿主](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/tests/shell-fixture.js) 用产品入口，模拟宿主事件与 DOM。下表只统计该夹具事件源上的有效登记数量。先重复发两次 APP_READY，再模拟页面进入往返缓存，然后从菜单禁用界面，最后发普通 pagehide 两次。

| 环境 | 打开 | 重复启动后 | 缓存离开后 | 禁用界面后 | 普通退出后 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 原版，原事件源 | 43 | 43 | 43 | 33 | 3 |
| 原版，禁用前人为换事件源 | 43 | 43 | 43 | 42 | 12 |
| 隔离改法，原事件源 | 43 | 43 | 43 | 33 | 0 |
| 隔离改法，禁用前换源 | 43 | 43 | 43 | 33 | 0 |

[installUserEditHistory](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/user-revision.js#L46) 已返回清理函数，宿主安装时没有保留。此夹具提供其中三种事件。隔离改法把返回值放回已有 `hostBindings`，并使[界面监听](https://github.com/Tisyaofgit/tisya-tavern/blob/f3469974a8bad4752d06ae69730092b85ed3e702/index.js#L1843)和编辑历史在原事件源上注销。换源是人为压力条件。残余登记数不代表真实浏览器退出后仍会常驻内存。未覆盖直接关闭仍启用的界面、完整原生事件集合或真实热重载。

另一次测试使用真实世界面板运行时，合成渲染器。12 次挂载对应 12 次释放，10 次有效更新，迟到读被忽略，末次订阅为零。保留这条可用机制。

## 4　合入前应看到什么

原版与两种模块试验用同一组测试对照，详见[复跑清单](../../tools/engineering/assembly/README.md)。正式实施时还要对真实启动、直接退出、保留页面再返回、换聊、换主体、安装失败和同名重装逐个核对。诊断只报范围类型、阶段、计数和固定码，沿用 [A09](architecture-a09.md)。接受条件是可见数据、回执和请求语义保持一致，新增循环为零，职责结束后无本次所属的残余句柄。
