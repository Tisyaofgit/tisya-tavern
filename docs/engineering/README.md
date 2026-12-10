# 缇斯亚项目索引

工程资料入口在 `docs/tisya-engineering-handbook`。`main` 是上一次可运行、可回退的产品标准。最前沿产品变化正常提交到 `preview/tisya-next`，通过验收并获准后才推进 `main`。产品源码按实际目标分支定位，工程资料与产品提交分别维护。

| 阅读顺序 | 文件 | 用途 |
| --- | --- | --- |
| 1 | [总蓝图](blueprint.md) | 当前版本、范围、模块归属和施工顺序 |
| 2 | [当前待办](backlog.md) | 唯一活清单，含阻塞、优先级、动作与验收 |
| 3 | [设计依据](design.md) | 已投产部分的目的、原设计和回归边界 |
| 4 | [工作流](../../skills/tisya-workflow/SKILL.md) | 接续、取证、审查、测试、清理及交付 |
| 5 | [分支归档](branches.md) | 当前工程与资源入口、历史候选和原提交 |
| 按需 | [仓库逻辑索引](../repository-logic-index.md) | 生产入口和源码、构建与测试定位 |

## 工作区

| 位置 | 内容 |
| --- | --- |
| `Tisya-workspace/repo/` | 唯一产品源码检出，日常使用 `preview/tisya-next`。文档通过 Git 按需读取，改文档时保留产品工作树现有改动。 |
| `Tisya-workspace/work/test-host/` | Linux x64 TauriTavern 2.5.1 便携副本及隔离数据。移动后已有原生启动检查。 |
| `Tisya-workspace/work/references/` | 固定提交的酒馆助手与提示词模板。 |
| `Tisya-workspace/work/regression/` | 回归入口和工程工具。测试源码从当前产品检出引用，依赖、日志和隔离数据放工作区。 |
| `Tisya-workspace/materials/` | 只放仍在修改、尚未递交的有效稿。拒绝的方案和已递交的本地副本及时清理。 |
| `Tisya-workspace/项目入口.md` | 工程文档、资源和原件总入口。 |
| `缇斯亚工程` 工作区 | 测试宿主包、图鉴原件、受认可素材和独立本机后端 APK 及维护源。私有存档、原始回复和测试连接材料继续受访问边界约束。 |

## 每次续作

从产品检出执行 `git show origin/docs/tisya-engineering-handbook:docs/engineering/README.md`。远端变化时先更新 refs。实施门槛、回归、发布和清理顺序见[远端工作流](../../skills/tisya-workflow/SKILL.md)。

正式构建用 `package.json` 中的脚本。工程脚本位于本手册分支的 `tools/engineering/`。当前工作区可直接通过 `work/regression/run --doctor` 检查测试依赖。工作区的宿主基线为 TauriTavern 2.5.1 Linux x64 官方便携版，SHA-256 为 `502ae164093c5187246618675ace618b923b289635f753fbb287e29e18b10a6e`。酒馆助手固定在 `49d19ce4d63118a8dc77de104063bc6ccd83ae05`，提示词模板固定在 `49bc7edb87fa41f2283d5eec31c91a73ce9338dd`。

本地回归入口 `work/regression/run` 默认核正式构建与最小渲染回归，`--doctor` 核环境，`--full --dry-run` 列非手机分片，指定测试文件可跑定向回归。FATE-01 的已知基线失败及复现命令保留在[待办](backlog.md)。`work/run-host --smoke`启动与退出隔离宿主并核原生窗口。启动件可从 `tools/engineering/local/` 取回，宿主文件与工作目录仍在仓库外。
