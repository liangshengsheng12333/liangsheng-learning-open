# AGENTS.md

在本仓库里干活的 agent 的入口。**这里只放指针，不复述规则**——每条规则都有它唯一的出处，要改就改那份。

## 先读哪份

| 你要做什么 | 先读 |
| --- | --- |
| 改任何东西之前 | [CONTRIBUTING.md](CONTRIBUTING.md)：贡献规矩的唯一出处（改哪块先读哪份、门禁、PR 流程、提交信息） |
| 了解当前聚焦架构与退役边界 | [ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md)：DSH 运行时、OpenAI/Codex 适配与旧 Python 导图脚本已退役，聚焦 Antigravity + 离线导出 CLI |
| 判断某份文件归谁维护、路径是什么 | [文件归属](docs/规范/文件归属.md)：代称 ↔ 路径 ↔ 维护者，以及角色代称与派工值 |
| 改目录布局、架构域边界、Antigravity 构建或离线导出 CLI | [工程约束](docs/规范/工程约束.md) §一–§三：三区域隔离、收敛后的目录与规则归属、CLI 与导出域边界 |
| 写或改课件内容文件 | [课件内容格式](docs/规范/课件内容格式.md) |
| 改离线阅读端呈现（`lib/client.js` 的页面、样式、试卷留白模式） | [阅读端呈现](docs/规范/阅读端呈现.md)：四个面「看起来对不对」的判据；形状见 [目标态规格](docs/设计/目标态规格.md) §4，三栏让位见 [ADR-0011](docs/adr/0011-阅读端三栏让位顺序.md) |
| 改顶层入口 `skills/liangsheng/**` 或角色提示词 `skills/roles/**` | 该技能自己的 `SKILL.md`；课件规则归 `lesson-design`，题目归 `layered-practice` |
| 判断该跑哪些检查、怎么单跑 | [测试说明](scripts/tests/README.md) |

## Agent skills

### Issue tracker

issue 与 spec 都活在 GitHub Issues（`Miaotofu01/Study-Mate`），全部操作走 `gh` CLI。见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

五个规范 triage 角色各对应一个同名标签：`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`。见 [docs/agents/triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

**单上下文**布局：领域词表在仓库根 `GLOSSARY.md`，架构决策在 `docs/adr/`。两者都已建立——用到领域词就按词表里的叫法，动到已决策的区域先读对应 ADR。见 [docs/agents/domain.md](docs/agents/domain.md)。

### 编排纪律

派活、等下属、跑门禁时怎么省轮次与上下文：`一票` / `子集` / `检查点` 三个词的用法与例外。见 [docs/agents/编排纪律.md](docs/agents/编排纪律.md)。

## 文档在哪

`docs/` 每个目录放什么、路径与维护者是谁，唯一出处是[工程约束](docs/规范/工程约束.md) §二 与[文件归属](docs/规范/文件归属.md)。这里只记怎么找：

- 约束类看 **`docs/规范/`**——它是唯一约束来源
- 决策类看 **`docs/adr/`**——已建立，动到已决策的区域先读对应 ADR
- 面向学生与维护者的用法看 **`docs/使用/`**

**未完成的事走 GitHub Issues**。

`CHANGELOG.md` 是发布流程生成的历史记录，**不要手改**。
