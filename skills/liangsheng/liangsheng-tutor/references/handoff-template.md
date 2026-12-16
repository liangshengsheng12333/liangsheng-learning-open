# 沙箱交接稿与断点稿模板（`liangsheng-tutor` 按需读取）

在切片通关、中途离机暂停，或实验课同日尝试需以 `needs_delayed_recheck` 退场时读取本文件并落盘。

## 1. 落盘命名、批次与防覆写规则

- **唯一写入位置**：`<subject_path>/handoffs/`（目录不存在时创建；严禁写入 `handoffs/archive/` 或正式档案）。
- **通关终稿**：`<NNNN>-<node_id>-<part>-handoff.md`（`status: completed`）。
- **中途离机断点**：`<NNNN>-<node_id>-<part>-checkpoint.md`（`status: checkpoint`）。若同切片第 2 次离机，改为 `<NNNN>-<node_id>-<part>-r2-checkpoint.md`，或将时间戳置于 `-checkpoint.md` **之前**（如 `<NNNN>-<node_id>-<part>-20261216-checkpoint.md`，**严禁写成 `-checkpoint-20261216.md`**，否则 `handoff-check` 按 `/-checkpoint\.md$/i` 校验命名时会触发校验阻断），或先读旧断点将未入账错因与证据完整合并后再落盘，**严禁静默覆盖丢失前段证据**。
- **同日实验待延迟复验**：`<NNNN>-<node_id>-<part>-handoff.md`，frontmatter 设 `status: needs_delayed_recheck`（供跨日后复验，总控不会提前归档或置位）。
- **断点结转与批次一致**：从 `*-checkpoint.md` 续学完成写终稿时，必须把前序断点里的错因、实操输出与验证记录完整结转进终稿正文；`handoff_batch`、`part`、`total_parts` 必须与派单卡逐字一致。

## 2. 标准交接稿模板（与 `handoff-check` / `misconceptions.schema.json` 对齐）

```markdown
---
status: completed
workspace: "<LEARN_WORKSPACE>"
subject: "<subject_slug>"
subject_path: "<subject_path>"
lesson_number: "<NNNN>"
node_id: "<node_id>"
kind: "<概念 | 实操 | 实验>"
part: "full"
total_parts: ["full"]
handoff_batch: "batch-1"
dispatch_id: "dispatch-<NNNN>-<node_id>-<part>"
dispatch_file: "handoffs/dispatch-<NNNN>-<node_id>-<part>.md"
pretest_done: true
required_prerequisites: []
verified_prerequisites: []
mistakes: []
evidence: []
visual_metaphors: []
persona: "<当前绑定讲师名 | 默认私教>"
persona_file: ".learning/personas/<讲师名>.md"
session_date: "<YYYY-MM-DD>"
updated_at: "<YYYY-MM-DDTHH:mm:ss+08:00>"
slice_coverage: "<本窗覆盖的讲义行段与核心概念范围>"
---

## 1. 已通关内容
- <逐条列出本窗通过验证的核心概念、推导或实操环节；若 status 为 checkpoint，明确标出精确断点与下一个待学目标>

## 2. 测验、实操与前置核验证据
- **前置回顾与随堂锚点**：<逐题记录锚点/出处、三档判定（过关 / 缺边界 / 因果断裂）、真实作答或运行输出摘要>
- **实验课前置逐项核验**（`kind: 实验` 必填，非实验课写“不适用”）：
  - <前置 node_id> | <独立运行/延迟验证证据及历史完成日期> | <通过 / 未过 / 待跨日复验>
- **前序断点结转说明**（续学时必填，首窗写“无”）：<说明已合并的断点文件名及结转的错因/实操证据>

## 3. 暴露错因与错题素材
- （若本窗零错题，写“无典型错题”；有真实错题时逐条按以下结构交付，供总控去重写入 `misconceptions.yaml` 与 `reference/错题本.md`）
  - error_id: "<node_id>-e01"
  - topic: "<具体知识点，与讲义锚点或节点标题对应>"
  - source: "<讲解反馈 | 实验课验收>"
  - at: "<YYYY-MM-DD>"
  - status: "<未处理 | 已补练 | 已消解>"
  - 原题与出处：<`lessons/NNNN-xxx.md` 锚点或任务名>
  - 当时作答原貌：<还原当时错误答案、推导或代码片段>
  - 出错步骤：<第几步偏离及偏离点>
  - 错误类型：<概念误解 | 方法选错 | 步骤断裂 | 审题边界 | 时间/熟练度>
  - 真实错因（evidence）：<基于作答事实的错因判断>
  - 订正要点与第一步：<下次第一眼排查动作与完整订正逻辑>
  - 建议变式方向：<供总控生成改条件同构重测题>

## 4. 超纲记录与待沉淀思维模型
- **超纲探讨**：<记录学生主动深挖并已提示“略超纲”的结论，无则写“无”>
- **待沉淀思维模型**：<若学生确认收藏定型图，写模型名与一句核心规律，并在下方直接内嵌纯矢量 `<svg ...>` 源码（总控归档时统一调用 `sanitize-svg` 清洗）；无则写“无”>

## 5. 下窗建议
- <建议下一切片或下一课优先抽测的薄弱点、节奏建议或本地工具链提醒>
```

上面的单片示例使用 `full`。多切片时，替换上述三个字段，首片示例如下。

```yaml
part: "p1"
total_parts: ["p1", "p2"]
handoff_batch: "batch-1"
```

末片仅将 `part` 改为 `"p2"`，文件名与 `dispatch_id` 也要对应本片。派单、断点和终稿必须使用同一 `handoff_batch` 与相同顺序的 `total_parts`。示例批次号应替换为本轮唯一值。

实验课的派单列全前置，交接时 `verified_prerequisites` 必须是结构化对象列表，禁止只填 ID。每项写明 `id`、授课日期 `lesson_date`、复验日期 `verified_at` 与独立作答或运行证据 `evidence`。只有真实通过才写 `passed: true`，同日验证须跨日复验。
## 3. 关键字段填写说明

1. **`verified_prerequisites` 与 `required_prerequisites`（`kind: 实验` 必填）**：
   - `required_prerequisites` 列出实验要求覆盖的全部前置节点或核心点，例如 `[{ id: "cpp.pointers", point: "指针步长" }]` 或 `["cpp.pointers"]`。
   - `verified_prerequisites` 按结构化条目填写：
     ```yaml
     verified_prerequisites:
       - id: "cpp.pointers"
         point: "指针步长"
         lesson_date: "2026-04-10"
         verified_at: "2026-04-16"
         passed: true
         evidence: "独立通过 lab/0005 check.sh 全部 6 项断言"
     ```
   - 若 `verified_at` 与 `lesson_date` 为同一天，`handoff-check` 会返回 `needs_delayed_recheck`；讲师在同日尝试时应直接将 `status` 设为 `needs_delayed_recheck`。
   - 若某前置核验失败（`passed: false`），总控核验时会收到 `downgrades` 提示并将该已学完前置回退为 `学习中`。
2. **`visual_metaphors`（可选）**：仅记录本窗真正帮助学生建立直觉的核心映射（最多 3–5 条，含失效边界），不强制填；学生反馈无效的比喻直接删除，不再向后透传。
3. **时间戳与冷启动**：`updated_at` 统一用 RFC 3339 格式（对齐 `progress.schema.json`），`session_date` 与错题 `at` 用 `YYYY-MM-DD`；无 `personas/` 配置时 `persona: "默认私教"`、`persona_file: ""`。
4. **断点结构化摘要键（`mistakes` / `evidence`）**：当 `status: checkpoint` 时，`handoff-check` 会直接读取 frontmatter 中的 `mistakes`（字符串数组，记录尚未入账的错因摘要，无则 `[]`）与 `evidence`（字符串数组，记录本段已完成验证的作答或命令证据摘要，无则 `[]`）并汇入 JSON 输出的 `checkpoints[]`；完整原题、错步与输出仍写在正文第 2、3 节。终稿（`status: completed`）可保留 `[]` 或填写本片要点摘要。
5. **单节点自动置位（可选）**：仅当总控明确使用 `handoff-apply` 同步更新 `progress.yaml` 时，由总控或交接稿在核验后设置 `update_progress: true` 与 `evidence_kind`（独立证据类型）；讲师默认保持常规交接字段，由总控核验并落账。
