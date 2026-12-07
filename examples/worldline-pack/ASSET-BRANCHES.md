# 世界包资产分支格式

两条资产分支只保存公开授权素材、清单和许可信息，不保存 Matrix 业务记录、私人角色卡、聊天或凭据。

- `assets/worldline-images`：头像、立绘、表情、CG、背景、通用表情和图片。
- `assets/worldline-audio`：音乐、环境音、音效及后续获准音频。

## 推荐目录

```text
manifest.yaml
assets/
  <世界 ID>/
    <资源 ID>.webp
licenses/
  <来源或许可说明>.txt
```

`manifest.yaml` 使用 `tisya.worldline-pack/1`。每个资源的 `file` 是包内相对路径，`id` 只在包内保持唯一；导入后由程序生成 `<包 ID>:<资源 ID>`，模型不手写内部身份证。

```yaml
format: tisya.worldline-pack/1
id: world.assets.example
version: 1.0.0
name: 合成资源示例
resources:
  - id: hero.default
    kind: portrait
    file: assets/world.assets.example/hero.default.webp
    tags: [hero, default]
    license: 见 licenses/example.txt
  - id: theme.calm
    kind: music
    file: assets/world.assets.example/theme.calm.ogg
    license: 见 licenses/example.txt
bindings:
  - {role: character.hero, default: true, use: hero.default}
  - {default: true, use: theme.calm}
```

图片分支不应仅因示例同时声明音频而复制音频文件；实际发布时可把 `world.yaml`、`resources/images.yaml`、`resources/audio.yaml` 分文件，由世界包 ZIP 或 Git 目录合并。引用远程资产分支时，Git 导入器固定到完整提交，清单声明的文件必须真实存在。

## 绑定与更新

- 简单字段匹配、默认回退和规范条件统一由主仓库选择器执行；资产分支不携带第二套条件代码。
- 新版本必须提升 `version`。同版本内容摘要不一致会失败关闭。
- 更新素材必须同步许可与文件路径；删除被引用资源应在预检中报告影响，不静默替换。
- 本地手动上传与远程资产可同页整理；清理远程缓存不得删除用户本地原件。
