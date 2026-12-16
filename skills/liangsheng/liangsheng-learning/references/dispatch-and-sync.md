# 派单卡模板、Git 同步手册与 CLI 速查（`liangsheng-learning` 按需读取）

在签发派单卡、执行口令同步（拉取/推送）或调用本地 CLI 导出、生成复盘导图与清洗 SVG 时读取本文件。

## 1. 标准派单卡模板（`handoffs/dispatch-<NNNN>-<node_id>-<part>.md`）

落盘前若 `<subject_path>/handoffs/` 或 `archive/` 不存在则自动创建。`visual_metaphors` 仅提取确实有效的强相关画面映射（可选，最多 3–5 条，无则 `[]`）；正文内讲义/题库/Lab/断点均写相对 `<subject_path>` 路径确保跨设备可用；**派单卡不重复抄写讲师声纹锚**（由讲师窗按 `persona_file` 读取 Tier 1 运行时卡）。

```markdown
---
dispatch_id: "dispatch-<NNNN>-<node_id>-<part>"
workspace: "<LEARN_WORKSPACE>"
subject: "<subject_slug>"
subject_path: "<subject_path>"
lesson_number: "<NNNN>"
node_id: "<node_id>"
node_title: "<节点标题>"
kind: "<概念 | 实操 | 实验>"
part: "full"
total_parts: ["full"]
handoff_batch: "batch-1"
required_prerequisites: []
visual_metaphors: []
persona: "<personas键名或昵称 | 默认私教>"
persona_file: ".learning/personas/<讲师名>.md"
is_first_lesson: false
resume_checkpoint: ""
---

## 1. 本窗教学边界与必读范围
- **绑定讲义**：`lessons/<NNNN>-<node_id>.md`（推荐行段：L1 - L150；`kind: 实验` 为实验说明页）
- **绑定题库锚点**：<`lessons/<NNNN>-<node_id>.quiz.json`（仅本窗锚点：...） / `kind: 实验` 无题库>
- **配套演练场**：<无 / `lab/<NNNN>-...`>
- **前置验收依赖清单**（`kind: 实验` 必填各前置 `node_id`、`objective` 与历史完成日期；非实验课写“不适用”）：<无 / 逐条列出>
- **关联断点/前置切片**：<无 / `handoffs/...` 或 `handoffs/archive/...`>

## 2. 课前前置回顾池（由讲师自选 2 题单出）
- <问题方向 1（考察前置设计原因或核心因果）>
- <问题方向 2（考察前置边界条件或易混反例）>
- （若 `is_first_lesson: true` 或断点续学已完成回顾，在此标明原因以便讲师跳过）

## 3. 本窗教学目标与防踩坑提示
- <来自 curriculum.yaml 的 objective 与本切片核心目标；按需列出沿用的有效画面约定>
```

上面的单片示例使用 `full`。多切片时，替换上述三个字段，首片示例如下。

```yaml
part: "p1"
total_parts: ["p1", "p2"]
handoff_batch: "batch-1"
```

末片仅将 `part` 改为 `"p2"`，文件名与 `dispatch_id` 也要对应本片。派单、断点和终稿必须使用同一 `handoff_batch` 与相同顺序的 `total_parts`。示例批次号应替换为本轮唯一值。

实验课的派单通过 `required_prerequisites` 列全前置，交接时 `verified_prerequisites` 必须是结构化对象列表，禁止只填 ID。每项写明 `id`、授课日期 `lesson_date`、复验日期 `verified_at` 与独立作答或运行证据 `evidence`。只有真实通过才写 `passed: true`，同日验证须跨日复验。
例如，以下一项对应一条已通过的前置。

```yaml
verified_prerequisites:
  - id: "cpp.pointers"
    lesson_date: "2026-04-10"
    verified_at: "2026-04-16"
    passed: true
    evidence: "独立复现实验并通过全部指针步长断言"
```
落盘并刷新导出后，在对话中给出可直接复制到新窗的启动口令：

```text
/liangsheng-tutor 请按派单卡开课：<subject_path>/handoffs/dispatch-<NNNN>-<node_id>-<part>.md
```

## 2. 口令驱动 Git 多设备同步完整手册

### 通用前提与 `.gitignore` 守卫

- 同步入口**不预建 `.learning/MEMORY.yaml`**。
- 检查 `<LEARN_WORKSPACE>/.gitignore`：若缺失，先从 `{{ENGINE_ROOT}}/templates/records/workspace.gitignore` 复制初始化（确保忽略 `export/`、`.learning/local-env.yaml`、`.learning/subjects/*/.stage/`）。
- 每次同步前核查 `<LEARN_WORKSPACE>` 无 `.git/MERGE_HEAD`、`CHERRY_PICK_HEAD`、`REVERT_HEAD`、`rebase-merge`、`rebase-apply` 残留，且当前分支为 `main`（非游离 `HEAD`）；异常立即停手汇报。
- 遇 Git 鉴权失败时只读报错，提示用户核查本机 Git 凭据管理器或 SSH 密钥配置，**不代为采集或写入任何登录凭据**。

### A. 拉取口令（「同步进度」「拉取进度」）

1. **变基拉取**：执行 `git -C "<LEARN_WORKSPACE>" pull --rebase --autostash origin main`。若发生变基冲突，立即停手报告冲突文件，并明确提醒用户：**本地未提交改动可能已暂存在 `git stash` 中，可通过 `git -C "<LEARN_WORKSPACE>" stash list` 查看与恢复**，绝不强行重置。
2. **空白库守卫 + 刷新离线网页**：检查 `<LEARN_WORKSPACE>/.learning/subjects/` 是否存在至少一个含有效 `curriculum.yaml`（非空 `nodes`）的科目。0 有效科目时跳过导出并说明；有有效科目时按统一 CLI 优先级运行 `export --workspace "<LEARN_WORKSPACE>"`（缺 React 时按 `local-env.yaml` 设置 `STUDYMATE_REACT_DIR` 后重试）。
3. **扫描 `handoffs/` 根目录（排除 `archive/`）**：
   - 汇总未归档的 `*-handoff.md`（区分可立即合批归档的末片/`full` 终稿，与留根暂存待下一切片的非终切片 `p1` 等）与 `*-checkpoint.md`（待续学断点），询问是否处理；
   - 汇总已签发但尚未产生同切片交接/断点的 `dispatch-*.md`，附可直接复制的新窗 `/liangsheng-tutor` 启动口令。
4. **只读检测引擎仓库更新（断网跳过 + 防本地超前误报）**：
   - 获取 `<LOCAL_SHA>`：`git -C "{{ENGINE_ROOT}}" rev-parse HEAD`；
   - 获取 `<REMOTE_SHA>`：`git -C "{{ENGINE_ROOT}}" ls-remote origin HEAD` 并仅取第一列 40 位哈希（断网/无 `origin`/超时则跳过并备注，不阻塞同步）；
   - 仅当两哈希均为 40 位且不相等，且 `git -C "{{ENGINE_ROOT}}" merge-base --is-ancestor <REMOTE_SHA> <LOCAL_SHA>` 返回非零退出码（退出码 0 表示本地超前，不得误报；本地缺少该对象视为有更新）时，提示有新版并询问是否拉取与重跑 `build-antigravity --install`，未经确认绝不改动引擎目录。

### B. 推送口令（「上传进度」「上传目前的进度」「同步推送」）

1. **前置核查与未归档提醒**：核对分支为 `main` 且无进行中合并/变基；扫描各科 `handoffs/` 根目录，若存在未归档 `*-handoff.md`，先提示征得同意归档，或确认只按现有断点推送。
2. **忽略规则与变更范围硬门禁**：
   - 依次校验 `git -C "<LEARN_WORKSPACE>" check-ignore -q .learning/local-env.yaml`、`export/`、`.learning/subjects/test-probe/.stage/`（或实有 `.stage/` 路径）退出码均为 0；任一未被忽略则**硬中止**，先修复 `.gitignore` 再推送；
   - 执行 `git -C "<LEARN_WORKSPACE>" status -sb` 预览全部待提交清单；若发现明显不属于学习库的私人/大体积杂文件，停下向用户确认后再暂存。
3. **暂存与提交**：若有待提交变更，执行 `git -C "<LEARN_WORKSPACE>" add -A` 并用清晰中文信息 `commit`（无变更则跳过提交）。
4. **空远端判断 + 变基推送**：
   - 先运行 `git -C "<LEARN_WORKSPACE>" ls-remote --heads origin main`：
     - **输出非空**：先执行 `git -C "<LEARN_WORKSPACE>" pull --rebase origin main`（冲突则停手汇报并提示 `git stash list` 排查），通过后再推送；
     - **输出为空（空远端首推）**：跳过前置 `pull --rebase`，直接推送；
   - 执行 `git -C "<LEARN_WORKSPACE>" push -u origin HEAD:main` 并汇报推送结果。

## 3. 本地 CLI 命令速查（始终按统一优先级调用）

统一优先级：`.learning/local-env.yaml` 指定路径 → `node "{{ENGINE_ROOT}}/bin/studymate.mjs"` → 全局 `studymate`。

```powershell
# 1. 导出离线网页（支持顶栏「📄 试卷留白模式」打印/PDF）
node "{{ENGINE_ROOT}}/bin/studymate.mjs" export --workspace "<LEARN_WORKSPACE>"

# 2. 生成 2048x1180 高清复盘导图（输入 JSON 须符合 {{PLUGIN_ROOT}}/schemas/summary-map.schema.json）
node "{{ENGINE_ROOT}}/bin/studymate.mjs" summary-map "<输入.json>" "<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg"

# 3. 确定性清洗思维模型 SVG（补 xmlns/显式宽高、白底静态色、转义裸 &、清脚本与隐藏态、0.42->1）
node "{{ENGINE_ROOT}}/bin/studymate.mjs" sanitize-svg "<输入.svg>" "<subject_path>/reference/思维模型/<node_id>-<模型名>.svg" --json

# 4. 交接只读核验（退出 0=ready，退出 1=blocked/needs_delayed_recheck；不移动任何文件）
#    多切片场景下 --file 指向末片（如 p2），自动汇总同 handoff_batch 留根的前序切片与 *-checkpoint.md
node "{{ENGINE_ROOT}}/bin/studymate.mjs" handoff-check --workspace "<LEARN_WORKSPACE>" --file "<末片或full交接稿.md>" --json

# 5. 交接原子归档（仅在同批次切片齐备、核验与账本写入全完成后以末片调用；ok=false 时绝不归档）
node "{{ENGINE_ROOT}}/bin/studymate.mjs" handoff-apply --workspace "<LEARN_WORKSPACE>" --file "<末片或full交接稿.md>" --json
```

- **多切片合批归档契约**：`part` 不是 `total_parts` 最后一项的非终切片（如 `p1`）完成检查后**必须留在 `handoffs/` 根目录暂存（绝不提前移入 `archive/`）**，总控先签发下一切片（如 `p2`）；待同 `handoff_batch` 全部切片齐备后，以末片执行 `handoff-check`，按下方分支决定能否用 `handoff-apply` 一次性将全部切片终稿、匹配派单卡与结转断点原子移入 `handoffs/archive/`。
- 仅请求检查交接时，只报告核验结果，不改账本也不移动文件。以下分支适用于归档请求。
- **失败分支**：前置未通过或需跨日复验（`blocked` / `needs_delayed_recheck`）时不归档。按 `errors` 说明缺口，按 `downgrades` 将列出的已学完前置降级为 `学习中`，安排补练或跨日复验，停止本次入账，不执行 `handoff-apply`。
- **通过分支**：仅 `handoff-check` 返回 `ok: true` 且用户要求入账时，核对终稿和 `checkpoints[]` 结转的 `mistakes`、`evidence` 与正文 `summary`，完成账本更新和导出，再执行 `handoff-apply`。核对返回的 `archived` 与 `progressUpdated`；仅检查交接时不写盘。
