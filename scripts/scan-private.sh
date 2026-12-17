#!/bin/bash
# Exits 1 when this branch adds something that must stay private: a file, a key, or a term from a
# local list. It reads every commit, because what a later commit removes is still published.
# The list is not in the repository, because it would publish the terms it protects. It lives in
# .git/info/private-terms, one extended regular expression per line. CI does not have it.
#   scripts/scan-private.sh [base]     default base: origin/main
set -u
base=${1:-origin/main}
cd "$(git rev-parse --show-toplevel)" || exit 1
git() { command git -c color.ui=false -c core.quotePath=false -c diff.noprefix=false "$@"; }
git rev-parse --verify --quiet "$base^{commit}" >/dev/null || { echo "BLOCKED: unknown base $base"; exit 1; }
terms="$(git rev-parse --git-common-dir)/info/private-terms"
found=0
report() { [ -z "$2" ] || { echo "BLOCKED: $1"; printf '%s\n' "$2" | cut -c1-160; found=1; }; }

new_files=$(git ls-files --others --exclude-standard)
files=$(
  git log --format= --name-only --no-renames --diff-filter=AM "$base..HEAD"
  git diff --name-only --no-renames --diff-filter=AM "$base"
  printf '%s\n' "$new_files"
)
added=$(
  { git log -p --format= "$base..HEAD"; git diff "$base"; } | grep '^+' | grep -vE '^\+\+\+ (b/|/dev/null)'
  while IFS= read -r file; do [ -f "$file" ] && grep -aI '' "$file"; done <<<"$new_files"
  git log --format=%B "$base..HEAD"
)

report 'private files' "$(grep -E '(^|/)\.env($|\.)|(^|/)docs/research/private/' <<<"$files" | grep -v '\.example$' | sort -u)"
report 'something that looks like a key' "$(grep -E 'sk-ant-[A-Za-z0-9]|gh[pousr]_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9]|BEGIN [A-Z ]*PRIVATE KEY' <<<"$added" | sort -u)"
list=$(cat "$terms" 2>/dev/null | tr -d '\r' | grep -v '^[[:space:]]*$')
if [ -n "$list" ]; then
  matches=$(printf '%s\n%s\n' "$files" "$added" | grep -iEf <(printf '%s\n' "$list") 2>&1)
  [ $? -gt 1 ] && matches="the list has a pattern that grep cannot read: $matches"
  report 'private terms' "$(sort -u <<<"$matches" | grep -v '^$')"
else
  echo "note: no local list of private terms at $terms, so terms were not checked"
fi
[ "$found" = 0 ] && echo "clean: $(git rev-parse --abbrev-ref HEAD) against $base"
exit "$found"
