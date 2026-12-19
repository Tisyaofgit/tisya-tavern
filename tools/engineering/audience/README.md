# 论坛与弹幕性能复核

[验收记录与版本](https://github.com/Tisyaofgit/tisya-tavern/blob/48ba8315a1fc8c4db21189f739ac248e226d76dd/docs/engineering/audience-performance.md)

分别给两个产品快照安装各自锁定的依赖。以下命令从本手册分支根目录运行，路径用绝对路径。脚本只用合成数据，运行结果不含正文和身份。Node 24 支持这里的模块和测试。

```sh
T="$PWD/tools/engineering/audience"
OLD=/path/to/d26a069
NEW=/path/to/afd7cde
(cd "$OLD" && node --input-type=module < "$T/scope.mjs")
(cd "$NEW" && node --input-type=module < "$T/scope.mjs")
node "$T/replay.mjs" "$OLD" forum
node "$T/replay.mjs" "$NEW"
node "$T/compare.mjs" "$OLD" "$NEW" 12 0 8
```

最后两项数字为可选的 Linux CPU 编号。指定后须安装 taskset，确保两核均在可用列表。每轮同时起两个独立进程，交替交换两核。单轮输出两条记录。下列数字的时间单位均为毫秒。

- `steps` 是自启动模拟宿主以来的累计墙钟与进程 CPU 时间。依次在入口执行前后、ready 完成、聊天事件完成、启动任务及其模拟异步任务结束时记录。
- `measure` 分别为首轮与次轮请求的装配墙钟时间、CPU 时间、请求消息数、消息序列字节数。无需外部服务，回复和落盘不参与计时。
- `replay` 和 `forum` 是正常聊天中播放器和互动窗口的挂载次数。
- `replay.mjs` 单独验证打开、播放、切后台和释放。模拟时钟分 600 步推进 10 秒。采集每次回调的实际执行时间。happy-dom 不做真实绘制，结果不能表示屏幕帧率。论坛测试统计首屏节点和热开耗时，两版初次展示的内容不同。
- `turn.fixture.mjs` 由对照脚本与每个快照自己的 shell 测试夹具拼接执行。无需改动产品源码或向产品写入测试文件。测试夹具入口变更时先复核装配点。

`measurements.json` 保留合成运行的原始数值。首两轮按顺序运行，`old` 为 d26a069，`new` 在第一轮是 996a99f，在第二轮是 afd7cde。这两轮仅记录墙钟时间，`measure` 依次为耗时、条数和字节。第三轮在相同时间配对运行，增加分步时间和 CPU 计时。交替运行和配对运行时其他测试进程也在使用本机。没有从中间剔除慢样本。
