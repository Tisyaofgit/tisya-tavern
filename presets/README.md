# 缇斯亚预设

[主预设源](Tisya-Matrix.json)由[配置服务](../engine/config.mjs)组装。[构建脚本](../tools/build-matrix-preset.mjs)生成随包的 [Tisya.json](Tisya.json)，[内置预设控制](../builtin-preset-controls.js)使用这个产物。正文、配套与各项任务实际收到的内容还受所选模式、授权、偏好及当前故事影响。比较效果请核对最终宿主请求。

修改和检查时区分源与产物。运行 `node tools/build-matrix-preset.mjs --check` 核对二者一致性，随扩展打包前还需检查 [runtime.js](../runtime.js)。本目录其他具名版本用于手动参考与复验，原文和来源清单保留。旧格式按[显式迁移规则](../AGENTS.md)处理。

[原方案与旧使用说明](https://github.com/Tisyaofgit/tisya-tavern/blob/19fde34742b12ff5db8e47723abd6e62099d63e8/presets/README.md) · [现行模块](../docs/modules.md)
