# Plan for #104: Requests PostgreSQL refuses answer 500 instead of 4xx

Status: approved by the owner in chat on 2026-12-30

## Summary
The API checks these values before they reach the database: the two list cursors, the id inside a token, and any text that a probe on PostgreSQL shows failing. Each failure is first written as a test and seen failing on PostgreSQL 17. API only, no migration, no change for a request the app sends.

## Unknowns
- **Which other requests fail.** Seen failing on PostgreSQL: the visit cursor and the token id, both on `GET /visits`. Found by reading, unverified: the rows marked "probe" in the table below. Assumption: a probe that already answers a 4xx gets no code, only its row in the list.
- **What a request with unreadable text should answer.** The design does not say. Assumption: what the route already answers for a bad value. 422 `validation_failed` for a field, and 400 `idempotency_key_required` for the header.
- **A cursor with a line break after the date** answers 200 today, and the API never makes one. Assumption: it becomes a 422, because the date is now compared whole.

| Request | Value | Today on PostgreSQL |
| --- | --- | --- |
| `GET /visits` | cursor date `2026-02-31` | 500, seen |
| `GET /visits` | token id over `bigint` | 500, seen |
| Every other route with a token | token id over `bigint` | probe. Same guard, so 500 is expected |
| `GET /notifications` | cursor time `2026-02-31 25:61:61` | probe |
| `GET /notifications` | cursor id of 36 hyphens (the column is a `uuid`) | probe |
| `POST /visits/{visit}/move` | NUL character in `option_id`, `note` | probe |
| `POST /visits/{visit}/proposals` | NUL character in `option_ids`, `note` | probe |
| `POST /visits/{visit}/assistant/messages` | NUL character in `body` | probe |
| `POST /auth/token` | NUL character in `email` | probe |
| Every POST with a key | bytes that are not UTF-8 in `Idempotency-Key` | probe |
| Every POST with a body | form body with bytes that are not UTF-8 | probe |
| Routes with `{visit}`, `{proposal}`, `{draft}` | an id that is not a ULID | 404 by reading: Laravel refuses it before any query. One probe confirms it |

## Risks
- **SQLite hides these failures.** The new tests run on PostgreSQL first. CI already runs the whole suite on both.
- **A stricter token check could sign people out.** Only an id over 9223372036854775807 is refused, and no such row can exist. Tests cover a real token, one with no id, and the largest valid id.
- **A stricter cursor could break paging.** The tests that follow every page of both lists stay, and run on both databases.
- **More failures than expected.** If the fixes pass 400 changed lines, or need a design change, work stops and the plan comes back.

## Steps
1. **API: failing tests on PostgreSQL.** Start a new, empty `postgres:17` container for the tests, apart from the benchmark's data. Write one test per row of the table, run them there, and record what each answered. Files: `apps/api/tests/Feature/RefusedValuesTest.php`, `docs/evidence/104/tests-seen-failing.md`. Criteria: 4, 5.
2. **API: the visit cursor.** `VisitCursor::decode` returns null unless the date is on the calendar (`checkdate`) and nothing follows it. Files: `apps/api/app/Visits/VisitCursor.php`. Criteria: 1, 6.
3. **API: the notice cursor.** `NotificationCursor::decode` returns null unless the time exists and the id is a UUID. Files: `apps/api/app/Notifications/NotificationCursor.php`. Criteria: 3, 6.
4. **API: the token id.** Our own `PersonalAccessToken` extends Sanctum's and answers "no token" when the id does not fit in a `bigint`, before any query. The provider registers it. It covers every route, since they share one guard. Files: `apps/api/app/Models/PersonalAccessToken.php`, `apps/api/app/Providers/AppServiceProvider.php`. Criteria: 2, 6.
5. **API: the probes that answered 500.** The rule goes in the Form Request that owns the field, and the key's check in `Idempotency`. A probe that passed changes nothing. Files: `apps/api/app/Http/Requests/`, `apps/api/app/Http/Middleware/Idempotency.php`. Criteria: 4, 5.
6. **Checks and evidence.** The suite on SQLite and on PostgreSQL, `scripts/gate.sh`, and real requests with `curl` against the API on PostgreSQL. One line in the agent log: SQLite hid two failures. Files: `docs/evidence/104/api.md`, `docs/agent-log.md`. Criteria: 1, 2, 3, 4, 5, 6.

## Files to touch
- `apps/api/app/Visits/VisitCursor.php`: the date must exist.
- `apps/api/app/Notifications/NotificationCursor.php`: the time must exist and the id must be a UUID.
- `apps/api/app/Models/PersonalAccessToken.php` (new): the id must fit in a `bigint`.
- `apps/api/app/Providers/AppServiceProvider.php`: registers that model.
- `apps/api/app/Http/Requests/MoveVisitRequest.php`, `apps/api/app/Http/Requests/ProposeDatesRequest.php`, `apps/api/app/Http/Requests/SendAssistantMessageRequest.php`, `apps/api/app/Http/Requests/IssueTokenRequest.php`: only the ones whose probe answered 500.
- `apps/api/app/Http/Middleware/Idempotency.php`: only if its probe answered 500.
- `apps/api/tests/Feature/RefusedValuesTest.php` (new): the table above.
- `docs/evidence/104/api.md`, `docs/evidence/104/tests-seen-failing.md` (new): what was run and what it answered.
- `docs/agent-log.md`: one entry.

## Tests to write
- `apps/api/tests/Feature/RefusedValuesTest.php`: one case per row of the table. The token case reads the route list, so a route added later is covered too (criteria 1, 2, 3, 4, 5).
- `apps/api/tests/Feature/RefusedValuesTest.php`: a real token, a token with no id and the largest valid id answer as before (criterion 6).
- `apps/api/tests/Feature/Visits/ListVisitsTest.php` and `apps/api/tests/Feature/Notifications/NotificationsTest.php`: unchanged, they follow the API's own cursors through every page (criterion 6).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 2, 6 | `apps/api/tests/Feature/RefusedValuesTest.php` |
| 2 | 4, 6 | `apps/api/tests/Feature/RefusedValuesTest.php` |
| 3 | 3, 6 | `apps/api/tests/Feature/RefusedValuesTest.php` |
| 4 | 1, 5, 6 | `apps/api/tests/Feature/RefusedValuesTest.php`, and the list in `docs/evidence/104/api.md` |
| 5 | 1, 5, 6 | `docs/evidence/104/tests-seen-failing.md` |
| 6 | 2, 3, 4, 6 | `apps/api/tests/Feature/RefusedValuesTest.php`, `apps/api/tests/Feature/Visits/ListVisitsTest.php`, `apps/api/tests/Feature/Notifications/NotificationsTest.php` |

## Analytics events
- None. A refused request changes nothing.

## Out of scope
- The query of `GET /visits` (#105).
- PostgreSQL as the local database.
- Limits on how many requests without a valid token one address can make.
