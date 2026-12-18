---
name: push
description: Push the feature branch and open or update its pull request with the template filled in (summary, linked issue, plan, evidence, analytics, risks, rollback, timeline), then post the evidence and review comments. Never pushes to main, never merges. Use when asked to push or open the PR, or as the last step of dev-workflow.
---

# push

Every `gh` command here starts with `GH_TOKEN=$(gh auth token --user isaimartinez)` and uses `--repo isaimartinez/patchwell`.

## Inputs

- `issue`: the issue number. The branch is the current one, `feat/<issue>-<slug>`.
- What exists of `docs/plans/<issue>-plan.md` and `docs/evidence/<issue>/` (`api.md`, `ui.md`, `review.md`, `timeline.md`).

## Steps

1. Check: the branch is not `main`, the working tree is clean, `scripts/scan-private.sh` passes, and the last `scripts/gate.sh` on this commit was green. If any fails, stop.
2. Push: `git push -u origin feat/<issue>-<slug>`. The settings ask the owner before any push; that is expected. Never `--force`.
3. Write the PR body to a temp file from `.github/pull_request_template.md`, keeping every heading:
   - Summary, `Closes #<issue>`, and the plan's path.
   - "How it was verified": one row per acceptance criterion with its API and UI results from `api.md` and `ui.md`, and links to those files on the branch. A criterion with no evidence says "unverified".
   - The checkboxes ticked only for what was done.
   - Analytics: the events and their properties from the plan and the code.
   - Risks and rollback: the flag that turns it off, the migration's `down`, data already written.
   - Review: the counts from `review.md` (confirmed, dismissed, fixed).
   - Timeline: the table from `timeline.md`, if there is one.
   - The last line: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
4. If the branch has no PR, `gh pr create --base main --head feat/<issue>-<slug> --title "<type>: <ticket title> (#<issue>)" --body-file <file>`. If it has one, `gh pr edit <pr> --body-file <file>`. With `gh` 2.71, `gh pr edit` fails with a "Projects (classic)" error; then use `gh api -X PATCH repos/isaimartinez/patchwell/pulls/<pr> -F body=@<file>`.
5. Post each evidence file that is not on the PR yet as its own comment: `api.md`, then `ui.md` with each image path rewritten to `https://raw.githubusercontent.com/isaimartinez/patchwell/<sha>/docs/evidence/<issue>/<file>` (the pushed commit, so the link does not move), then `review.md`.
6. Report the PR URL.

## Outputs

- The pushed branch, the PR URL, and the comments posted.

## Stop conditions

- On `main`, a dirty tree, a red gate or a failing scan: stop.
- The push is refused, or the owner declines it: stop and say so. Never retry another way.
- Never merge, never enable auto-merge, never push to `main`. The owner merges.
