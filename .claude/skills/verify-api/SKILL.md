---
name: verify-api
description: Start the Laravel API on a freshly seeded database and run every acceptance criterion of a ticket as real HTTP calls with curl, including auth and error cases, plus the Pest suite. Writes docs/evidence/<issue>/api.md with each request, the trimmed response and pass or fail. Use when asked to verify the API of a ticket, or as step 3 of dev-workflow.
---

# verify-api

## Inputs

- `issue`: the issue number. Its acceptance criteria come from the issue; the requests come from section 7 of `docs/system-design.md`.
- The feature branch checked out with the gate green.

## Steps

1. Prepare a clean database: `cd apps/api && php artisan migrate:fresh --seed`. If `php` is not on `PATH`, add `~/.config/herd-lite/bin` and set `PHP_INI_SCAN_DIR` to it, as `scripts/gate.sh` does.
2. Start the API on port 8000: with `preview_start` and the name `api` from `.claude/launch.json` when that tool is there, otherwise `php artisan serve --port=8000` in the background. Wait for `GET /up` to answer 200.
3. For each criterion, run the calls that prove it with `curl -sS -i`, against `http://localhost:8000/api/v1`. Cover the happy path, the auth cases (no token, another user's token) and every error code the criterion names. Get tokens through the real `POST /auth/token`.
4. Compare each response with the criterion: status, headers that matter (`Content-Type`, `Idempotent-Replayed`, `Retry-After`) and the fields. A criterion passes only when every one of its calls matches. Anything you could not call is "unverified", not "pass".
5. Run the Pest suite: `cd apps/api && vendor/bin/pest`, and keep the last summary line.
6. Stop the server you started, by its id.

## Output: `docs/evidence/<issue>/api.md`

```markdown
# API evidence for #<n>

Branch `<branch>` at `<short sha>`, run on <date from `date`>. Seeded with `migrate:fresh --seed`.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1 | pass | 1.1, 1.2 |

## 1. <criterion in a few words>

### 1.1 <what this call proves>
    curl -sS -i -X POST http://localhost:8000/api/v1/... -H '...' -d '...'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data": {...}}   (trimmed)

Pest: `Tests: 42 passed (130 assertions)`
```

Trim long bodies to the fields that prove the point. Never paste a token in full: keep its first six characters and write `…`.

## Outputs

- `docs/evidence/<issue>/api.md`. If the branch already has a PR, post it with `gh pr comment <pr> --body-file docs/evidence/<issue>/api.md` (with the `GH_TOKEN` prefix). Otherwise `push` posts it.

## Stop conditions

- The API does not start or the seed fails: stop and report the error.
- A criterion fails: finish the other criteria, write the file with the failure, then stop and report. Do not fix code here.
