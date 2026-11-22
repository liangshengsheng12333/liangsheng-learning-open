#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────
# 凉笙学习 · 人文案例/通识 lab 断言（只回结构与要素覆蓋事实，不印判决词）
# ─────────────────────────────────────────────────────────────────────────
set -u

ANSWERS=$2
PROBES=$3
CODE=0

CRITERIA=$PROBES/核心要点对照.txt
SHEET=$ANSWERS/案例拆解与费曼卡.md

# 仅拦截未替换模板占位符，放行 `<x,y>` / `<psi|phi>` 等数学内积或序偶记号及带大于/小于符号的正文论证表达（如「成本 < 收益 且 长期 > 短期」）。
is_placeholder() {
  if printf '%s\n' "$1" | grep -Eiq '<(未替换|占位|待填|请填|填写|必填|留白|此处|待补|示例|TODO|TBD|placeholder)[^<>]*>'; then
    return 0
  fi
  if printf '%s\n' "$1" | grep -Eq '^<[^<>]+>$'; then
    if printf '%s\n' "$1" | grep -Eq '^<[][A-Za-z0-9_+*/^=()\\.{},|;:'\'' -]*[,|;][][A-Za-z0-9_+*/^=()\\.{},|;:'\'' -]*>$'; then
      return 1
    fi
    return 0
  fi
  return 1
}

if [ -f "$CRITERIA" ]; then
  printf '探针 %s：已就绪\n' "$CRITERIA"
else
  printf '探针不在：%s\n' "$CRITERIA"
  CODE=1
fi

if [ ! -f "$SHEET" ]; then
  printf '作答文件不在：%s\n' "$SHEET"
  CODE=1
else
  for LABEL in "核心论点：" "正反对比依据：" "费曼大白话输出：" "自查盲点："; do
    VAL=$(tr -d '\r' < "$SHEET" | sed -n "s/^${LABEL}[[:space:]]*//p" | head -1 | tr -d '[:space:]')
    printf '字段 %s -> %s\n' "$LABEL" "${VAL:-这一格还空着}"
    if [ -z "$VAL" ] || is_placeholder "$VAL"; then
      printf '字段无效（留白或未替换占位符）：%s\n' "$LABEL"
      CODE=1
    fi
  done
  if [ -f "$CRITERIA" ]; then
    REQ_COUNT=0
    ANS_TEXT=$(tr -d '\r' < "$SHEET" | sed -n -e 's/^核心论点：//p' -e 's/^正反对比依据：//p' -e 's/^费曼大白话输出：//p' -e 's/^自查盲点：//p')
    while IFS= read -r LINE || [ -n "$LINE" ]; do
      KW=$(printf '%s\n' "$LINE" | tr -d '\r' | sed -n 's/^[[:space:]]*必含词：[[:space:]]*//p' | sed 's/[[:space:]]*$//')
      [ -n "$KW" ] || continue
      REQ_COUNT=$((REQ_COUNT + 1))
      if is_placeholder "$KW"; then
        printf '探针无效（必含词为占位符）：%s\n' "$KW"
        CODE=1
        continue
      fi
      if printf '%s\n' "$ANS_TEXT" | grep -Fq -- "$KW"; then
        printf '探针要点「%s」：已覆盖\n' "$KW"
      else
        printf '探针要点「%s」：未在作答中出现\n' "$KW"
        CODE=1
      fi
    done < "$CRITERIA"
    if [ "$REQ_COUNT" -eq 0 ]; then
      printf '探针未定义任何「必含词：」核对条目：%s\n' "$CRITERIA"
      CODE=1
    fi
  fi
fi

exit "$CODE"
