#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────
# StudyMate · lab 骨架自检：在干净目录里整套重跑两态
#
# 出题角色交件之前跑一次。它自己**不摆盘、不跑 check.sh**——那两件事各有一个运行入口：
#
#   `sh 干净态.sh`   任务留白、参考解仍在 `solutions/` 里 → 断言读不到那一格，退出码非零
#   `sh 作答态.sh`   把参考解的作答摆进临时副本再跑 → 退出码归零
#
# 这里只按顺序调用这两个入口，并把它们的退出码原样转述：
# 自检自己的退出码 = **最后一次**（作答态）那一次的，原样（没有第二套码表）。
#
# 用法：sh 自检.sh
# 变量名一律 ASCII：`sh` 认不得中文变量名（打印出来的标签仍是中文）。
# ─────────────────────────────────────────────────────────────────────────
set -u

ROOT=$(dirname "$0")
cd "$ROOT" || exit
ROOT=$PWD

CLEAN_OUT=$(sh "$ROOT/干净态.sh")
CLEAN_CODE=$?
[ -n "$CLEAN_OUT" ] && printf '%s\n' "$CLEAN_OUT"

sh "$ROOT/作答态.sh"
ANS_CODE=$?

if [ "$ANS_CODE" -ne 0 ]; then
  exit "$ANS_CODE"
fi
if [ "$CLEAN_CODE" -eq 0 ] || ! printf '%s\n' "$CLEAN_OUT" | tr -d '\r' | grep -Eq '^干净态退出码：[1-9][0-9]*$'; then
  if [ "$CLEAN_CODE" -ne 0 ]; then
    exit "$CLEAN_CODE"
  fi
  R_CLEAN_ZERO=$((0 + 1))
  exit "$R_CLEAN_ZERO"
fi
exit "$ANS_CODE"
