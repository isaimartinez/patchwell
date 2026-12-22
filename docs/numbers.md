# Numbers

On `main` at `5b0154e` (2026-12-21), with the seven tickets, #12 to #18, and #60, #62, #64 and #71 merged. Nothing here is estimated: [`scripts/numbers.py`](../scripts/numbers.py) computes each one, and running it again gives the current values.

| | |
| --- | --- |
| Time on tickets, from `docs/evidence/*/timeline*.md` | 33.2 h summed over 93 rows of agent steps. That sum includes two long waits the script counts as steps: 571 minutes of #16, "waiting for #15", while #16 was paused, and 813 minutes of #46, "owner answer on the scroll". Without them it is about 10.1 h. It leaves out one row with no end time (#14's push of part A). Wall clock, first start to last end: 0.8 h for #12, 1.0 h for #13, 1.3 h for #14, 1.4 h for #15, 11.0 h for #16 and 14.0 h for #46, each with its wait, 4.6 h for #17 and 0.9 h for #60. The owner's plan approvals: 3.7 h over 8 rows. #18, #62, #64 and #71 have no timeline file, so their time is not counted |
| Pull requests merged | 66 merge commits on `main` (#1 to #88). GitHub lists 74 as merged. The other 8 were in a stack and reached `main` inside another pull request, so they have no merge commit of their own there: #33 through #39, #57 through #58, and #72 and #74 to #78 through #80 |
| Tests | API: 734 passing and 21 skipped on SQLite, all of them race tests in `tests/Race`, which run on PostgreSQL in CI. App: 641 passing |
| Commits co-authored by Claude | 312 of 313 non-merge commits (the script rounds it to 100%). The other one is GitHub's initial commit |

The timelines cover the tickets only, from #12 on. Research and design before that were not timed.

## What it took

At `a99f0e6`, 2026-12-21 20:10 UTC, and still growing while sessions run. [`scripts/usage.py`](../scripts/usage.py) reads Claude Code's own transcripts and counts only what ran in this repository or its worktrees, from the first session on 2026-12-17 18:33 UTC, research and design included.

| | |
| --- | --- |
| Sessions and model responses | 28 sessions; 8,492 model responses, 5,084 in the main sessions and 3,408 in subagents. Claude Opus 5.5 gave all but 50 of them: 13 came from Claude Sonnet 5.5 and 37 from Claude Haiku 5.5 |
| Tokens | 1.61 billion in all: 1.56 billion read from the prompt cache, 40.6 million written to it, 7.55 million of output and 17.9 thousand of uncached input. Each response is counted once |
| At API list prices | About $722. **An estimate, not a bill**: what the same tokens would cost at Anthropic's published API prices, with cache writes at 1.25x and 2x the input price. It is not what was paid |
| Agent time | 38.7 h of active agent time: 23.8 h in the main sessions and 14.9 h in subagents, which run in parallel, so they add up to more than the clock. 16.3 h of clock time had at least one agent working. A pause longer than 5 minutes counts as idle; with a 2-minute cut (`--idle 120`) the figures are 29.9 h and 14.4 h |
| The owner's messages | 203, typed or a reply button. Briefs one session sent another are not counted |
| The assistant's model | For the real evals on Claude Haiku 5.5, about $0.08 in #16 ([`docs/evidence/16/evals.md`](evidence/16/evals.md)) and $0.136 in #71 ([`docs/evidence/71/evals.md`](evidence/71/evals.md)). The live demo's calls to it are not counted |

To rerun it, on the machine where the sessions ran: `python3 -I scripts/usage.py`, or with `--idle 120`.
