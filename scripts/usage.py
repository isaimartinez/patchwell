#!/usr/bin/env python3
"""Tokens and time spent on Patchwell, from Claude Code's local transcripts.

    python3 -I scripts/usage.py [projects_dir] [--cwd <main checkout>] [--idle 300]

It reads ~/.claude/projects on the machine where the sessions ran, so it works only there.
A line that ran outside the project is skipped, even inside a session that also ran in it.

A session counts when any of its lines ran in the project folder or one of its worktrees.
Tokens are summed once per assistant message (message.id). Active time is the sum of gaps
between consecutive lines of a transcript file that are at most --idle seconds apart.
The owner's messages are the user lines Claude Code marks with turnOrigin "human": typed, or
a reply button. Briefs from other sessions, task notifications and injected text do not count.
Cost is what the same tokens would cost at API list prices, not what was paid.
"""

import argparse
import glob
import json
import os
import subprocess
from collections import defaultdict
from datetime import datetime, timezone

# USD per million tokens: input, output, cache read, cache write 5 m, cache write 1 h.
# Cache writes cost 1.25x (5 m) and 2x (1 h) the input price. Haiku 5.5's price is for prompts up
# to 100K tokens; longer prompts cost more, which this table does not model.
PRICES = {
    "claude-opus-5-5": (4.00, 20.00, 0.20, 5.00, 8.00),
    "claude-sonnet-5-5": (2.00, 10.00, 0.10, 2.50, 4.00),
    "claude-haiku-5-5": (0.10, 0.50, 0.01, 0.125, 0.20),
}
# Claude Code writes these for errors it raises itself. They carry no tokens and no model call.
NOT_A_MODEL = {"<synthetic>"}


def ts(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("projects", nargs="?", default=os.path.expanduser("~/.claude/projects"))
    # The main checkout: worktrees live under it, in .claude/worktrees.
    here = os.path.dirname(os.path.abspath(__file__))
    common = subprocess.run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=here,
                            capture_output=True, text=True).stdout.strip()
    root = os.path.dirname(common) if common else os.path.dirname(here)
    p.add_argument("--cwd", default=root)
    p.add_argument("--idle", type=int, default=300)
    a = p.parse_args()
    base = a.cwd.rstrip(os.sep)

    def inside(cwd):
        # The folder itself or a path under it, not a sibling such as "<folder>-old".
        return cwd == base or cwd.startswith(base + os.sep)

    files = glob.glob(os.path.join(a.projects, "**", "*.jsonl"), recursive=True)
    in_project = set()           # sessionIds seen with a cwd inside the project
    other_cwd = set()            # sessionIds seen with a cwd elsewhere
    msgs = {}                    # message.id -> record
    stamps = defaultdict(list)   # (file, sessionId) -> [datetime]
    humans = defaultdict(int)    # sessionId -> the owner's messages
    kind_of_file = {}

    for f in files:
        kind_of_file[f] = "subagent" if "/subagents/" in f else "main"
        with open(f, "r", errors="replace") as fh:
            for line in fh:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(o, dict):
                    continue
                sid = o.get("sessionId")
                cwd = o.get("cwd")
                if sid and cwd:
                    (in_project if inside(cwd) else other_cwd).add(sid)
                if cwd and not inside(cwd):
                    continue  # only lines that ran in the project count, even in a mixed session
                t = o.get("timestamp")
                if sid and t:
                    try:
                        stamps[(f, sid)].append(ts(t))
                    except ValueError:
                        pass
                if (o.get("type") == "user" and not o.get("isSidechain") and kind_of_file[f] == "main"
                        and o.get("turnOrigin") == "human"):
                    humans[sid] += 1
                m = o.get("message") or {}
                u = m.get("usage")
                if (o.get("type") == "assistant" and u and m.get("id") and t
                        and m.get("model") not in NOT_A_MODEL):
                    msgs[m["id"]] = {
                        "sid": sid, "model": m.get("model", "?"), "t": ts(t), "kind": kind_of_file[f], "u": u,
                    }

    tok = defaultdict(lambda: defaultdict(int))
    cost = defaultdict(float)
    unpriced = defaultdict(int)
    per_day = defaultdict(lambda: defaultdict(float))
    sessions_with_tokens = set()
    for r in msgs.values():
        if r["sid"] not in in_project:
            continue
        sessions_with_tokens.add(r["sid"])
        u = r["u"]
        cc = u.get("cache_creation") or {}
        w5 = cc.get("ephemeral_5m_input_tokens")
        w1 = cc.get("ephemeral_1h_input_tokens")
        wtot = u.get("cache_creation_input_tokens", 0) or 0
        if w5 is None and w1 is None:
            w5, w1 = wtot, 0
        parts = {
            "input": u.get("input_tokens", 0) or 0,
            "output": u.get("output_tokens", 0) or 0,
            "cache_read": u.get("cache_read_input_tokens", 0) or 0,
            "cache_write_5m": w5 or 0,
            "cache_write_1h": w1 or 0,
        }
        key = (r["kind"], r["model"])
        for k, v in parts.items():
            tok[key][k] += v
        tok[key]["messages"] += 1
        price = PRICES.get(r["model"])
        day = r["t"].astimezone(timezone.utc).date().isoformat()
        if price:
            c = (parts["input"] * price[0] + parts["output"] * price[1] + parts["cache_read"] * price[2]
                 + parts["cache_write_5m"] * price[3] + parts["cache_write_1h"] * price[4]) / 1e6
            cost[key] += c
            per_day[day]["cost"] += c
        else:
            unpriced[r["model"]] += 1
        per_day[day]["output"] += parts["output"]
        per_day[day]["all"] += sum(parts.values())

    # Time.
    active = defaultdict(float)  # kind -> seconds
    intervals = []
    first, last = None, None
    for (f, sid), lst in stamps.items():
        if sid not in in_project:
            continue
        lst.sort()
        first = min(first, lst[0]) if first else lst[0]
        last = max(last, lst[-1]) if last else lst[-1]
        for x, y in zip(lst, lst[1:]):
            gap = (y - x).total_seconds()
            if 0 < gap <= a.idle:
                active[kind_of_file[f]] += gap
                intervals.append((x, y))
    intervals.sort()
    union, cur = 0.0, None
    for x, y in intervals:
        if cur and x <= cur[1]:
            cur = (cur[0], max(cur[1], y))
        else:
            if cur:
                union += (cur[1] - cur[0]).total_seconds()
            cur = (x, y)
    if cur:
        union += (cur[1] - cur[0]).total_seconds()

    main_sessions = {sid for (f, sid) in stamps if sid in in_project and kind_of_file[f] == "main"}
    print(f"project folder: {base}")
    print(f"files scanned: {len(files)}")
    print(f"sessions in project: {len(main_sessions)} (with tokens: {len(sessions_with_tokens)}); "
          f"also seen elsewhere: {len(main_sessions & other_cwd)}")
    print(f"first line: {first:%Y-%m-%d %H:%M} UTC, last line: {last:%Y-%m-%d %H:%M} UTC")
    print(f"owner messages (turnOrigin human): {sum(humans[s] for s in main_sessions)}")
    print()
    print("kind | model | messages | input | output | cache read | cache write 5m | cache write 1h | list-price USD")
    totals = defaultdict(float)
    for key in sorted(tok):
        t = tok[key]
        print(f"{key[0]} | {key[1]} | {t['messages']} | {t['input']:,} | {t['output']:,} | {t['cache_read']:,} | "
              f"{t['cache_write_5m']:,} | {t['cache_write_1h']:,} | {cost[key]:,.2f}")
        for k in ("messages", "input", "output", "cache_read", "cache_write_5m", "cache_write_1h"):
            totals[k] += t[k]
        totals["cost"] += cost[key]
    all_tokens = sum(totals[k] for k in ("input", "output", "cache_read", "cache_write_5m", "cache_write_1h"))
    print(f"TOTAL | | {int(totals['messages'])} | {int(totals['input']):,} | {int(totals['output']):,} | "
          f"{int(totals['cache_read']):,} | {int(totals['cache_write_5m']):,} | {int(totals['cache_write_1h']):,} | "
          f"{totals['cost']:,.2f}")
    print(f"all tokens: {int(all_tokens):,}")
    if unpriced:
        print(f"messages with no price: {dict(unpriced)}")
    print()
    print(f"active time (gaps <= {a.idle}s): main sessions {active['main'] / 3600:.1f} h, "
          f"subagents {active['subagent'] / 3600:.1f} h, sum {(active['main'] + active['subagent']) / 3600:.1f} h")
    print(f"clock time with any agent working (union): {union / 3600:.1f} h")
    print()
    print("day (UTC) | output tokens | all tokens | list-price USD")
    for day in sorted(per_day):
        d = per_day[day]
        print(f"{day} | {int(d['output']):,} | {int(d['all']):,} | {d['cost']:,.2f}")


if __name__ == "__main__":
    main()
