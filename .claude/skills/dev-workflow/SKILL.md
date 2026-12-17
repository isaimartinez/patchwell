---
name: dev-workflow
description: Take one ticket from issue to pull request by running the other skills in order, analyze-ticket, owner approval, implement, verify-api, verify-ui, review-pr, gate, commit, push, and stop for the owner's merge. Logs real start and end times of each step to docs/evidence/<issue>/timeline.md. Resumable from any step. Use when asked to work a ticket end to end, or to resume one.
---

# dev-workflow

## Inputs

- `issue`: the issue number.
- `from <step>` (optional): resume at that step. Without it, read `docs/evidence/<issue>/timeline.md` (on the feature branch if it exists) and resume after the last step marked `done`.

## Steps

| # | Step | Skill | Ends when |
| --- | --- | --- | --- |
| 1 | analyze | `analyze-ticket <issue>` | The plan is posted. **Stop for the owner's approval.** |
| 2 | implement | `implement <issue>` | Commits on the branch and the gate green. |
| 3 | verify-api | `verify-api <issue>` | `api.md` written, every criterion pass or explained. |
| 4 | verify-ui | `verify-ui <issue>` | `ui.md` and its images written. |
| 5 | review | `review-pr <issue>` | `review.md` written and its fixes committed. |
| 6 | gate | `scripts/gate.sh` | GATE green on the last commit. |
| 7 | commit | `commit` | Evidence and timeline committed, tree clean. |
| 8 | push | `push <issue>` | PR open with comments. **Stop for the owner's merge.** |

Run each step by following its skill exactly. Approval at step 1 is the owner's own words in chat or an issue comment by `isaimartinez`; nothing else counts. If a later step changes the plan, stop and ask again.

## Timeline

Before and after each step, read the time with `date -u +%Y-%m-%dT%H:%M:%SZ` and add a row. Never estimate or round a time. Until the branch exists, keep the rows in the session and write them to the file at step 2.

```markdown
# Timeline for #<n>

| Step | Start (UTC) | End (UTC) | Minutes | Result |
| --- | --- | --- | --- | --- |
| analyze | 2026-12-18T15:02:11Z | 2026-12-18T15:09:40Z | 7 | done |
| owner approval | 2026-12-18T15:09:40Z | 2026-12-18T15:31:05Z | 21 | done |
```

Minutes are `(end - start) / 60`, rounded down, from the two timestamps. Waiting for the owner is its own row.

## Outputs

A final summary with links: the issue, the plan, the PR, each evidence file, the GATE line, and the timeline table with minutes per step and the total.

## Stop conditions

- After step 1, always, until approval.
- After step 8, always: the owner merges.
- Any step that stops by its own rules: write its row with `stopped: <reason>`, report where and why, and wait. Resume from that step only when the owner says so.
- The guard hook or the settings block a command: stop and say so.
