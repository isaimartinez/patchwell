---
name: implement
description: Build an approved plan on branch feat/<issue>-<slug>. Splits the work into API and mobile parts for the api-implementer and mobile-implementer subagents, writes tests first, and runs scripts/gate.sh until green. Commits, never pushes. Use when asked to implement an approved plan, or as step 2 of dev-workflow.
---

# implement

## Inputs

- `issue`: the issue number. The plan is `docs/plans/<issue>-plan.md`.
- The owner's approval of that plan, given in chat or as an issue comment by `isaimartinez`. Without it, stop.

## Steps

1. Create the branch from the latest `main`: `git fetch origin main && git switch -c feat/<issue>-<slug> origin/main`, where `<slug>` is the ticket title in two to four kebab-case words. If the branch exists, switch to it and continue. Commit the plan first with the `commit` skill (`docs: plan for #<issue>`).
2. Split the plan's steps into API work and mobile work. Give each to its subagent (`api-implementer`, `mobile-implementer`) with: the issue number, the plan path, the exact steps it owns, and the contract it must match (section 7 of the design). Run them in parallel when neither needs the other's code; the API contract in the design is enough for the app to start. Two writers never touch the same file.
3. Each subagent writes a test, runs it, and sees it fail for the right reason before writing the code. It records one line per test in `docs/evidence/<issue>/tests-seen-failing.md`: the test name, the command and the failure message, trimmed.
4. When both return, run `scripts/gate.sh` and read the GATE line. If it is red, fix the failures (yourself, or by sending them back to the subagent that owns the files) and run it again.
5. Commit with the `commit` skill: one logical change per commit, API and mobile apart.
6. Report: commits made, the last GATE line, the tests seen failing, and any step of the plan that changed and why.

## Outputs

- Commits on `feat/<issue>-<slug>`, `docs/evidence/<issue>/tests-seen-failing.md`, and the gate output in the report.

## Stop conditions

- No approval of the plan: stop and ask.
- The plan turns out wrong (it needs a design change, a new dependency, or a file outside its list that changes behavior): stop, say what and why, and propose the plan change. Small test helpers and fixtures need no stop.
- The gate is still red after three rounds of fixes: stop and report the failing checks.
- Never push, merge or open a PR. That is `push`, after review.
