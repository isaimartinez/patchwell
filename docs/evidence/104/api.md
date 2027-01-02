# API evidence for #104

Run on 2026-12-30 on PostgreSQL 17, seeded with `migrate:fresh --seed`. The same script of `curl` calls ran against `main` (`45ba908`) and against `feat/104-refused-values`, each with its own database. "ID" stands for a real id.

| Criterion | Result | Where |
| --- | --- | --- |
| 1. Visit cursor | pass | Call 1, and the tests on both databases |
| 2. Token id on every route | pass | Calls 2, and the test that reads the route list |
| 3. Notice cursor | pass | Calls 3, and the tests on both databases |
| 4. Every other value | pass | The list below |
| 5. Seen failing first | pass | [`tests-seen-failing.md`](tests-seen-failing.md) |
| 6. The API's own cursors and tokens | pass | Call 6 for the token. Cursors only in the tests that follow every page: no sample person has more than one page |

## Calls

| Call | Before | After |
| --- | --- | --- |
| 1. `GET /visits`, cursor date `2026-02-31` | 500 `server_error` | 422 `validation_failed` on `cursor` |
| 2. Token `99999999999999999999999\|x` on the 15 routes that need one | 500 `server_error` on all 15 | 401 `unauthenticated` on all 15 |
| 3. `GET /notifications`, cursor time `2026-02-31 25:61:61` | 500 `server_error` | 422 `validation_failed` on `cursor` |
| 3. `GET /notifications`, cursor id of 36 hyphens | 500 `server_error` | 422 `validation_failed` on `cursor` |
| 4. `POST /visits/ID/move` as the customer, `option_id=pd_%FF` | 500 `server_error` | 422 on `option_id` |
| 4. `POST /visits/ID/move` as the pro, `note=Storm%FF` | 409 `visit_not_movable` (see below) | 422 on `note` |
| 4. `POST /visits/ID/proposals`, `option_ids[]=pd_%FF` | 500 `server_error` | 422 on `option_ids.0` |
| 4. `POST /visits/ID/proposals`, `note=Storm%FF` | 500 `server_error` | 422 on `note` |
| 4. `POST /visits/ID/assistant/messages`, `body=Storm%FF` | 500 `server_error` | 422 on `body` |
| 4. `POST /visits/ID/handoff`, `Idempotency-Key: key-<FF>` | 500 `server_error` | 400 `idempotency_key_required` |
| 4. `POST /auth/token`, email that is not UTF-8 | 422 on `email` | the same |
| 4. `POST /auth/token`, email with a NUL character | 404 `not_found` | the same |
| 4. `GET /visits/nope` | 404 `not_found` | the same |
| 6. `GET /visits` with a real token | 200 | 200 |
| 7. `GET /visits`, no token, cookie `remember_web_<hash>=abc\|x\|y` | 500 `server_error` | 401 `unauthenticated` |
| 7. The same cookie with a real token | 500 `server_error` | 200 |
| 7. `POST /visits/ID/proposals`, `option_ids[%FF]=x` | 500 `server_error` | 422 on `option_ids` |
| 7. `POST /auth/token`, `email[]=x`, and the same with `brand` | 500 `server_error` | 422 on the field |

The calls numbered 7 come from the review ([`review.md`](review.md)).

The pro's day in the script was outside the visit's window, so the old code answered 409 before it read the note. The test uses a day inside the window, and there it was a 500.

## Every value that reaches the database

| Value | Checked by |
| --- | --- |
| Token id | `PersonalAccessToken::findToken` (new) |
| Token secret | Hashed before the query |
| "Remember me" cookie | Not read any more: `config/sanctum.php` names no cookie guard (new). The API never made one |
| `cursor`, two lists | `VisitCursor::decode`, `NotificationCursor::decode` |
| `{visit}`, `{proposal}`, `{draft}` | Laravel's ULID check, before the query |
| `Idempotency-Key` | `Idempotency`: 1 to 255 bytes, UTF-8 (new) |
| `option_id` in move, `option_ids`, `note`, `body` | Their Form Requests: UTF-8 (new) |
| `option_id` in accept | `Rule::in` with the proposal's own ids, in memory |
| `reason` | A fixed list, in memory |
| `email`, `brand` | The `email` rule and a pattern |

A NUL character does not fail, so it got no code: PDO sends the text up to it, and the rest is not stored.

## Suites

On the final code, 824 tests: PostgreSQL 823 passed and 1 skipped (race tests required), SQLite 803 passed and 21 skipped. PHPStan and Pint pass.
