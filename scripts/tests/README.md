# 回归测试

默认检查与 GitHub Actions 共用一个入口：

```sh
npm test
```

需要 Node.js（支持范围看 `package.json` 的 `engines`）。**不需要 Python**：引擎随包发 TypeScript，`node` 直接跑 `.ts`（Node 原生类型擦除）。`npm ci` 装 devDependencies（`typescript` 与 `@types/node`）——类型门禁要它们。**各命令的前置以本文件为准**，别处只给指针：Actions 实际用 Node 24，只在 Ubuntu 上跑一次，不展开系统和运行时矩阵。默认检查只跑类型检查、Antigravity 插件打包、引擎（纯函数域/数据层/离线导出）、静态契约与发布逻辑，不安装外部宿主或浏览器，不调用模型（DSH 运行时、安装器与 OpenAI/Codex 插件及其测试已随 [ADR-0019](../../docs/adr/0019-退役DSH与OpenAI适配聚焦Antigravity.md) 退役）。

测试使用临时目录，不读写学生的 `workspace/`。

## 按需运行

| 命令 | 范围 |
| --- | --- |
| `npm test` | 全部默认功能回归，与 CI 一致 |
| `npm run test:types` | TypeScript 严格类型检查 |
| `npm run test:antigravity` | Antigravity 插件 ZIP、原生 agents、双顶层入口、导出保护与重复构建 |
| `npm run test:release` | 版本、changelog、重试和发布保护 |
| `npm run test:static` | 技能调用面与提示词规则归属、词表与发布元数据、文档悬空引用、Antigravity skill 转换（`npm test` 已含这一层，这里可单独跑） |
| `npm run guard:export` | 离线导出产物构建期泄漏守卫 |
| `npm run test:browser` | 真实浏览器渲染测试（阅读端本体、阅读位置、导出产物 `file://` 离线渲染与公式、四路由 × 三档视口、课件页正文与页头、相关课件站内跳转），浏览器二进制自动探测 |
| `npm run test:benchmark` | 仿真基准测试（按需运行） |

提示词与文档契约、Antigravity 技能转换这一层（`--static`）**已并入 `npm test`**，CI 每次都会跑；保留为本地按需命令的主要是真实 Chrome 浏览器套件（`test:browser`）——它依赖本机浏览器环境，不适合作为默认门禁。`scripts/release/checks.mjs` 显式列出各层套件，并带覆盖断言与存活自检：新增套件若未登记进分组（core / `--static` / `--browser`）或 `MANUAL_ONLY`，门禁会直接报错停下。

旧脚本入口（如仍保留）：

```sh
bash scripts/tests/run_tests.sh            # 等同 npm test
bash scripts/tests/run_tests.sh --static   # 仅静态检查
bash scripts/tests/run_tests.sh --browser  # 默认功能回归 + 浏览器测试
```

## 默认功能套件

| 套件 | 覆盖行为 |
| --- | --- |
| `test_docs_references.mjs` | 文档悬空引用：README、`docs/**`、`skills/{roles,liangsheng,platforms/antigravity}/**` 里的相对链接、行内代码里的仓库路径，以及 `lib/**`/`bin/**` 源码注释里的仓库路径都必须在盘上真实存在（历史设计文档显式列为例外） |
| `test_skill_frontmatter.mjs` | 12 份角色/协议技能的调用面：5 个角色两个面都关、总控与 6 个协议两个面都开、布尔值形状 |
| `test_statuses.mjs` | 三档词表与 schema 逐字对齐、旧六档只活在读侧映射里、题型/课型词表与 schema 一致，以及 `lib/data/library.ts` 那份字面量与 `lib/core/rules.ts` 不分叉 |
| `test_release_metadata.mjs` | `package.json` 的版本等于最新可达的 `v*` tag（本地浅克隆跳过，CI 里读不到 tag 就红） |
| `test_antigravity_plugin.mjs`、`test_antigravity_skills.mjs`、`test_liangsheng_fusion.mjs` | Antigravity 插件包含 5 个原生子代理、12 个内部技能与双顶层全局入口、无 0 字节文件、占用的输出目录不被清空、构建可重复、凉笙融合规则契约 |
| `scripts/release/release.test.mjs` | 版本计算、更新记录、历史 tag、PR 去重、制品校验与重试保护 |
| `test_host_library_payload.mjs`、`test_host_reference_fence.mjs`、`test_host_path_boundary.mjs`、`test_host_yaml_workspace.mjs`、`test_host_v02_workspace.mjs`、`test_host_attempts_fence.mjs` | 数据层（`lib/data/**`、`lib/util/**`）特征化测试：payload 顶层与科目/节点形状、旧六档→三档、锚点四态、`operationId` 幂等重放、`expectedVersion` 冲突拒绝、路径越界、YAML 子集与工作区定位。数据在临时目录现造现弃，不碰真实工作区 |
| `test_host_perf_budget.mjs` | **性能预算**（目标态规格 §10.3）：相对工作区规模（16 课 vs 64 课）的确定性文件系统调用比例断言，不依赖挂钟时间 |
| `test_host_paths.mjs` | 路径包含判据本身（`lib/util/paths.ts`）：兄弟前缀目录、父目录与 `..`、尾分隔符、软链越界、断链边界值 |
| `test_core_schema_subset.mjs` | JSON Schema 子集校验器（`lib/core/schema.ts`）：关键字枚举表与真 schema 对齐、不支持的关键字不静默放行 |
| `test_validators_curriculum.mjs`、`test_validators_progress_subject.mjs`、`test_validators_handoff.mjs` | 大纲 DAG 与带位置 YAML 校验、进度与科目引用完整性、staged `.stage/.../deliver/` 交接门禁校验 |
| `test_core_*.mjs`、`test_rules_pure.mjs`、`test_core_coverage_floor.mjs` | 纯函数域（`lib/core/**`）的内容格式、锚点、题库、记忆投影、四层判定与证据规则、不 import `node:*` 边界及覆盖率下限 |
| `test_architecture_boundaries.mjs` | 架构边界与依赖无环（#69）：扫真实源码构建 import 图，按文件顶部**域规则表**断言无跨界引用与无环（`lib/` 收敛为 `core` / `util` / `data` / `export` / `katex` 与 `client.js`） |
| `test_client_*.mjs` | 阅读端纯逻辑与呈现契约（Node 里跑真 `lib/client.js` + React 桩）：公式排版与按需携带判据对账、三栏让位、主观题字段、相关课件站内跳转、坏科目隔离、阅读位置、字号与主题 token |
| `test_export_static_page.mjs`、`test_export_leak_guard.mjs`、`test_export_cli.mjs`、`test_cli_mvp.mjs` | 离线导出（`lib/export/**`）与 CLI（`bin/studymate.mjs`）：自包含静态页面与 `studymate-client.js` 逐字节一致、KaTeX 按需携带、构建期泄漏守卫及反证、六个 CLI 的端到端行为（`build-antigravity`、`export`、`summary-map`、`sanitize-svg`、`handoff-check`、`handoff-apply`） |

## 提示词规则归属

`test_skill_rules.mjs` 逐条断言核心可执行教学与协作规则都在位。片段**住在哪**由 `rule-owners.json` 声明，不由它挂在哪个技能下决定：

| 键 | 是什么 | 怎么写 |
| --- | --- | --- |
| `reaches` | 谁加载谁（`learning-system` → 它开场加载的协议；角色 → 它自己加载的规范） | 只在真有加载关系时写；名字写错、指向不存在的技能会当场报错 |
| `moved` | 某条规则的正文其实住在哪个协议里：`{技能: {规则说明: owner}}` | 把一条规则从总控搬进它加载的协议时，提示词改一处 + 这里加一行，**断言不用动** |

断言问的是「这个技能够不够得着这条规则」：owner 默认是键所在的技能，声明过 `moved` 就按声明走，且 owner 必须在该技能的 `reaches` 名单里。表里的死条目也会报错，不让声明悄悄空转。

## 技能正文与代码对账

`test_skill_contracts.mjs` 把技能正文里点名的词表与代码里的唯一出处对上：

- **Antigravity 导出转换**：实跑 Antigravity 技能兼容改写（映射表在 `bin/antigravity/antigravity-skill-compat.mjs`），确保导出件里不残留已退役工具名，且落在对应的自查清单或本地 `studymate` CLI 命令上。
- **词表对齐**：`layered-practice` 的四层（含义与通过标准）与四种题型（服务哪一层、必备字段）必须与 `lib/core/rules.ts` 的 `LAYERS` / `LAYER_RULES` / `QUESTION_KINDS` / `QUESTION_KIND_SHAPES` / `QUESTION_RULES` 逐字一致；`evidence-check` 的可信度排序与排除清单必须与 `EVIDENCE_BY_TRUST` / `NON_INDEPENDENT_EVIDENCE` 逐条一致。
- **旧词与旧脚本禁入**：两个教学协议与五个角色的技能里不写旧 Python 引擎脚本命令，也不再出现旧六档与旧四层名。

## 浏览器套件与手动工具

浏览器断言套件（`npm run test:browser`）都走同一个骨架 [browser/harness.mjs](browser/harness.mjs)：
探测本机浏览器 → 起 CDP → 收**控制台错误 / 页面错误（未捕获异常）/ 失败请求** → 每个场景出截图与 `summary.json`。
另收 `Network.requestWillBeSent` 进 `ctx.requests`（用于断言 `file://` 下零多余网络请求）。

| 文件 | 用途 |
| --- | --- |
| `browser/reading_test.mjs` | **阅读端本体**：把真的 `lib/client.js` 挂进夹具页，走「主页 → 科目页（路线图 aria-label + 视觉隐藏表格）→ 课件页（三栏、进度条、窄轨）」、动效四档与亮暗对比度 |
| `browser/reading_routes_test.mjs` | **四路由 × 三档视口**（宽档 / 窄档 800×900 / 紧档 700×900）：主页 / 科目主页 / 课件页 / 搜索四面 × 亮暗对比度、三栏几何与抽屉让位、空白与半份退化态、搜索长 URL 折行、右栏题库布局 |
| `browser/reading_position_test.mjs` | 阅读位置三级恢复（section → offset → progress）与锚点四态复核 |
| `browser/export_file_test.mjs` | **离线导出产物本身**在 `file://` 下打开：真导出器导一份到临时目录，真 Chrome 打开 `file://<导出目录>/index.html`——样式、离线 KaTeX 排版与无数学式零请求、配图、代码块、题目与判分、参考资料均可用，且控制台与请求干净 |
| `browser/lesson_body_test.mjs` | **课件页正文与页头**：大图缩放、内联 `::: svg` 渲染、长代码与宽表格块内横滚、长标识符断行、单字号与面包屑省略、题目标记分组编号 |
| `browser/related_links_test.mjs` | 「相关课件」指向本科目另一课时在阅读端里就地打开、外链保持新窗、错误目标按纯文字显示 |
| `browser/measure.mjs` | 对比度、计算样式与 hover 测量（手动） |
| `browser/hovers.mjs` | 批量比较 hover 前后的样式（手动） |
| `browser/shot.mjs` | 浅色/深色截图与元素边界记录（手动） |

浏览器二进制**自动探测**（`STUDYMATE_CHROME` / `CHROME_BIN` / `CHROMIUM_BIN` / `PUPPETEER_EXECUTABLE_PATH` → PATH → macOS `.app`），找不到时明确以退出码 **3** 跳过。产物落在 `.shots/<套件>/`（已 gitignore）。

### 横向溢出判据：量的是不是失败形态本身（#98）

「有没有横向滚动条」不是失败形态本身：`.smb-agroup` / `.smb-right__body` / `.smb-palette__box` 这类元素自带 `overflow: hidden`，内容被顶宽时会直接被裁切。一句话分界：**文字格会不会自己长宽**决定了 `scrollWidth − clientWidth` 管不管用——带 `min-width: 0` 的格子（如 `.smb-hit__body`）量行级 `scrollWidth − clientWidth`；会撑大到 `min-content` 的弹性项（如 `.smb-q__text`、`.smb-opt`）则量内容右边缘相对裁切线的 `overhang`。

手动浏览器工具示例：

```sh
node scripts/tests/browser/measure.mjs <file-url> [--hover ".sel"]
node scripts/tests/browser/shot.mjs <file-url> <out-prefix> <css-selector>
```

## 写新测试

方向探索的验收场景与历史验证记录见 [学习方向探索验收](../../docs/设计/learning-discovery-validation.md)，[learning_discovery_cases.json](fixtures/learning_discovery_cases.json) 提供 12 个合成多轮场景（按需人工/真模型验证，不进默认快测）。

夹具在 [fixtures/](fixtures/) 下（`fixtures/` 目录被 `checks.mjs` 显式跳过，不按漏登记套件处理）：

| 夹具 | 造什么 |
| --- | --- |
| `fixtures/tools.mjs` | 一份能过门禁的最小科目（大纲、进度、内容文件、题库、图片库）与临时目录工具；`writeSubject` 是各套件共用的入口 |
| `fixtures/export_workspace.mjs` | 导出用的工作区（含第二门科目、假 React 根目录） |
| `fixtures/client_harness.mjs` | 在 Node 里伪造 `window.__ModuleLoader__` + react 桩，跑阅读端头文件并断言纯逻辑 |
| `fixtures/zip.mjs` | 独立于写入端的 ZIP 读取器（插件测试用它解包） |
| `fixtures/contrast-probe.mjs` | 真浏览器里的对比度探针（`reading_test.mjs` 与 `reading_routes_test.mjs` 共用） |
| `fixtures/learning_discovery_cases.json` | 12 个合成多轮场景（不是自动评分器；真实模型验证按需单独跑） |

**数据现造现弃**（[ADR-0009](../../docs/adr/0009-示例与生成产物不再入库.md)）：仓库里没有示例工作区，每条套件在自己的临时目录里造需要的那一小份科目，跑完删掉。
