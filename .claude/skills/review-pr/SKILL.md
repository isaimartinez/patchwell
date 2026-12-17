---
name: review-pr
description: Review a branch with three separate reviewer subagents (correctness, architecture against CLAUDE.md, integration between the API contract and the app), then check every finding against the code and drop the ones that do not hold. Fixes the confirmed ones and writes one review comment. Use when asked to review a branch or PR, or as step 5 of dev-workflow.
---

# review-pr

## Inputs

- `issue`: the issue number, or a PR number. The diff is `git diff origin/main...HEAD` on the feature branch.

## Steps

1. Save the diff where the reviewers can read it: `git diff origin/main...HEAD > "$(git rev-parse --git-dir)/review-<issue>.diff"` (inside the git folder, so it is never committed). Run `reviewer-correctness`, `reviewer-architecture` and `reviewer-integration` in parallel, each in its own subagent. Give each the issue number, the plan path, the diff path and nothing else of your own view. The reviewers are read-only and have no shell. Each returns findings as `file:line`, severity (`high`, `medium`, `low`), the claim, and the failure it would cause.
2. Reviewers over-report. Check every finding yourself against the code: read the lines, and where you can, prove it with a test or a call. A finding is **confirmed** only if you can say what input breaks what. Otherwise it is **dismissed**, with the reason.
3. Fix the confirmed findings, each with a test seen failing first when it is a behavior bug. Run `scripts/gate.sh` until green. Commit the fixes with the `commit` skill.
4. Write the comment in the format below to `docs/evidence/<issue>/review.md`, run `python3 evals/check.py review docs/evidence/<issue>/review.md` and fix the file until it passes.

## Output: `docs/evidence/<issue>/review.md`

```markdown
# Review of #<n>

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- `apps/api/app/...php:42` (correctness): <claim>. Failure: <input → wrong result>. Fixed in <sha>.
### Medium
- None.
### Low
- None.

## Dismissed
- `apps/mobile/src/...tsx:10` (integration): <claim>. Reason: <why it does not hold>.

## Fixes applied
- <sha> <commit subject>
```

## Outputs

- `docs/evidence/<issue>/review.md`, fix commits, and the last GATE line. If the PR exists, post the file with `gh pr comment <pr> --body-file ...` (with the `GH_TOKEN` prefix). Otherwise `push` posts it.

## Stop conditions

- A confirmed finding needs a design change or more than the ticket's scope: do not fix it. List it under Confirmed with "Not fixed: needs the owner", and stop to ask.
- The gate is red after three rounds of fixes: stop and report.
