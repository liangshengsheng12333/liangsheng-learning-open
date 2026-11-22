<p align="center"><img src="docs/images/logo.png" width="120" alt="Liangsheng Learning"></p>

<h1 align="center">Liangsheng Learning · 凉笙学习 (Open-Source Edition)</h1>

<p align="center"><b>StudyMate × Good-Learning Fusion Edition · Full-Subject Autonomous Learning & Exam Prep Multi-Agent Skill Suite</b></p>

<p align="center">
<img src="https://img.shields.io/badge/Agent%20Skill-Antigravity%202.0-blue.svg" alt="Antigravity 2.0">
<img src="https://img.shields.io/badge/Version-v2.0.4-green.svg" alt="Version 2.0.4">
<img src="https://img.shields.io/badge/Architecture-Multi--Agent%20DAG-orange.svg" alt="Multi-Agent DAG">
<img src="https://img.shields.io/badge/Workspace-~%2FStudyMate-1c5a40" alt="Default Workspace">
<img src="https://img.shields.io/badge/Persona-Neutral%20LearnLM%20Template-6f42c1" alt="Neutral LearnLM Template">
<img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="MIT License">
</p>

<p align="center"><sub>"Grounded in DAG topology, conquered via 4-step scaffolding; calibrated across dual-track error logs, consolidated through printable reviews."</sub></p>

<p align="center"><a href="README.md">简体中文</a> · English</p>

<p align="center"><a href="#-overview--design-philosophy">Overview</a> · <a href="#-six-core-innovations">Core Features</a> · <a href="#-system-architecture">Architecture</a> · <a href="#-optional-persona-slots--learnlm-starter-template">Tutor Template</a> · <a href="#-workspace-structure">Workspace</a> · <a href="#-quick-start--deployment">Quick Start</a> · <a href="#-faq">FAQ</a></p>

<p align="center"><img src="docs/images/taitou.png" width="860" alt="Liangsheng Learning Banner"></p>

---

## 📖 Overview & Design Philosophy

Traditional conversational LLM tutoring often suffers from four fundamental flaws:
1. **Single-session amnesia**: Every new chat requires re-explaining background, goals, and style preferences; once closed, all progress vanishes without durable persistence.
2. **"Illusion of Mastery" and abrupt difficulty cliffs**: Explanations sound great, yet students freeze when solving real problems because there is no smooth cognitive ladder between passive reading and independent production.
3. **Aimless chapter-grinding & exam disorientation**: Without countdown timelines, spaced repetition, and structured error tracking, users struggle when preparing for real exams or interviews.
4. **Code-only bias**: Many study tools assume all tasks are coding in Python or JavaScript, leaving calculus proofs, linear algebra deductions, and humanities case analyses completely unserved.

**`liangsheng-learning` (凉笙学习)** dissolves these barriers. It systematically unites **StudyMate** (an industrial DAG prerequisite course engine powered by 5 concurrent backend subagents) with **Good-Learning** (a battle-tested methodology featuring exam countdown schedules, 4-step graduated examples, dual-track error logs, and printable blank worksheet modes) to deliver a high-fidelity, evidence-grounded autonomous learning operating system across all disciplines.

> **✨ Open-Source Privacy & Cleanliness Guarantee**: This open-source release is strictly sanitized and **contains zero private character cards or personal learner data**. The default study workspace points to `~/StudyMate`, and it ships with a clean, neutral starter mentor template built on **Google LearnLM pedagogical principles × Socratic questioning** so anyone can clone and use it out of the box.

---

## ✨ Six Core Innovations

### 1. 🎯 Dual-Mode Learning Engine (Deep Mastery vs. Exam Sprint)
- **Long-term Deep Study Mode**: Driven by a topological dependency graph (`curriculum.yaml`) and a knowledge checklist (`reference/KNOWLEDGE_LIST.md`), unlocking subsequent nodes through a rigorous "Understand → Correct → Diagnose → Construct" mastery progression.
- **Exam Countdown Sprint Mode**: Designed for hard deadlines (exams, certifications, technical interviews), superimposing `reference/PLAN.md` over shared curriculum nodes to balance daily knowledge loads, schedule spaced repetitions, and reserve buffer days.

### 2. 🪜 4-Step Scaffolding × 4-Tier Practice Depth
Replaces steep difficulty cliffs with a continuous cognitive gradient:
- **Step 1: Fully-Worked Example** — Reveals complete chains of thought, problem dissection, and standard templates;
- **Step 2: Isomorphic Fill-in-the-Blank** — Retains the overall backbone while challenging students on critical steps or key lines;
- **Step 3: Parametric Variations** — Modifies boundary conditions and constraints to test conceptual transfer;
- **Step 4: Cross-Unit Synthesis** — Synthesizes prior modules to tackle real-world, multi-domain problems.

### 3. 🔬 3 Full-Discipline Lab Archetypes
Expands hands-on practice beyond code snippets with standardized evidence-based testing:
- **`0000-Code Engineering Lab`**: Automated unit testing, test-driven completions, and debugging tasks;
- **`0001-Mathematical Derivation Lab`**: Multi-step formula proofs, calculus deductions, and verifiable subjective problem checking;
- **`0002-Humanities Case Lab`**: Argument deconstruction, counter-argument verification, and factual evidence audits.
- All archetypes adhere to a unified `check.sh` contract: report concrete evidence only, never fabricate success.

### 4. 📓 Dual-Track Error Logging & Sandbox Isolation
- **Machine Track (`misconceptions.yaml`)**: Structured tracking of root causes, trigger contexts, observable evidence, and status (`re-practiced` / `resolved`) to adapt future lessons.
- **Human Track (`reference/错题本.md`)**: Human-friendly notes featuring core takeaways, modified practice problems, and **5 Ebbinghaus spaced-repetition checkboxes ($\square$)**.
- **Anti-Pollution Sandbox**: Diagnostic or dummy data is strictly labeled `[模拟]` and prohibited from contaminating real learner progress files.

### 5. 📄 Offline Interactive Reader + "📄 Blank Worksheet Print Mode"
- Generates fully self-contained offline HTML courseware (`<workspace>/export/index.html`) equipped with local KaTeX rendering and syntax highlighting — **no internet connection required**;
- Features a top-bar **"📄 Blank Worksheet Mode"**: with one click, hide solutions and colored hints, expand blank ruled answer areas, and fold answer keys to the end. Press `Ctrl+P` to print or export standard A4 mock exam sheets.

### 6. 🗺️ 2048×1180 High-Definition Review Mindmaps (SVG)
- Automatically compiles node milestones and misconception boundaries into a crisp 2048×1180 vector SVG mindmap (`reference/复盘导图/每日复盘导图-<date>.svg`);
- Embeds directly into the offline reader's reference panel for smooth zooming and visual review.

---

## 🏛️ System Architecture

Inside Google Antigravity, Liangsheng Learning v2.0 separates academic orchestration from single-lesson tutoring across **two top-level entry skills + 5 backend committee subagents + a `handoffs/` sandbox**:

```mermaid
flowchart TD
    User["Student (User)"] <-->|"Curriculum intake / archive / maps / sync"| LL["Academic Coordinator (liangsheng-learning)"]
    User <-->|"1 Window = 1 Lesson: 6-Step Tutoring + generative_ui"| LT["Dedicated Tutor (liangsheng-tutor)"]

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
    LL -->|"6. Archive + dual-track error logs + unlock"| Export["<workspace>/export/index.html\n(with Blank Print Mode & 2048x1180 SVG)"]
```

- **Physical Dual-Window Isolation**: `liangsheng-learning` owns intake interviews, scheduling the 5 subagents, written-tone polishing (`written_tone_hint`), official progress updates, mindmap rendering, and Git sync; `liangsheng-tutor` runs 1 lesson or slice per window and writes only to `<subject_path>/handoffs/` without touching official progress files or Git.
- **Persona & Machine Isolation**: `.learning/personas/` decouples optional discipline-specific teaching styles from engine logic, while `.learning/local-env.yaml` (gitignored) keeps machine-specific CLI, compiler, and React paths isolated across devices.

---

## 🎭 Optional Persona Slots & LearnLM Starter Template

This open-source edition **ships with zero private character cards**, while preserving the extensible persona slot architecture:

- **Zero-Config Neutral Fallback**: When `.learning/personas/` is not yet present in your workspace, the tutor automatically runs in a calm, rigorous, patient private-tutor voice with zero setup friction.
- **Built-in LearnLM × Socratic Starter Template**: Includes a clean, neutral starter card at [templates/personas/mentor.md](templates/personas/mentor.md) and registry [templates/personas/registry.yaml](templates/personas/registry.yaml), engineered around:
  - **Google LearnLM 5 Pedagogical Principles** (Inspire Active Learning, Manage Cognitive Load, Adapt to the Learner, Stimulate Curiosity, Deepen Metacognition);
  - **Socratic Anti-Shortcut Discipline** (gently declines direct-answer requests, probes lucky guesses, prohibits writing full homework/proofs);
  - **Dual-Track Analogies + 3-Part Diagnostic Feedback** (formal definitions paired with real-world intuition and explicit analogy boundaries).
- **Optional Customization**: Copy the starter template into `<workspace>/.learning/personas/<name>.md` and bind subjects in `<workspace>/.learning/personas/registry.yaml` whenever you want specialized coaching styles per discipline.

---

## 📂 Workspace Structure

Course materials, shared memory, optional persona cards, and sandbox handoffs live inside your dedicated study workspace (priority: explicit path -> `LIANGSHENG_STUDY_WORKSPACE` -> `STUDYMATE_WORKSPACE` -> `LEARN_WORKSPACE` -> default `~/StudyMate`):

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
│       └── reference/               # KNOWLEDGE_LIST.md, PLAN.md, 错题本.md, 复盘导图/*.svg
└── export/                          # Self-contained offline reader (index.html)
```

### Source Repository Layout

Following [ADR-0018](docs/adr/0018-脱离上游独立维护.md), the repository is maintained as an independent hard fork of StudyMate v2.0.4 with domain-grouped directories:

| Directory | Purpose |
| --- | --- |
| `skills/` | Unified root for all skill sources: `liangsheng/` (dual top-level entries), `roles/` (12 standardized role & protocol skills), `dsh/` (DSH presets), and `platforms/` (`antigravity/`, `openai/`) |
| `bin/` | CLI & host entrypoints (`studymate.mjs`, `dsh-plugin.ts`) with platform builders in `antigravity/`, `openai/`, and `shared/` |
| `lib/` | Native TypeScript engine organized as acyclic architectural domains (`core/`, `util/`, `data/`, `routes/`, `host/`, `tools/`, `tasks/`, `watch/`, `ask/`, `lab/`, `export/`, `reach/`, `katex/`) plus browser reader `client.js` |
| `templates/` | Workspace scaffolds grouped into `records/` (YAML configs/records), `reference/` (Markdown study templates), `personas/` (neutral LearnLM starter mentor template), `lab/`, and `lab-archetypes/` |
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

### 2. Google Antigravity Setup

Build and install the plugin directly into Antigravity with the native CLI:

```bash
node bin/studymate.mjs build-antigravity --install
```

This command automatically:
1. Compiles all 5 subagents, 12 skill specifications, schemas, and templates;
2. Deploys the multi-agent bundle into `~/.gemini/config/plugins/studymate`;
3. Registers the dual top-level entry skills linked to your local source: `~/.gemini/config/skills/liangsheng-learning/SKILL.md` (academic coordinator, dispatch, archival, and passphrase sync) and `~/.gemini/config/skills/liangsheng-tutor/SKILL.md` (dedicated single-module interactive tutor with optional persona mounting and multimodal visualization).

#### Activation
- **Coordinator window (`liangsheng-learning`)**: *"开启凉笙学习"* / *"我想学 C++"* / *"帮我备考计算机网络"* / *"同步进度"* / *"上传进度"*
- **Dedicated tutor window (`liangsheng-tutor`)**: *`/liangsheng-tutor 请按派单卡开课：<subject_path>/handoffs/dispatch-*.md`*

### 3. Exporting Offline Courseware & Blank Worksheets

```powershell
# Export default workspace (~/StudyMate) or pass your custom workspace path
node "bin/studymate.mjs" export --workspace "~/StudyMate"

# Export a single subject
node "bin/studymate.mjs" export --subject "cpp-primer"
```

Open `<workspace>/export/index.html` in any browser, click **"📄 试卷留白模式"**, and press `Ctrl+P` to generate your paper test sheet.

### 4. Generating Review Mindmaps (SVG)

```powershell
node "bin/studymate.mjs" summary-map "<input.json>" "<output.svg>"
```

Generates a self-contained `2048×1180` SVG review mindmap (for example `<subject_path>/reference/复盘导图/每日复盘导图-<YYYY-MM-DD>.svg`) with zero Python dependency, ready for inline preview in the offline reader's Reference panel.

### 5. Running Tests

```bash
npm test
node --test scripts/tests/test_liangsheng_fusion.mjs
npm run test:benchmark
```

---

## ❓ FAQ

<details>
<summary><b>Q1: Does this open-source version include any private persona cards or personal history?</b></summary>

No. All personal disk paths, private persona cards, and private git history have been removed. The default workspace defaults to `~/StudyMate`, and `templates/personas/mentor.md` provides a strictly neutral starter template grounded in Google LearnLM pedagogical principles and Socratic tutoring.
</details>

<details>
<summary><b>Q2: Does it support non-coding subjects like Calculus, Linear Algebra, or Law?</b></summary>

Yes. Beyond `0000-示例` for software engineering, `templates/lab-archetypes/` includes `0001-数理备考示例` (step-by-step mathematical proof checking) and `0002-人文案例示例` (argument & factual evidence auditing).
</details>

---

## 📜 License & Acknowledgments

- Released under the [MIT License](LICENSE);
- Built upon the robust multi-agent architecture from [StudyMate](https://github.com/Miaotofu01/Study-Mate);
- Inspired by the pedagogical principles of Good-Learning and Google LearnLM.
