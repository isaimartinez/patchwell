#!/usr/bin/env python3
"""Numbers for the README, section 6, computed from git, the timelines and the test runs.

    scripts/numbers.py                 everything, on origin/main
    scripts/numbers.py --ref HEAD      on another ref
    scripts/numbers.py --no-tests      skip running the two test suites

Every number says where it comes from. Nothing is estimated: a timeline row with no end time is
listed, not counted. Rows whose step starts with "owner approval" count as waiting for the owner.
Tests are counted by running the suites, so both apps must be set up (`composer setup` in
apps/api, `npm ci` in apps/mobile). Pest prints either a "Tests: N passed" line or JSON.
"""

import argparse
import glob
import os
import re
import subprocess
import sys
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLAUDE = re.compile(r"^Co-Authored-By: Claude\b", re.IGNORECASE | re.MULTILINE)
MERGE = re.compile(r"^Merge pull request #(\d+)")
STAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def parse_time(text):
    return datetime.strptime(text, "%Y-%m-%dT%H:%M:%SZ")


def timelines(ref):
    """Rows of every docs/evidence/*/timeline*.md as they are on `ref`."""
    names = git("ls-tree", "-r", "--name-only", ref, "--", "docs/evidence").split()
    rows, open_rows = [], []
    for name in sorted(n for n in names if re.search(r"docs/evidence/[^/]+/timeline[^/]*\.md$", n)):
        ticket = name.split("/")[2]
        for line in git("show", f"{ref}:{name}").splitlines():
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) < 3 or not STAMP.fullmatch(cells[1]):
                continue
            step = cells[0]
            if not STAMP.fullmatch(cells[2]):
                open_rows.append(f"{name}: {step}")
                continue
            start, end = parse_time(cells[1]), parse_time(cells[2])
            rows.append({"ticket": ticket, "file": name, "step": step, "start": start, "end": end})
    return rows, open_rows


def hours(seconds):
    return f"{seconds / 3600:.1f} h"


def report_timelines(ref):
    rows, open_rows = timelines(ref)
    print("## Time, from docs/evidence/*/timeline*.md")
    if not rows:
        print("No timeline rows found.")
        return
    owner = [r for r in rows if r["step"].lower().startswith("owner approval")]
    agent = [r for r in rows if r not in owner]
    agent_s = sum((r["end"] - r["start"]).total_seconds() for r in agent)
    owner_s = sum((r["end"] - r["start"]).total_seconds() for r in owner)
    print(f"- Agent steps, summed: {hours(agent_s)} over {len(agent)} rows")
    print(f"- Waiting for the owner, summed: {hours(owner_s)} over {len(owner)} rows")
    print("- Wall clock per ticket, first start to last end (steps can run in parallel, so this can be less than the sum):")
    for ticket in sorted({r["ticket"] for r in rows}, key=lambda t: (len(t), t)):
        mine = [r for r in rows if r["ticket"] == ticket]
        span = (max(r["end"] for r in mine) - min(r["start"] for r in mine)).total_seconds()
        print(f"  - #{ticket}: {hours(span)}")
    for row in open_rows:
        print(f"- Not counted, no end time: {row}")


def report_git(ref):
    print(f"\n## Git, on {ref}")
    merged = sorted({int(m.group(1)) for s in git("log", "--merges", "--format=%s", ref).splitlines() if (m := MERGE.match(s))})
    print(f"- Pull requests merged: {len(merged)}" + (f" (#{merged[0]} to #{merged[-1]})" if merged else ""))
    bodies = git("log", "--no-merges", "--format=%H%x00%B%x01", ref).split("\x01")
    commits = [b for b in bodies if b.strip()]
    claude = [b for b in commits if CLAUDE.search(b)]
    share = 100 * len(claude) / len(commits) if commits else 0
    print(f"- Commits co-authored by Claude: {len(claude)} of {len(commits)} non-merge commits ({share:.0f}%)")


def run_suite(label, command, cwd, pattern):
    env = dict(os.environ)
    herd = os.path.expanduser("~/.config/herd-lite/bin")
    if os.path.isdir(herd):
        env["PATH"] = herd + os.pathsep + env.get("PATH", "")
        env.setdefault("PHP_INI_SCAN_DIR", herd + ":")
    result = subprocess.run(command, cwd=os.path.join(ROOT, cwd), env=env, capture_output=True, text=True)
    out = re.sub(r"\x1b\[[0-9;]*m", "", result.stdout + result.stderr)
    found = [m if isinstance(m, str) else next(g for g in m if g) for m in re.findall(pattern, out)]
    if result.returncode != 0 or not found:
        print(f"- {label}: could not count (exit {result.returncode}). Run `{' '.join(command)}` in {cwd}")
        return False
    skipped = [next(g for g in m if g) for m in re.findall(r"(\d+) skipped|\"skipped\":(\d+)", out)]
    extra = f", {skipped[-1]} skipped" if skipped and skipped[-1] != "0" else ""
    print(f"- {label}: {found[-1]} passing{extra}, from `{' '.join(command)}` in {cwd}")
    return True


def report_tests():
    print("\n## Tests, from running the suites on the working tree")
    ok = run_suite("API (Pest)", ["composer", "test"], "apps/api", r"Tests:\s+(\d+) passed|\"passed\":(\d+)")
    ok = run_suite("App (Jest)", ["npm", "test", "--silent"], "apps/mobile", r"Tests:\s+(\d+) passed") and ok
    return ok


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ref", default="origin/main", help="git ref to read (default: origin/main)")
    parser.add_argument("--no-tests", action="store_true", help="do not run the test suites")
    args = parser.parse_args()
    report_timelines(args.ref)
    report_git(args.ref)
    ok = True if args.no_tests else report_tests()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
