# 融合 Good Learning 双模规划与四步例题法

为使系统同时胜任「平时体系化自学」与「考前/截止日期强倒排冲刺」，并将跨学科例题教学深度落地，决定在不破坏 `curriculum.yaml` 与 `progress.yaml` 既有 schema 的前提下，将 Good Learning 的准备与每日学习方法论以附加产物和流程增强的方式融入手册与角色技能。

## 为什么做这个融合

1. StudyMate 原生擅长「知识图谱依赖（DAG）+ 概念/实操/实验课型 + 离线交互网页」，但缺少考前倒排时间预算与「从例题手把手扶正到变式」的精细台阶；
2. Good Learning 原生擅长「知识清单 + 倒排备考计划 + 四步例题法（完整例题 → 同构填步 → 改条件变式 → 跨单元混合）」，但单靠手写每日文件夹容易把知识树打散、且交互练习门槛偏高。

## 决策细节

- **双模自适应规划**：
  - 所有科目统一以 `curriculum.yaml` 的节点 ID 为唯一主干，按需在 `<subject_path>/reference/KNOWLEDGE_LIST.md` 生成按单元拆分的「知识清单」（模板：[templates/reference/KNOWLEDGE_LIST.md](../../templates/reference/KNOWLEDGE_LIST.md)）；
  - 当存在明确考试日或目标截止日期时，额外生成 `<subject_path>/reference/PLAN.md`（模板：[templates/reference/PLAN.md](../../templates/reference/PLAN.md)），仅通过节点 ID 引用「知识清单」与「课程大纲」，不复制整份大纲正文。
- **知识点主干 + 按日复盘归档**：
  - 课件、题库与演练场保留在 `lessons/NNNN-<节点id>.md` 与 `lab/NNNN-<节点id>/`；
  - 每日复盘总结图与错题本按日期或归档文件沉淀在 `<subject_path>/reference/` 下。
- **四步例题法与四层架构对齐**：
  - `lesson-design` 与 `layered-practice` 分别挂载 `references/daily-study.md` 与 `references/visual-map-design.md`；
  - 讲解高密度概念与例题时，遵循「完整分步例题（含步骤理由与边界）→ 同构填步题 → 改条件变式题 → 跨单元混合题」，并与 `读懂 / 改对 / 查错 / 造出` 四层形成教学映射。

## Considered Options

- **重写一份合并后的全新单一技能树**：会丢弃 StudyMate 上游 12 个技能契约、角色隔离与 45+ 自动化测试守卫，违背最大化复用上游的原则。
- **把计划日期硬编码进 `curriculum.schema.json`**：会破坏 [ADR-0004](0004-学习数据格式冻结与例外.md) 对 `curriculum.yaml` 格式的冻结承诺。

## Consequences

- `curriculum-designer`、`resource-scout`、`lesson-design`、`layered-practice` 的核心提示词规则保持完整兼容，仅以增量引用和模板形态扩展能力。
- 平时自学零冗余文件；一旦进入备考模式，即可一键叠出倒排日历表与知识清单核对表。
