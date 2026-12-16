<p align="center"><img src="docs/images/logo.png" width="120" alt="Liangsheng Learning"></p>

<h1 align="center">Liangsheng Learning · 凉笙学习 (Open-Source Edition)</h1>

<p align="center"><b>StudyMate × Good-Learning Fusion Edition · Full-Subject Autonomous Learning & Exam Prep Multi-Agent Skill Suite</b></p>

<p align="center">
<img src="https://img.shields.io/badge/Agent%20Skill-Antigravity%202.0-blue.svg" alt="Antigravity 2.0">
<img src="https://img.shields.io/badge/Version-v2.0.4%20%7C%20v3.1%20Engine-green.svg" alt="Version 2.0.4 | v3.1 Engine">
<img src="https://img.shields.io/badge/Architecture-Multi--Agent%20DAG-orange.svg" alt="Multi-Agent DAG">
<img src="https://img.shields.io/badge/Workspace-~%2FStudyMate-1c5a40" alt="Default Workspace">
<img src="https://img.shields.io/badge/Persona-Neutral%20LearnLM%20Template-6f42c1" alt="Neutral LearnLM Template">
<img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT License">
</p>

<p align="center"><sub>"Grounded in DAG topology, conquered via 4-step scaffolding; calibrated across dual-track error logs, consolidated through printable reviews."</sub></p>

<p align="center"><a href="README.md">简体中文</a> · English</p>

<p align="center"><a href="#-overview--design-philosophy">Overview</a> · <a href="#-core-innovations">Core Features</a> · <a href="#-system-architecture">Architecture</a> · <a href="#-optional-persona-slots--learnlm-starter-template">Tutor Template</a> · <a href="#-workspace-structure">Workspace</a> · <a href="#-quick-start--deployment">Quick Start</a> · <a href="#-scope-compatibility--data-permissions">Scope & Privacy</a> · <a href="#-faq">FAQ</a></p>

<p align="center"><img src="docs/images/taitou.png" width="860" alt="Liangsheng Learning Banner"></p>

---

## 📖 Overview & Design Philosophy

Traditional conversational LLM tutoring often suffers from four fundamental flaws:
1. **Single-session amnesia**: Every new chat requires re-explaining background, goals, and style preferences; once closed, all progress vanishes without durable persistence.
2. **"Illusion of Mastery" and abrupt difficulty cliffs**: Explanations sound great, yet students freeze when solving real problems because there is no smooth cognitive ladder between passive reading and independent production.
3. **Aimless chapter-grinding & exam disorientation**: Without countdown timelines, spaced repetition, and structured error tracking, users struggle when preparing for real exams or interviews.
4. **Code-only bias**: Many study tools assume all tasks are coding in Python or JavaScript, leaving calculus proofs, linear algebra deductions, and humanities case analyses completely unserved.

**`liangsheng-learning` (凉笙学习)** dissolves these barriers. It systematically unites **StudyMate** (an industrial DAG prerequisite course engine powered by 5 concurrent backend subagents) with **Good-Learning** (a battle-tested methodology featuring exam countdown schedules, 4-step graduated examples, dual-track error logs, and printable blank worksheet modes), focused on **Google Antigravity** and upgraded with the **v3.1 Master Teaching Engine & Deterministic Local CLI** ([ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md)), to deliver a high-fidelity, evidence-grounded autonomous learning operating system across all disciplines.

> **✨ Open-Source Privacy & Cleanliness Guarantee**: This open-source release is strictly sanitized and **contains zero private character cards or personal learner data**. The default study workspace points to `~/StudyMate`, and it ships with a clean, neutral starter mentor template aligned with the **v3.1 Master Teaching Playbook (`teaching-playbook.md`) × Google LearnLM pedagogical principles** so anyone can clone and use it out of the box.

---

## ✨ Core Innovations

### 1. 🎯 Dual-Mode Learning Engine (Deep Mastery vs. Exam Sprint)
- **Long-term Deep Study Mode**: Driven by a topological dependency graph (`curriculum.yaml`) and a knowledge checklist (`reference/KNOWLEDGE_LIST.md`), unlocking subsequent nodes through a rigorous "Understand → Correct → Diagnose → Construct" mastery progression.
- **Exam Countdown Sprint Mode**: Designed for hard deadlines (exams, certifications, technical interviews), superimposing `reference/PLAN.md` over shared curriculum nodes to balance daily knowledge loads, schedule spaced repetitions, and reserve buffer days.

### 2. 🧠 v3.1 Master Teaching Engine (`teaching-playbook.md`)
- **Explain-Before-Probing (No Cold Guessing)**: Establishes problem necessity first ("Pain Point Before Definition"), immediately honors direct-help requests without Socratic traps, and probes only when prerequisites exist;
- **3-Stage Faded Worked Examples + 4-Step Misconception Surgery + 4-Tier Help Escalation**: Eliminates the cliff between reading and solving, falsifies faulty intuitions at extreme boundaries, and gracefully closes a stuck point after at most 2 formal remediation turns;
- **Feynman No-Jargon Teach-Back & Humanities Critical Inquiry**: Built-in jargon-free teach-back, Sandel-style ethical dilemmas, Steelman defense, primary vs. secondary source auditing, and step-by-step interactive SVG / dual-model comparison widgets.

### 3. 🪜 4-Step Scaffolding × 3 Full-Discipline Lab Archetypes
- Graduated 4-step examples (**Fully-Worked → Isomorphic Fill-in → Parametric Variation → Cross-Unit Synthesis**) paired with 4-tier practice depth;
- Three standardized evidence-based lab archetypes sharing the unified `check.sh` contract (report real evidence only, never fabricate success):
  - **`0000-Code Engineering Lab`**: Automated unit testing, test-driven completions, and debugging tasks;
  - **`0001-Mathematical Derivation Lab`**: Multi-step formula proofs, calculus deductions, and verifiable subjective problem checking;
  - **`0002-Humanities Case Lab`**: Argument deconstruction, counter-argument verification, and factual evidence audits.

### 4. 📓 Dual-Track Error Logging & Deterministic Handoff CLI
- **Machine Track (`misconceptions.yaml`) + Human Track (`reference/错题本.md`)**: Tracks structured root causes alongside human-friendly notes with 5 spaced-repetition checkboxes (`☐`), keeping `[模拟]` diagnostic data strictly isolated;
- **Deterministic CLI Gates**: Ships `studymate handoff-check` / `handoff-apply` (verifying slice batches, cross-day delayed prerequisite rechecks, checkpoint carryover, and atomic archival) and `studymate sanitize-svg` (sanitizing classroom mental-model SVGs into portable static assets under `reference/思维模型/`).

### 5. 📄 Offline Interactive Reader + "📄 Blank Worksheet Print Mode"
- Generates fully self-contained offline HTML courseware (`<workspace>/export/index.html`) equipped with local KaTeX rendering, grouped reference directory folding, and syntax highlighting — **no internet connection required**;
- Features a top-bar **"📄 Blank Worksheet Mode"**: hide solutions and colored hints with one click, expand blank ruled answer areas, fold answer keys to the end, and press `Ctrl+P` to print standard A4 mock exam sheets.

### 6. 🗺️ 2048×1180 Review Mindmaps & Mental Model SVGs
- Compiles node milestones and misconception boundaries into a crisp `2048×1180` vector SVG mindmap (`reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`, backward-compatible with legacy root mindmaps);
- Preserves sanitized classroom mental-model diagrams in `reference/思维模型/<node_id>-<model>.svg`, rendered inline in the offline reader's Reference panel.

---

## 🏛️ System Architecture

The npm package version is `2.0.4`. Inside Google Antigravity, the **v3.1** teaching engine hands off one lesson or lesson slice at a time. It separates academic orchestration from single-lesson tutoring across **two top-level entry skills + 5 backend committee subagents + a `handoffs/` sandbox**:

```mermaid
flowchart TD
    User["Student (User)"] <-->|"Intake / Flash Diagram / Archive / Maps / Sync"| LL["Academic Coordinator (liangsheng-learning)"]
    User <-->|"One lesson or slice per tutor window, with a written handoff"| LT["Dedicated Tutor (liangsheng-tutor)"]

    subgraph Subagents ["Antigravity Backend Subagents (agents/*.md)"]
        RS["Resource Scout (resource-scout)"]
        IS["Image Scout (image-scout)"]
        CD["Curriculum Designer (curriculum-designer)"]
        LC["Learning Coach (learning-coach)"]
        PE["Practice Evaluator (practice-evaluator)"]
    end

    LL -->|"1. Parse goals & local docs"| RS
    RS -->|"RESOURCES.md (Sources & Gaps)"| LL
    LL -->|"2. Concurrent dispatch (invoke_subagent)"| IS
    LL -->|"2. Concurrent dispatch (invoke_subagent)"| CD
    IS -->|"Image pool & 7-column index pool.md"| LL
    CD -->|"Dependency DAG curriculum.yaml"| LL
    LL -->|"3. Written-tone hint + draft lessons & anchors"| LC
    LC -->|"Lesson Markdown (lessons/)"| LL
    LL -->|"4. Author 4-tier quizzes & labs"| PE
    PE -->|"quiz.json & lab/ packages"| LL
    LL -->|"5. .stage/ quality gate + export"| Dispatch["Issue handoffs/dispatch-*.md"]
    Dispatch -.->|"Open new window /liangsheng-tutor"| LT
    LT -->|"Write handoffs/*-handoff.md or checkpoint.md"| LL
    LL -->|"6. handoff-check/apply + error logs + sanitize-svg"| Export["<workspace>/export/index.html\n(Blank Print Mode, Mental Models & 2048x1180 SVG)"]
```

- **Physical Dual-Window Isolation**: `liangsheng-learning` owns intent routing, flash diagramming, intake interviews, scheduling the 5 subagents, written-tone polishing (`written_tone_hint`), deterministic `handoff-check`/`handoff-apply` archival, mindmap rendering, and passphrase-gated Git sync; `liangsheng-tutor` runs 1 lesson or slice per window and writes only to `<subject_path>/handoffs/` without touching official progress files or Git.
- **3-Layer Voice & Machine Isolation**: Coordinator reads only `controller_voice_hint`, courseware receives only `written_tone_hint`, and dedicated tutoring loads the optional Tier 1 runtime persona card (never loading `lore/`). `.learning/local-env.yaml` (gitignored) keeps machine-specific CLI, compiler, and React paths isolated across devices.

---

## 🎭 Optional Persona Slots & LearnLM Starter Template

This open-source edition **ships with zero private character cards**, while preserving the extensible persona slot architecture:

- **Zero-Config Neutral Fallback**: When `.learning/personas/` is not yet present in your workspace, the tutor automatically runs in a calm, rigorous, patient private-tutor voice with zero setup friction.
- **Built-in v3.1 LearnLM Starter Template**: Includes a clean, neutral Tier 1 runtime starter card at [templates/personas/mentor.md](templates/personas/mentor.md) and registry [templates/personas/registry.yaml](templates/personas/registry.yaml), engineered around:
  - **6-Section Drift-Resistant Runtime Card** (`核心声纹锚`, `出身与治学本能`, `情境触发表`, `正向语言边界`, `对话短交换样例`, `回位短锚`) with periodic/event-driven anchor refreshes;
  - **v3.1 Pedagogical Alignment** (pain point before definition, explain-before-probing, instant direct-help override, extreme-boundary falsification, and strict no-ghostwriting discipline for labs/proofs);
  - **3-Layer Voice Separation** (`written_tone_hint`, `controller_voice_hint`, and runtime card).
- **Optional Customization**: Copy the starter template into `<workspace>/.learning/personas/<name>.md` and bind subjects in `<workspace>/.learning/personas/registry.yaml` whenever you want specialized coaching styles per discipline.

---

## 📂 Workspace Structure

Course materials, shared memory, optional persona cards, and sandbox handoffs live inside your dedicated study workspace (priority: explicit `--workspace` -> `LIANGSHENG_STUDY_WORKSPACE` -> `STUDYMATE_WORKSPACE` -> `LEARN_WORKSPACE` -> current directory `cwd` (when it contains `.learning/subjects/`) -> default `~/StudyMate`; a directory counts as a workspace when `.learning/subjects/` exists):

```text
~/StudyMate/
├── .learning/
│   ├── MEMORY.yaml                  # Cross-subject learner profile & accumulated experience
│   ├── local-env.yaml               # Gitignored per-machine CLI / toolchain / React paths
│   ├── personas/                    # (Optional) persona registry.yaml & custom mentor cards
│   └── subjects/<slug>/
│       ├── subject.yaml             # Subject metadata & learning mode
│       ├── MISSION.md               # Subject mission, constraints & out-of-scope
│       ├── MEMORY.yaml              # Subject-scoped notes & operational experience
│       ├── RESOURCES.md             # Authoritative sources & evidence gaps
│       ├── GLOSSARY.md              # Subject terminology glossary
│       ├── curriculum.yaml          # Dependency DAG nodes & objectives
│       ├── progress.yaml            # Node mastery states & timestamps
│       ├── misconceptions.yaml      # Machine-readable error log
│       ├── lessons/                 # Course Markdown & .quiz.json question pools
│       ├── assets/img/pool/         # Curated image pool & pool.md index
│       ├── lab/                     # 3-archetype practical labs & check.sh scripts
│       ├── attempts/                # Learner submissions & verification artifacts
│       ├── handoffs/                # dispatch-*.md, *-checkpoint.md, *-handoff.md, archive/
│       ├── learning-records/        # Evidence-backed completion logs
│       └── reference/               # KNOWLEDGE_LIST.md, PLAN.md, 错题本.md, 复盘导图/*.svg, 思维模型/*.svg
└── export/                          # Self-contained offline reader (index.html)
```

### Source Repository Layout

Following [ADR-0018](docs/adr/0018-脱离上游独立维护.md) and [ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md), the repository is maintained as an independent hard fork focused on **Google Antigravity** and local offline export CLI (DSH host runtime, OpenAI/Codex plugin adapters, and legacy Python mindmap scripts have been retired):

| Directory | Purpose |
| --- | --- |
| `skills/` | Unified root for skill sources: `liangsheng/` (dual top-level entries & `references/`), `roles/` (12 standardized role & protocol skills), and `platforms/antigravity/` (Antigravity plugin manifest & routing rules) |
| `bin/` | Deterministic local CLI (`studymate.mjs` with 6 subcommands: `build-antigravity`, `export`, `summary-map`, `sanitize-svg`, `handoff-check`, `handoff-apply`) plus Antigravity & shared builders in `antigravity/` and `shared/` |
| `lib/` | Native TypeScript engine converged into 5 acyclic domains (`core/`, `util/`, `data/`, `export/`, `katex/`) plus the zero-build offline reader `client.js` |
| `templates/` | Workspace scaffolds grouped into `records/` (YAML configs/records & `workspace.gitignore`), `reference/` (Markdown study templates), `personas/` (neutral v3.1 LearnLM starter mentor template), `lab/`, and `lab-archetypes/` |
| `schemas/` · `scripts/` · `docs/` | JSON Schema contracts, automated test/release gates, and usage/spec/ADR documentation |

---

## 🚀 Quick Start & Deployment

### Prerequisites
- **Node.js**: `^22.19.0` or `>=24.0.0`
- **Google Antigravity IDE**
- **For Offline Export**: `react` and `react-dom` available globally (`npm i -g react react-dom`) or via `STUDYMATE_REACT_DIR`

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/liangshengsheng12333/liangsheng-learning-open.git
cd liangsheng-learning-open
npm install
```

### 2. Google Antigravity Setup (Full Dual-Window Edition · Recommended)

Build and install the plugin and dual top-level skills directly into Antigravity with the native CLI:

```bash
node bin/studymate.mjs build-antigravity --install
```

This command automatically:
1. Compiles all 5 subagents, 12 skill specifications, schemas, and templates;
2. Deploys the multi-agent bundle into `~/.gemini/config/plugins/studymate`;
3. Renders and registers both top-level entry skills and their companion reference manuals (`~/.gemini/config/skills/liangsheng-learning/` and `~/.gemini/config/skills/liangsheng-tutor/`, including `teaching-playbook.md`, `visualization.md`, `handoff-template.md`, and `dispatch-and-sync.md`) bound to your local plugin and engine roots.

> **ZIP Distribution Note**: Running `npm run build:antigravity` and importing `dist/antigravity/studymate-antigravity.zip` installs only the plugin bundle (without the global dual top-level skills), automatically falling back to the built-in `learning-system` single-entry mode. Use `--install` above for the full dual-window tutoring workflow.

#### Activation
- **Coordinator window (`liangsheng-learning`)**: *"开启凉笙学习"* / *"图解快闪：讲解 TCP 拥塞控制"* / *"我想学 C++"* / *"帮我备考计算机网络"* / *"同步进度"* / *"上传进度"*
- **Dedicated tutor window (`liangsheng-tutor`)**: *`/liangsheng-tutor 请按派单卡开课：<subject_path>/handoffs/dispatch-*.md`*

### 3. Essential CLI Commands (Export, Mindmaps, SVG Sanitizer & Handoff Gates)

```powershell
# Export workspace (always pass --workspace explicitly to avoid config drift)
node "bin/studymate.mjs" export --workspace "~/StudyMate"

# Export a single subject
node "bin/studymate.mjs" export --workspace "~/StudyMate" --subject "cpp-primer"

# Generate 2048x1180 SVG review mindmap
node "bin/studymate.mjs" summary-map "<input.json>" "<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg"

# Sanitize a mental-model SVG into a static safe vector graphic (pass --in-place to overwrite)
node "bin/studymate.mjs" sanitize-svg "<input.svg>" "<subject_path>/reference/思维模型/<node_id>-<model>.svg" --json

# Read-only verification of a completed final-slice (or full) tutor handoff without moving files
node "bin/studymate.mjs" handoff-check --workspace "~/StudyMate" --file "<final-handoff.md>" --json

# Atomically archive the matched batch (dispatches, checkpoints, and handoffs) after check, ledger update, and export succeed
node "bin/studymate.mjs" handoff-apply --workspace "~/StudyMate" --file "<final-handoff.md>" --json
```

Open `<workspace>/export/index.html` in any browser, click **"📄 试卷留白模式"**, and press `Ctrl+P` to generate your paper test sheet.

### 4. Running Tests

```bash
npm test
npm run guard:export
npm run test:benchmark
npm run test:release
```

---

## 🛡️ Scope, Compatibility & Data Permissions

- **Intended Scope**: Structured self-study, deadline-driven exam preparation, evidence-backed misconception review, offline static courseware export (with printable blank worksheets), and vector mindmap/mental-model generation. Routine software development, debugging, and repo maintenance requests do not auto-trigger learning workflows.
- **Host & Platform Support**: Focused on **Google Antigravity** ([ADR-0019](docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md); DSH host runtime, OpenAI/Codex adapters, and legacy Python mindmap scripts have been retired). Runs on Node.js (zero Python dependency) across Windows, macOS, and Linux, defaulting to `~/StudyMate`.
- **Local-First Privacy & Sandbox Boundaries**: All learning records stay locally in `<LEARN_WORKSPACE>` with zero telemetry or credential harvesting. The plugin directory is read-only; `liangsheng-tutor` writes exclusively inside `<subject_path>/handoffs/` and never mutates official records or runs Git commands. Git sync executes only on explicit user passphrase commands and enforces `.gitignore` protection for `.learning/local-env.yaml`, `export/`, and `.stage/`.

---

## ❓ FAQ

<details>
<summary><b>Q1: Does this open-source version include any private persona cards or personal history?</b></summary>

No. All personal disk paths, private persona cards, and private git history have been removed. The default workspace defaults to `~/StudyMate`, and `templates/personas/mentor.md` provides a strictly neutral starter template grounded in the v3.1 Master Teaching Playbook and Google LearnLM pedagogical principles.
</details>

<details>
<summary><b>Q2: Does it support non-coding subjects like Calculus, Linear Algebra, or Law?</b></summary>

Yes. Beyond `0000-示例` for software engineering, `templates/lab-archetypes/` includes `0001-数理备考示例` (step-by-step mathematical proof checking) and `0002-人文案例示例` (argument & factual evidence auditing), complemented by v3.1's humanities critical inquiry toolkit (Sandel dilemmas, Steelman defense, primary/secondary source boundaries).
</details>

---

## 📜 License & Acknowledgments

- Released under the [MIT License](LICENSE);
- Built upon the robust multi-agent architecture from [StudyMate](https://github.com/Miaotofu01/Study-Mate);
- Inspired by the pedagogical principles of Good-Learning and Google LearnLM.
