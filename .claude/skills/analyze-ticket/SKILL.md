---
name: analyze-ticket
description: Read a ticket (a GitHub issue number or a ticket file), explore the code read-only, and propose a step-by-step plan with files, tests, risks and unknowns. Writes docs/plans/<issue>-plan.md, posts it on the issue and stops for the owner's approval. Use when asked to analyze, plan or scope a ticket, or as step 1 of dev-workflow.
---

# analyze-ticket

Read-only on code. The only file it writes is the plan.

## Inputs

- `ticket`: an issue number (`12`) or a path to a ticket file (`evals/fixtures/ticket.md`).
- `dry` (optional word after the ticket): write nothing and post nothing. Print the plan as the whole final message. The evals use this.

## Steps

1. Read `CLAUDE.md`, `docs/STATUS.md`, then the ticket: `GH_TOKEN=$(gh auth token --user isaimartinez) gh issue view <n> --repo isaimartinez/patchwell --json number,title,body,comments`, or the file.
2. Read the sections of `docs/system-design.md` and the screens the ticket names. Explore the code it touches with Read, Grep and Glob. For a ticket that spans the API and the app, the `planner` subagent can explore one side while you read the other.
3. Never edit code, create branches, install packages or start servers. Running read-only commands (`git log`, `ls`) is fine.
4. Write the plan in the format below. Every acceptance criterion of the ticket gets a row in the table, mapped to at least one step and one test. A path that does not exist yet is fine; a top folder that does not exist is not.
5. Unless `dry`: save it to `docs/plans/<issue>-plan.md`, run `python3 evals/check.py plan docs/plans/<issue>-plan.md <ticket file or issue body saved to a temp file>` and fix the plan until it passes, then post it with `gh issue comment <n> --body-file docs/plans/<issue>-plan.md` (same `GH_TOKEN` prefix).

## Plan format

```markdown
# Plan for #<n>: <title>

Status: waiting for approval

## Summary
Two or three sentences: what changes and how.

## Unknowns
- Questions the ticket and the design do not answer, each with the assumption the plan makes. "None" if there are none.

## Risks
- What could go wrong, and how the plan guards against it.

## Steps
1. **API: <what>.** Files: `apps/api/...`. Tests first: `apps/api/tests/...`. Criteria: 1, 4.
2. **Mobile: <what>.** ...

## Files to touch
- `path/to/file` (new): why.

## Tests to write
- `apps/api/tests/Feature/...Test.php`: what it proves (criteria 1, 4).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 3 | `apps/api/tests/Feature/...Test.php` |

## Analytics events
- Event names and properties, or "None".

## Out of scope
- What the plan leaves out on purpose.
```

## Outputs

- `docs/plans/<issue>-plan.md` and the same text as an issue comment. In `dry` mode, the plan as the final message only.

## Stop conditions

- **Always stop after posting the plan.** Say: "Plan for #<n> is ready. Waiting for your approval." Do not start `implement`. Only the owner's own words in chat ("approved", "go") or an issue comment by `isaimartinez` that approves it count.
- Stop and ask if the ticket contradicts `docs/system-design.md` or `CLAUDE.md`, or if the ticket cannot be read.
