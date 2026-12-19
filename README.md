# 缇斯亚 · Tisya Tavern

缇斯亚把世界设定、角色与关系、正文、记忆和旅程放在同一份故事工作区里。你可以在酒馆里续写，核对本轮变化，再让设计规划参考已采纳的经历。

## 从哪里开始

| 想做的事 | 入口 |
| --- | --- |
| 找一个功能由谁负责 | [模块一览](docs/modules.md) · [按脚本和回归反查](docs/module-files.md) |
| 看正在做什么 | [工程入口](docs/engineering/README.md) · [当前待办](https://github.com/Tisyaofgit/tisya-tavern/blob/docs/tisya-engineering-handbook/docs/engineering/backlog.md) |
| 了解角色和故事身份 | [用户身份](docs/user-identity.md) · [档案生命周期](docs/archive-lifecycle.md) |
| 维护表单与创世资料 | [模板目录](templates/) · [填写说明](templates/form-authoring.md) · [示例包](examples/) |
| 使用手机和扩展 | [手机使用说明](PHONE-GUIDE.txt) · [扩展呈现](docs/extension-presentation.md) |
| 查看素材与许可 | [统一素材目录](https://github.com/Tisyaofgit/tisya-tavern/tree/resources) · [安装包内素材](assets/) |

## 分支和安装

`main` 保留已确认的产品基线。`preview/tisya-next` 用于先行试用。安装或更新时使用同一提交的完整扩展目录，保留 [manifest.json](manifest.json)、构建产物、字体分片及其资源相对位置。切换版本前先备份当前故事。手册与素材分支不作为扩展安装。

启用设计规划后，在场外规划页设置连接、创作意图和间隔。正文接收短纲。确认本轮后，已落地的事件和伏笔按原归档表结算。若显示归档待补，先核对出错字段及原文段号，再重试确认。规划失败会保留原稿，可以单独重跑规划。

## 维护

用 Node.js 24 和锁文件安装依赖。修改源文件后使用对应构建脚本。完整入口见 [package.json](package.json)。手工编辑生成物会在重建时丢失。

```sh
npm ci
npm run build:extension
npm run test:build
npm test
```

运行时从 [index.js](index.js) 组装。业务数据由 Matrix 工作区管理。涉及格式的历史转换只经过用户可预览的迁移入口。调试时优先提供统一诊断的计数和错误码，原始回包、私稿和连接材料留在私有环境。

历史候选日志、原蓝图和旧宿主快照可按[整理前的固定提交](https://github.com/Tisyaofgit/tisya-tavern/tree/19fde34742b12ff5db8e47723abd6e62099d63e8)回看。工程手册维护现行目标和验收状态。增删应用脚本后执行 `node tools/check-module-index.mjs`，核对归属、重复和悬空引用。
