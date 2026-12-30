# 一次打开工作区，预览与发送都读当前版本

2026-12-31 · [重构分支 ea1fa976](https://github.com/Tisyaofgit/tisya-tavern/commit/ea1fa97609b93b250210660906e7d314b56b4aa1) · [总调度公约](workspace-dispatch.md) · [影响计算](influence-projection.md) · [蓝图](blueprint.md)

**只恢复一次的是本次打开所需的装配工作。** 打开工作区后改了偏好，下一次预览和第一条发送就要包含改动。历史中已经发出的请求保留原样。打开、读取、绘制和提交各有自己的有效期。

| 交给谁 | 可以复用什么 | 哪些变化要重新核对 |
| --- | --- | --- |
| BASE 的 `createWorkspaceDispatcher` | 同一次打开共享一个恢复任务。失败后可重试。显式重扫可以替换已完成的恢复 | 聊天、元数据容器、载入身份或访问次序变化。离开后返回原档也算新访问 |
| Matrix 与原工坊装配器 | 全局包、当前故事包和经过检查的规则程序。草稿仍由编辑器独立持有 | 成功提交、禁用、移除或重新扫描。旧草稿和错档回执均无权发布 |
| STORE | 同一微任务的受信选择器借用一次核验后的视图，分别返回所需字段 | 下次读取重新核对。角色、权限、视角与所选历史独立判断。选择器不得保留原表引用 |
| 用户界面 | 同一帧的消息编号取并集，同一区域只排最后一次绘制。当前显示的面板共享读取 | 找不到目标或无法识别事件才回到全量。跨会话取消旧绘制。运行中再变化只补一次 |
| 本地预览及请求 | 等待已发起的配置、全局偏好和故事写入。冷读和预装配沿用同一数据库 | 交付前核对实际读入版本、配置修订、聊天身份、故事与全局事务标记。临时请求不能成为下一轮持久事实 |

## 首次打开

1. 宿主的聊天编号、消息数组和元数据必须属于已载入的同一次访问。只出现编号、元数据尚无 `integrity` 时继续等待，提前只读不会占用身份。
2. 新聊天允许 `chat=[]`。从完整目录创建基础表、会话与主分支，建立归属、空日志及修订索引。先保存待完成标记，经 Matrix 比较写入及回读，再确认归属。零条消息时不调用正文保存，不制造开场白。
3. 应用就绪、首次聊天载入和首次发送加入同一自动接入任务。若首发已占用生成锁，只有载入完成、无归属、无正文且没有其他编辑任务的新档可以做这次创建。已有归属仍走原有的核验、恢复或分支路径。
4. 确认归属后再恢复定义。冷启动沿用 IndexedDB 的短快照、后台任务和原始日志。证据不匹配则重新从权威数据生成。已绑定但丢盘时保留 `ENGINE_STATE_MISSING`，禁止把旧故事当空档重建。

## 如何维护一个规则包

在原内容包中声明 `rule.influence` 能力。下面展示贡献项和资料片段。完整包还需通过版本、来源和依赖检查。

```json
{
  "contributions": [
    {"id":"rule","point":"rule.influence","target":"influences","data":{"rules_ref":"entry:rules"}}
  ],
  "entries": {
    "rules": [{"key":"capacity","steps":[{"key":"bonus","op":"add","version":1}]}]
  }
}
```

原装配器先检查和编译，原 Matrix 的 `T_PREF_SCOPES` 持久化。只有对应提交已确认才对工作区发布。带影响定义的新包有独立标记，包内配置不会当作故事正文注入。业务适配器按权限提供目标和来源，使用 `has(key)` 跳过未启用项。自动视图下次读取换用已发布程序，显式 `reload` 的独立视图保持原选择。数值索引、可见范围和权限代次仍按视图隔离。

## 发送之前

- 预览和新请求先等待本地正在保存的输入。读取故事与全局时，正式 IndexedDB 在同一笔只读事务里给出对应内容与标记。对同一条修订，备份恢复也可能改变标记。
- 已验证的预装配可以省去再次整库读取。失效时在开始前回到当前数据重建。低内存路径不依赖预装配。已完成的提交使用写入回执，避免把写入前的旧标记留给下一次预览。
- 宿主用户楼层、资料层、扩展和来信都完成之后，再核对一次。版本在组装途中变化时，拒绝本次过期请求，保留输入供重新发送。此时只替换一句偏好会让历史、身份和其他层对应不同版本。旧包不进入已验收的请求记录。无事务标记的兼容存储只能按修订回读，不能承诺识别同修订替换。
- 统一检测只记录恢复、读取、同帧合并、空档创建、核验及过期拒绝的计数和固定码。`WORKSPACE_RESTORE_FAILED` 表示恢复失败，`WORKSPACE_STALE_REJECTED` 表示发生过过期拦截。检查不收集正文、偏好内容、身份或存档键。

## 实测与复跑

- 两个规则视图并发打开，恢复一次。命中冷启快照时，读取故事完整存档零次，包选择一次，两个视图共用一次字段读取。全局定义另读一次。
- 同一消息连续 32 次更新，宿主界面模拟记录到一次绘制，文本输入的焦点和选区保持。内置面板在值相同时跳过绘制。自定义面板保留原更新约定。
- 空白首发经过固定宿主提示模板和最终消息队列。只保存首个非空用户楼，首条输入一次，默认规则、表单、填写及交付段齐全。延迟落库、跨实例编辑、冷读和预装配期间同修订替换均有专项测试。

专项 108 项、相邻回归 206 项、请求与配置 180 项，按用例名去重共 494 项通过，无跳过。构建校验通过，38 组 665 个脚本各有唯一归属。请求与配置首批 179 项，最后一组宿主复核 84 项，含新增的同修订替换用例。重叠的 83 项不重复计数。

```sh
node --test --test-concurrency=2 tests/{workspace-dispatch,influence-projection,workshop-influences,workshop-pack,workshop-service,theme-pack,message-event-scheduler,worldline-panel-runtime,shell-dispatch}.test.js tests/blank-context.test.js
node --test --test-concurrency=2 tests/{shell-inspection,shell-selection,shell-world-panel,worldline-renderers-binding,worldline-schema-matrix,worldline-package-workspace}.test.js tests/{default-activation,final-projection-cache,projection-cache,reply-workspace-reuse,workspace-tasks,matrix-host-lifecycle,matrix-lifecycle,inspection-report,message-cache-scheduling}.test.js
node --test --test-concurrency=2 tests/{matrix-preference-editor,matrix-native-layer-host,matrix-registration-next-turn,matrix-context-recorder,matrix-preferences-rendering,matrix-message-identity-boundary,matrix-engine}.test.js tests/{configuration,native-config}.test.js
npm run build:extension
npm run test:build
node tools/check-module-index.mjs
```

以上分组命令使用 Bash。证据来自合成数据、模拟 IndexedDB、固定宿主片段和界面夹具。未向模型发请求，未执行安卓真机或全库发布验收。此次只在重构分支接入这些路径。跨窗口编辑已进入发送校验，其他窗口的工坊规则视图可手动重扫或重开。下一步让提交回执把受影响字段和关系交给订阅者，缺完整变化清单时仅重算相关视图。
