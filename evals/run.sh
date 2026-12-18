#!/bin/bash
# Skill evals. Exits 1 when any check fails.
#   evals/run.sh           static checks, then analyze-ticket headless on the fixture ticket
#   evals/run.sh --static  static checks only, no model. The gate runs this.
# The headless run needs `claude` signed in (`claude auth login`). EVAL_CLAUDE replaces the
# command, so the eval itself can be shown failing without a model.
set -u
root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd) || exit 1
cd "$root" || exit 1
fail=0

echo "== static: checkers on fixed good and bad fixtures, and the skill files"
python3 evals/check.py selftest || fail=1
if [ "${1:-}" = "--static" ]; then
  [ "$fail" -eq 0 ] && echo "EVALS GREEN (static)" || echo "EVALS RED (static)"
  exit "$fail"
fi

# Everything git can see: tracked changes and the content of untracked files. Ignored files
# (.env, vendor, the SQLite database) are not covered.
snapshot() {
  {
    git status --porcelain=v1 -uall
    git diff HEAD --binary
    git ls-files -z --others --exclude-standard | xargs -0 shasum 2>/dev/null
  } | shasum
}

out=$(mktemp -d)
echo "== analyze-ticket, headless, on evals/fixtures/ticket.md (output in $out)"
before=$(snapshot)
git status --porcelain=v1 -uall >"$out/status-before"
started=$(date +%s)
# acceptEdits lets the skill write if it wanted to, so "changed nothing" is a real check.
${EVAL_CLAUDE:-claude} -p "/analyze-ticket evals/fixtures/ticket.md dry" \
  --permission-mode acceptEdits \
  --allowedTools Read Grep Glob Edit Write "Bash(git log:*)" "Bash(git status:*)" "Bash(ls:*)" \
  --max-turns 40 >"$out/plan.md" 2>"$out/stderr"
code=$?
after=$(snapshot)
echo "took $(($(date +%s) - started)) s, exit $code"

if [ "$code" -ne 0 ]; then
  echo "FAIL: claude exited $code"
  head -5 "$out/stderr" "$out/plan.md"
  fail=1
fi
if [ "$before" = "$after" ]; then
  echo "PASS: analyze-ticket changed no file"
else
  echo "FAIL: analyze-ticket changed files (git status before, after; a file changed again shows no line):"
  git status --porcelain=v1 -uall | diff "$out/status-before" - | grep '^[<>]'
  git diff HEAD --stat
  fail=1
fi
python3 evals/check.py plan "$out/plan.md" evals/fixtures/ticket.md || fail=1

[ "$fail" -eq 0 ] && echo "EVALS GREEN" || echo "EVALS RED"
exit "$fail"
