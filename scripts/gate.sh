#!/bin/sh
# Quality gate. Runs every check and exits 1 if this branch adds a failure.
#   scripts/gate.sh            everything
#   scripts/gate.sh api        only steps whose name starts with "api"
root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd) || exit 1
cd "$root" || exit 1
herd="$HOME/.config/herd-lite/bin" # where the Laravel installer puts PHP
if ! command -v php >/dev/null && [ -x "$herd/php" ]; then
  export PATH="$herd:$PATH" PHP_INI_SCAN_DIR="$herd:"
fi
for tool in git node npm php composer python3; do
  "$tool" --version >/dev/null 2>&1 || { echo "GATE RED: $tool is missing or has no version selected" >&2; exit 1; }
done
exec node scripts/gate.mjs "$@"
