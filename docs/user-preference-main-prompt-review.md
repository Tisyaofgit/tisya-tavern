# 用户偏好主提示词审阅入口

状态：已并入完整蓝图，等待用户审阅；未实施本轮新设计。

请阅读：`docs/user-preference-experience-blueprint.md`。

最新用户决定：偏好提取、标签使用、task 赋分和输出骨架应进入当前有效 Tisya 预设及表单系统，不再只作为动态槽中的独立补充提示词。

当前有效预设源为 `presets/Tisya-Matrix.json`，正式 `presets/Tisya.json` 必须由 `npm run build:matrix-preset` 生成，禁止手编。

此前未经批准、已撤回的“每轮必须检查最新一条用户输入……”两段仍不在源码中。候选已有的 `<proposals>` 动态协议和六类表单仍保留，完整历史差异见蓝图第 2 节。

本轮没有修改生产提示词或预设。
