---
name: commit
description: Commit staged work as Conventional Commits, one logical change per commit, with the Claude Co-Authored-By line. Refuses secrets, .env files, private research and images over 1 MB. Use whenever work needs committing, alone or inside implement, review-pr and dev-workflow.
---

# commit

## Inputs

- The changes in the working tree, and what each change is for.

## Steps

1. Never commit on `main`. If the branch is `main`, stop.
2. Group the changes into logical commits: API apart from mobile, tests with the code they test, evidence apart from code, docs apart. Stage each group by path (`git add <paths>`), never `git add -A` or `git add .`.
3. Before each commit, check the staged files with `git diff --cached --name-only` and `git diff --cached`:
   - no `.env` file except `.env.example`, nothing under `docs/research/private/`, no key or token in the diff;
   - no image over 1 MB: `find $(git diff --cached --name-only --diff-filter=AM -- '*.png' '*.gif' '*.jpg') -size +1024k 2>/dev/null` must print nothing.
   If anything fails, unstage it and say why.
4. Commit with a Conventional Commit subject in English, imperative, under 72 characters: `feat(api): list a user's visits`, `test(mobile): ...`, `fix`, `docs`, `chore`, `refactor`. Scope is `api`, `mobile`, `evals`, `skills` or none. A body says why, when that is not obvious. The last line is always:

       Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

   Use a heredoc for the message so the lines survive.
5. Run `scripts/scan-private.sh` once after the last commit. If it fails, stop and report: do not rewrite history on your own.

## Outputs

- Commits on the current branch, and their `git log --oneline` in the report.

## Stop conditions

- On `main`, a secret, a private file or a large image is staged, or the scan fails: stop and say what.
- The guard hook blocks a command: stop and say so. Do not look for another way.
