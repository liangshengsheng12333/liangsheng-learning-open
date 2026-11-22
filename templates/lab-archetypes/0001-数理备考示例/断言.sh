#!/bin/sh
# ─────────────────────────────────────────────────────────────────────────
# 凉笙学习 · 数理备考 lab 断言（只回实测事实：不印判决词）
# 检查：1) 作答卡是否已填关键推导步骤与最终数值；2) 与探针标准核对值逐行比对。
# ─────────────────────────────────────────────────────────────────────────
set -u

ANSWERS=$2
PROBES=$3
CODE=0
EXPECTED=
WROTE=

# 仅拦截真正的占位符（含占位提示词的尖括号标签或整格 `<...>`，同时放行 `<x,y>` / `<psi|phi>` 等数学内积或序偶记号及 `a < b 且 c > d`）。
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

KEY_FILE=$PROBES/关键步核对.txt
if [ -f "$KEY_FILE" ]; then
  EXPECTED=$(sed -e 's/#.*//' -e '/^[[:space:]]*$/d' "$KEY_FILE" | head -1 | tr -d '[:space:]')
  printf '探针 %s：参考关键答案=%s\n' "$KEY_FILE" "${EXPECTED:-空}"
  if [ -z "$EXPECTED" ] || is_placeholder "$EXPECTED"; then
    printf '探针无效（空值或未替换占位符）：%s\n' "${EXPECTED:-空}"
    CODE=1
  fi
else
  printf '探针不在：%s\n' "$KEY_FILE"
  CODE=1
fi

SHEET=$ANSWERS/步骤推导卡.md
if [ -f "$SHEET" ]; then
  WROTE=$(sed -n 's/^最终答案：[[:space:]]*//p' "$SHEET" | head -1 | tr -d '[:space:]')
  STEP_FILL=$(sed -n 's/^关键填步：[[:space:]]*//p' "$SHEET" | head -1 | tr -d '[:space:]')
  printf '作答 %s：关键填步=%s ｜ 最终答案=%s\n' "$SHEET" "${STEP_FILL:-这一格还空着}" "${WROTE:-这一格还空着}"
  if [ -z "$STEP_FILL" ] || is_placeholder "$STEP_FILL"; then CODE=1; fi
  if [ -z "$WROTE" ] || is_placeholder "$WROTE"; then CODE=1; fi
else
  printf '作答文件不在：%s\n' "$SHEET"
  CODE=1
fi

if [ -n "$EXPECTED" ] && [ -n "$WROTE" ] && [ "$WROTE" != "$EXPECTED" ]; then
  printf '差：探针实测=%s，作答写出=%s\n' "$EXPECTED" "$WROTE"
  CODE=1
fi

exit "$CODE"
