# templates/ — 工作区数据骨架

这里的文件**不是页面模板**（页面模板随静态渲染一起退役，见 [ADR-0005](../docs/adr/0005-静态页面降为导出.md)），
而是**新建学习工作区时要写进工作区的文件骨架**：总控与「档案维护规范」按它们建科目、写共享记忆。

| 文件 | 什么时候用 | 写到工作区的哪 |
|---|---|---|
| `records/MEMORY.yaml` | 首次初始化工作区 | `.learning/MEMORY.yaml`（只在缺失时复制，不覆盖已有记忆） |
| `records/local-env.yaml` | 新设备首次克隆或隔离本机环境 | `.learning/local-env.yaml`（列入 `.gitignore`，只存本机 CLI/编译器/React 路径） |
| `records/workspace.gitignore` | 首次初始化工作区或配置多设备 Git 同步 | `.gitignore`（忽略 `export/`、`.learning/local-env.yaml`、`.stage/` 与系统杂文件） |
| `personas/registry.yaml` | 配置多学科讲师人格绑定 | `.learning/personas/registry.yaml`（按科目 slug 映射讲师与书面口吻提示） |
| `personas/mentor.md` | 新建通用讲师人物卡时的参考示例 | `.learning/personas/<讲师名>.md` |
| `records/subject-MEMORY.yaml` | 新建一门科目（**预置**一份带注释的空骨架） | `.learning/subjects/<slug>/MEMORY.yaml`（科目记忆：只有「积累」一节，**不进任何注入**） |
| `records/subject.yaml` | 新建一门科目 | `.learning/subjects/<slug>/subject.yaml` |
| `reference/MISSION.md` | 新建一门科目 | `.learning/subjects/<slug>/MISSION.md` |
| `reference/RESOURCES.md` | 新建一门科目／「资料收集」交回清单后 | `.learning/subjects/<slug>/RESOURCES.md` |
| `reference/GLOSSARY.md` | 新建一门科目（先写 `## 待掌握`） | `.learning/subjects/<slug>/GLOSSARY.md` |
| `reference/KNOWLEDGE_LIST.md` | 平时自学模式建课／拆解知识清单（总控与「课程设计」协同） | `.learning/subjects/<slug>/reference/KNOWLEDGE_LIST.md` |
| `reference/PLAN.md` | 有明确考试日期或截止期限时，在知识清单基础上排定倒计时计划 | `.learning/subjects/<slug>/reference/PLAN.md` |
| `reference/ERROR_BOOK.md` | 同步维护可打印复盘的人类友好错题本（双轨错题本人类视图） | `.learning/subjects/<slug>/reference/错题本.md` |
| `lab/`（目录树） | **出题角色**造 lab 时（`kind: 实操`／`kind: 实验`），照抄后只填题目与断言 | `.learning/subjects/<slug>/lab/` |
| `lab-archetypes/`（目录树） | 按学科形态选用全学科演练场示范骨架（`0001-数理备考示例`、`0002-人文案例示例`），保持 `check.sh` 与 `自检.sh` 统一契约 | `.learning/subjects/<slug>/lab/` |

- `lab/` 是**整棵目录树**的骨架（任务目录、答案目录、lab 说明、判分入口 `check.sh`、
  断言、作答与探针，以及干净态／作答态两个运行入口 `干净态.sh`／`作答态.sh` 与自检 `自检.sh`），
  不是建科目时自动落盘的那几个文件：概念课不产 lab，
  空着一份骨架只会是假产物。造 lab 的那一步从 `<root>/templates/lab/` 照抄，
  把示例目录改名成 `<NNNN>-<主题>`、换掉题目与断言——判分入口、两个运行入口、布局与自检
  都照抄，别另起一套。判分契约见 `layered-practice` 第六节；路径与维护者见
  [文件归属](../docs/规范/文件归属.md)。

- **同名不同源**：两份记忆在工作区里都叫 `MEMORY.yaml`，而 `templates/records/` 下不能有两个同名文件，
  所以科目那份的源名带范围前缀 `subject-`——`records/MEMORY.yaml` → `.learning/MEMORY.yaml`（共享记忆），
  `records/subject-MEMORY.yaml` → `.learning/subjects/<slug>/MEMORY.yaml`（科目记忆）。

- **文件归属与代称**的唯一出处是 [文件归属](../docs/规范/文件归属.md)；字段形状以 `schemas/` 为准
  （`records/subject.yaml` ↔ `subject.schema.json`；两份 `MEMORY.yaml` 都是 YAML 分节，其余是 Markdown，
  按文件里的分节写）。
- 骨架里的空白处按注释替换（共享记忆里画像三节的 `[]`、两份记忆里 `积累:` 的空块映射头都是「这一节
  还没有条目」，首条直接在其下缩进 2 空格写入）；**不留占位符文字**（学生看到的是成品，不是模板）。记忆的注入边界在
  `lib/core/memory.ts`：只有**共享记忆的画像三节**进上下文，`积累` 与整份科目记忆永不进任何自动注入
  （答疑开张、工作区摘要、图片库载荷、监听域四条路都不取它们的内容）——它们是给角色干活用的笔记，
  角色按「文件归属」找路径、按需 grep 键去读。
- Antigravity 构建会把 `templates/` 打进插件。改动骨架后核对总控读取的插件路径，例如 `<root>/templates/records/MEMORY.yaml`。
- 仓库里**不再有页面模板与前端资源**：Sayo UI、KaTeX、`learn-theme.*` 与三个课件层组件
  （`style.css` / `quiz.js` / `lesson-toc.js`）已随静态渲染退役，渲染与判分都在阅读端；
  学生要离线副本时走导出（`studymate export`）。
