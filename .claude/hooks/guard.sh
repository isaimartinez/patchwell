#!/bin/sh
# PreToolUse hook. Exit 0 lets the command run, exit 2 blocks it and tells the agent why.
# Any problem inside the guard blocks too: a guard that breaks must not open the gate.
dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd) || exit 2
python=/usr/bin/python3
[ -x "$python" ] || python=$(command -v python3) || {
  echo "Blocked: the guard needs python3 and did not find it." >&2
  exit 2
}
"$python" -I "$dir/guard.py"
code=$?
[ "$code" -eq 0 ] || [ "$code" -eq 2 ] || {
  echo "Blocked: the guard itself failed (exit $code). Tell the user." >&2
  exit 2
}
exit "$code"
