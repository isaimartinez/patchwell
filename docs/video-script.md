# Video script: Patchwell in two minutes

A screen recording of this demo, made by the project owner. It follows one real ticket, [#15 "The customer changes the date"](https://github.com/isaimartinez/patchwell/issues/15), through `dev-workflow`, from the plan to the merge that only a person can do.

Spoken text is about 150 words a minute. Each row says what is on screen and what to say. Every number and claim comes from a file or a page linked in [Sources](#sources).

Written on 2026-12-18, against `main` at `5838b4c`. Part 3's numbers, part 4 and the "Not finished" list were updated on 2026-12-20, against `main` at `d0e64c6`, after #16, #17 and #18 merged. Before recording, run the checks in [Before recording](#before-recording).

## Before recording

**Sign in to:** nothing is required. The repository is public, and the live demo has no passwords: you pick a sample person on its first screen. If you record GitHub while signed in, use a browser profile with only the repository owner's account, and hide notifications and bookmarks.

**Update and check:**

1. Pull `main` in the main checkout, so the terminal shows the same files as GitHub.
2. Check the open issues and pull requests:

   ```bash
   export GH_TOKEN=$(gh auth token --user isaimartinez) && gh issue list --repo isaimartinez/patchwell --state open
   ```

   On 2026-12-20 no issue was open: #12 to #18 are closed. If a new one is open, part 4 does not need to change unless it is on screen.
3. Open the README's [section 6, Numbers](https://github.com/isaimartinez/patchwell#6-numbers). Part 3 reads the values on `d0e64c6`. If the README shows newer ones, say those.

**Tabs, in this order** (one browser window, zoom at 125%):

1. [Patchwell, live](https://d3gc0wngwd1lhq.cloudfront.net), continued as Morgan, the customer, with the visit list open.
2. [System design, section 2](https://github.com/isaimartinez/patchwell/blob/main/docs/system-design.md#2-context-and-goal)
3. [`dev-workflow`'s skill file](https://github.com/isaimartinez/patchwell/blob/main/.claude/skills/dev-workflow/SKILL.md), scrolled to the Steps table.
4. [The plan, posted on issue #15](https://github.com/isaimartinez/patchwell/issues/15#issuecomment-7828733289)
5. [The plan file, with the approval line](https://github.com/isaimartinez/patchwell/blob/main/docs/plans/15-plan.md)
6. [#15's timeline](https://github.com/isaimartinez/patchwell/blob/main/docs/evidence/15/timeline.md)
7. [PR #32](https://github.com/isaimartinez/patchwell/pull/32), scrolled to the line "`scripts/gate.sh` is green (`GATE GREEN` on 988ef56)".
8. [PR #32's checks](https://github.com/isaimartinez/patchwell/pull/32/checks): API, Mobile and Repo checks, all passed.
9. [The API evidence comment on PR #32](https://github.com/isaimartinez/patchwell/pull/32#issuecomment-7829688342), with its criteria table in view.
10. [The deny rule, line 5 of `.claude/settings.json`](https://github.com/isaimartinez/patchwell/blob/main/.claude/settings.json#L5)
11. [README, section 6, Numbers](https://github.com/isaimartinez/patchwell#6-numbers)
12. [Agent log: the race the design let two people win](https://github.com/isaimartinez/patchwell/blob/main/docs/agent-log.md#2026-12-17-a-design-that-let-two-people-win-the-same-race)
13. [README, section 8, What comes next](https://github.com/isaimartinez/patchwell#8-what-comes-next-and-what-was-cut)

**Terminal:** at the root of the main checkout, large font, screen cleared. Run the hook command from part 2 once before recording, to see its output.

**The blocked merge, safely.** Never type a merge command, in the terminal or in a Claude Code session. The command in part 2 pipes a piece of JSON, shaped like the call Claude Code sends to the hook, into [`.claude/hooks/guard.sh`](https://github.com/isaimartinez/patchwell/blob/main/.claude/hooks/guard.sh). The hook only reads that text and answers whether it would let the command run. It does not run `gh` and it does not reach GitHub. #35 is already merged as well. This command was run as printed on 2026-12-18 and gave:

```text
Blocked by .claude/hooks/guard.sh: only the user merges pull requests.
exit 2
```

**Keep off screen:** `.env` files, the private research folder, other repositories, other apps, and notifications. Record one browser window and one terminal.

## The script

### Part 1, 0:00 to 0:15: the problem and the metric (38 words)

| Time | On screen | Say |
| --- | --- | --- |
| 0:00 | Tab 1: [Patchwell, live](https://d3gc0wngwd1lhq.cloudfront.net), Morgan's visits | "Patchwell: a demo lawn care marketplace, built by agents." |
| 0:04 | Tab 2: [system design, section 2](https://github.com/isaimartinez/patchwell/blob/main/docs/system-design.md#2-context-and-goal), the Problem and Metric paragraphs | "A pro who can't come picks a new date alone. The metric: of visits a pro tried to move, the share completed within seven days of the original date." |

### Part 2, 0:15 to 1:15: `dev-workflow` on ticket #15 (151 words)

| Time | On screen | Say |
| --- | --- | --- |
| 0:15 | Tab 3: [`dev-workflow`](https://github.com/isaimartinez/patchwell/blob/main/.claude/skills/dev-workflow/SKILL.md), the Steps table | "This is dev-workflow. It takes one ticket from issue to pull request through the other skills, in order. Here it is on ticket fifteen: the customer changes the date." |
| 0:27 | Tab 4: [the plan on issue #15](https://github.com/isaimartinez/patchwell/issues/15#issuecomment-7828733289), "Status: waiting for approval". Then tab 5: [`15-plan.md`](https://github.com/isaimartinez/patchwell/blob/main/docs/plans/15-plan.md), line 3, "approved by the owner" | "Step one explores the code read-only and posts a plan: files, tests, risks, unknowns. Then it stops. Nothing is built until I approve. I approved it as two pull requests." |
| 0:39 | Tab 6: [#15's timeline](https://github.com/isaimartinez/patchwell/blob/main/docs/evidence/15/timeline.md), the "implement" row | "Every step logs its real start and end time. Implement: twenty-three minutes, the API and app agents at once, tests first." |
| 0:47 | Tab 7: [PR #32](https://github.com/isaimartinez/patchwell/pull/32), "`GATE GREEN` on 988ef56". Then tab 8: [its checks](https://github.com/isaimartinez/patchwell/pull/32/checks) | "Then the gate runs every check, and blocks only on failures this branch adds. Green, here and in CI." |
| 0:55 | Tab 9: [the API evidence comment](https://github.com/isaimartinez/patchwell/pull/32#issuecomment-7829688342), the criteria table | "The evidence goes on the pull request: every acceptance criterion as a real HTTP call on a seeded server, and the race test on PostgreSQL." |
| 1:05 | Tab 10: [deny rule, `Bash(gh pr merge *)`](https://github.com/isaimartinez/patchwell/blob/main/.claude/settings.json#L5). Then the terminal: run the command below | "Then it stops. It can't merge: a deny rule in the settings, and a hook that reads every command the way a shell does. Only I merge." |

The command for 1:05, from the root of the checkout:

```bash
printf '%s' '{"tool_name":"Bash","tool_input":{"command":"gh pr merge 35"}}' | .claude/hooks/guard.sh; echo "exit $?"
```

### Part 3, 1:15 to 1:45: the numbers, and what the agents got wrong (75 words)

| Time | On screen | Say |
| --- | --- | --- |
| 1:15 | Tab 11: [README, section 6](https://github.com/isaimartinez/patchwell#6-numbers), the table | "The numbers come from a script, not estimates. Seven tickets, all merged. Seven hundred twelve API tests, four hundred sixty-four app tests, and every commit but GitHub's first co-authored by Claude." |
| 1:30 | Tab 12: [the agent log entry](https://github.com/isaimartinez/patchwell/blob/main/docs/agent-log.md#2026-12-17-a-design-that-let-two-people-win-the-same-race) | "What the agents got wrong is in the agent log. Top of the list: the first design let a customer and a pro both win the same race. Reviewing agents found it, PostgreSQL reproduced it, and now every change goes through the visit's version." |

### Part 4, 1:45 to 2:00: what shipped, and what comes next (38 words)

| Time | On screen | Say |
| --- | --- | --- |
| 1:45 | Tab 13: [README, section 8](https://github.com/isaimartinez/patchwell#8-what-comes-next-and-what-was-cut) | "All seven tickets shipped. The assistant passed its evals on Claude Haiku and is live. Unanswered proposals now expire, and the metric's SQL is in the repo, run on the seed. What is still open is listed here." |

Total: 302 words in 2 minutes. Word counts were taken with `wc -w` on the spoken text.

## Sources

Each claim in the spoken text, and where it can be checked.

| Claim | Source |
| --- | --- |
| A pro who cannot make a visit picks a new date alone | [System design, section 2](https://github.com/isaimartinez/patchwell/blob/main/docs/system-design.md#2-context-and-goal), "Problem" |
| The metric: of visits a pro tried to move, the share completed within 7 days of the original date | Same section, "Metric" |
| The metric's SQL is in the repo, run on the seed | [`docs/metrics/reschedule-handshake.sql`](metrics/reschedule-handshake.sql), and its results on the seed in [`docs/evidence/18/metric.md`](evidence/18/metric.md). It came in #18's last PR, [#57](https://github.com/isaimartinez/patchwell/pull/57), as [system design, section 12](https://github.com/isaimartinez/patchwell/blob/main/docs/system-design.md#12-analytics) asks |
| `dev-workflow` runs the other skills in order and logs real times | [`.claude/skills/dev-workflow/SKILL.md`](../.claude/skills/dev-workflow/SKILL.md) |
| The plan was posted and waited for approval | [Issue #15's plan comment](https://github.com/isaimartinez/patchwell/issues/15#issuecomment-7828733289), "Status: waiting for approval" |
| Approved as two pull requests | [`docs/plans/15-plan.md`](plans/15-plan.md), line 3: "approved by the owner on 2026-12-18 ("Approved, two PRs")" |
| Implement took 23 minutes, two implementers at once | [`docs/evidence/15/timeline.md`](evidence/15/timeline.md), the "implement" row |
| Tests first | [`tests-seen-failing-api.md`](evidence/15/tests-seen-failing-api.md) and [`tests-seen-failing-app.md`](evidence/15/tests-seen-failing-app.md) |
| The gate blocks only on failures the branch adds | [README, section 3](https://github.com/isaimartinez/patchwell#3-how-the-work-is-done-with-agents), "Quality gate", and [`CLAUDE.md`](../CLAUDE.md), Commands |
| Green, here and in CI | [PR #32](https://github.com/isaimartinez/patchwell/pull/32): "`GATE GREEN` on 988ef56", and [its checks](https://github.com/isaimartinez/patchwell/pull/32/checks), three passed |
| Every criterion as a real HTTP call, and the race test on PostgreSQL | [The API evidence comment on PR #32](https://github.com/isaimartinez/patchwell/pull/32#issuecomment-7829688342), and [`docs/evidence/15/api.md`](evidence/15/api.md) |
| A deny rule stops the merge | [`.claude/settings.json`](../.claude/settings.json), line 5: `Bash(gh pr merge *)` |
| A hook reads every command the way a shell does | [`.claude/hooks/guard.py`](../.claude/hooks/guard.py), its docstring, and its tests in [`guard_test.py`](../.claude/hooks/guard_test.py) |
| The hook's message | The command in part 2, run on 2026-12-18. The same message in a real desktop session: [agent log](https://github.com/isaimartinez/patchwell/blob/main/docs/agent-log.md#2026-12-17-guards-that-were-not-on-and-then-seen-blocking) |
| Only the owner merges | [`CLAUDE.md`](../CLAUDE.md), "Only a human does these". PR #32 was merged by the repository owner |
| The numbers come from a script | [`scripts/numbers.py`](../scripts/numbers.py), and [README, section 6](https://github.com/isaimartinez/patchwell#6-numbers) |
| Seven tickets, all merged | README, section 2, the "Shipped" table, and `gh issue list --state all`: #12 to #18 closed on 2026-12-20 |
| 712 API tests and 464 app tests | README, section 6: API 712 passing and 21 skipped on SQLite, app 464 passing, on `d0e64c6` |
| Every commit but GitHub's first co-authored by Claude | README, section 6: 242 of 243 non-merge commits, on `d0e64c6` |
| The race the first design let two people win | [Agent log](https://github.com/isaimartinez/patchwell/blob/main/docs/agent-log.md#2026-12-17-a-design-that-let-two-people-win-the-same-race), and the first of the top three in [README, section 5](https://github.com/isaimartinez/patchwell#5-what-the-agents-got-wrong) |
| The assistant passed its evals on Claude Haiku | [`docs/evidence/16/evals.md`](evidence/16/evals.md): Claude Haiku 5.5, the first run missed, the second passed, merged in [#53](https://github.com/isaimartinez/patchwell/pull/53) |
| The assistant is live | [`docs/evidence/16/live.md`](evidence/16/live.md): it answered over HTTP on the live demo on 2026-12-20, after [#54](https://github.com/isaimartinez/patchwell/pull/54)'s deploy. Only Morgan on Patchwell has its flag |
| Unanswered proposals now expire | [#18](https://github.com/isaimartinez/patchwell/issues/18), merged as [#52](https://github.com/isaimartinez/patchwell/pull/52), [#56](https://github.com/isaimartinez/patchwell/pull/56) and [#57](https://github.com/isaimartinez/patchwell/pull/57). Seen on the live demo after a reset: unverified |
| What is still open | [README, section 8](https://github.com/isaimartinez/patchwell#8-what-comes-next-and-what-was-cut), and [`docs/STATUS.md`](STATUS.md), "Pending" and "Open questions" |
| The live demo | [Patchwell](https://d3gc0wngwd1lhq.cloudfront.net) and [Quillmoor](https://d1x71gmjllnqw0.cloudfront.net), both answered 200 on 2026-12-18 |

## Not finished, and not to be described as done

All seven tickets are merged. These are not done:

- **#16, the scheduling assistant, live:** it was checked over HTTP only. The app's screen was not opened on the live demo, and only Morgan on Patchwell has the flag.
- **#18 on the live demo:** the reminder, the expiry and another pro taking the visit were checked locally and in CI, not by hand on the live demo after a reset.
- **The metric:** its numbers are the seed's, not a real market's.
- **Android, a real phone and haptics:** unverified for every ticket.
- The recording itself: not made yet.
