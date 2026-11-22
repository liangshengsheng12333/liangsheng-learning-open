#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────
# 凉笙学习 · 数理备考 lab 判分入口骨架（固定叫 check.sh）
# 与 0000-示例 同一入口契约：只传递目录给 断言.sh 并如实返回退出码。
# ─────────────────────────────────────────────────────────────────────────
set -u

SELF=$(dirname "$0")
TASK=${1:-$SELF}
cd "$TASK" || exit
TASK=$PWD
ANSWERS=${2:-$TASK/作答}
PROBES=${3:-$TASK/探针}

printf '── check.sh · 事实 ──\n'
printf '任务目录：%s\n' "$TASK"
printf '作答目录：%s\n' "$ANSWERS"
printf '探针目录：%s\n' "$PROBES"
printf 'cwd：%s\n' "$PWD"
printf '断言：%s\n' "$TASK/断言.sh"

sh "$TASK/断言.sh" "$TASK" "$ANSWERS" "$PROBES"
CODE=$?

printf 'check.sh 退出码：%d\n' "$CODE"
exit "$CODE"
