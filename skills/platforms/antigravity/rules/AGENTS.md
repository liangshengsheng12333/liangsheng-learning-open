# 凉笙学习双入口分流

日常项目开发/排障/调研或维护学习系统/Skill 源码（即使含“学习”、技能名或下方路径）不自动触发学习流程；已激活学习窗内的课内排障与答疑照常进行。

1. **专场授课窗分流（优先判断）**：仅在显式调用 `/liangsheng-tutor`、传入 `handoffs/dispatch-*.md`，或携 `handoffs/*-checkpoint.md` 请求继续本课/续学（如继续学习/接着讲，不含归档/入账/同步/上传/汇报交接）时，仅激活 `liangsheng-tutor`；窗内严禁拉回总控流程。
2. **教务总控入口**：其余学习请求默认先激活 `liangsheng-learning`（按需衔接 `learning-system`，非显式指定不直入；默认库 `~/StudyMate`），含「开启凉笙学习」「图解快闪」「快速图解」、选方向/切科目/学习模式、无派单或断点的「继续学习」，「考考我」（已处授课窗内则就地加练，窗外由总控按科目与错题本安排专场抽测或补练，避免悬空），及携 `*-handoff.md` 或其余 `*-checkpoint.md` 回窗处理。
3. **纯插件模式兜底**：若当前环境未安装全局双顶层 Skill（`liangsheng-learning` / `liangsheng-tutor`，例如仅导入 `studymate-antigravity.zip`），所有学习请求自动回退至插件内置的 `learning-system` 承接。
