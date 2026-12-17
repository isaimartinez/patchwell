# Review of #12, API

Three reviewers: correctness, architecture, integration, each in its own subagent (run as general-purpose agents told to stay read-only, because this session started before the agent files existed) with only the plan, the ticket and the diff. Every finding was checked against the code, the real API calls in `api.md`, and the approved screens.

## Confirmed
### High
- None.
### Medium
- `apps/api/app/Actions/ListVisits.php:22` (all three reviewers): "next date first" was built as "oldest date first", so Morgan's list opened with a visit completed 10 days earlier, and a customer with 20 past visits would not see the next one on page 1. Failure: `GET /visits` as Morgan returned Dec 7 (completed) first and Dec 18 fourth (call 2.1 in `api.md`, and the browser). Fixed in 4cf6e45: upcoming visits first, date ascending, then past or final ones, date descending.
- `apps/api/app/Actions/ListVisits.php:73` (correctness, integration): on SQLite the cursor carried the date as `2026-12-28 00:00:00` while the column holds `2026-12-28`. Failure: a page that ends inside a day skips the rest of that day. The test put two visits on each day, so a page never ended inside one. Fixed in 4cf6e45 with a cursor that carries the plain date, and tests with the page break inside a day.
- `apps/api/bootstrap/app.php:49` (correctness, architecture): only 403, 404, 405 and 429 became problem+json. Failure: a 500 (the analytics failure in `HandoffTest`) and any `abort(400)` came out as `{"message": ...}` with no `code`, against criterion 9. Fixed in 36f87cb: `server_error` and `bad_request`, added to the design's error table with `method_not_allowed`.
- `apps/api/app/Visits/VisitActions.php:36` (integration): in row 12 the customer got `change_date` blocked with `date_passed`, and the app drew a greyed "Change the date". Failure: criterion 5 and the approved "Nobody came" screen show only "Ask for a person". Fixed in 3c3b0fd: row 12 sends no blocked action; the `date_passed` notice carries the reason.
### Low
- `apps/api/app/Http/Controllers/VisitController.php:25` (architecture): `show` called no Action, against "a controller authorizes, calls one Action and returns a Resource". Failure: #13's "expire a late proposal before answering" would land in the controller. Fixed in 3c3b0fd with `ShowVisit`.
- `apps/api/tests/Feature/Visits/HandoffTest.php:86` (correctness): the handoff's atomicity was only tested through the idempotency middleware's transaction. Failure: removing the Action's own transaction still passed, which matters for #16, whose caller takes no key. Fixed in 36f87cb with a test that calls the Action directly.
- `apps/api/app/Providers/AppServiceProvider.php:40` (integration): sign-in was limited to 5 per minute per IP. Failure: switching between sample people on one machine hits 429 at the 6th sign-in, as call 9.4 shows. Fixed in 3c3b0fd: 5 per minute per email and IP, as section 11 says "per user".
- `apps/api/database/migrations/2026_12_18_000005_create_handoffs_table.php:18` (integration): `timestamps()` added `updated_at`, which the design does not list. Failure: none in behavior; schema and design differed. Fixed in 3c3b0fd.
- `docs/plans/12-plan.md:3` (architecture): the committed plan still said "waiting for approval" next to the code. Failure: the PR would show code on an unapproved plan. Fixed in 80eb504.
- `apps/api/app/Http/Middleware/Idempotency.php:66` (correctness): the branch for a retry that arrives while the first request is still running has no test. Failure: nothing shows it has run. Not fixed: it needs two requests at once on PostgreSQL. Design section 6 puts it with the race tests, which #13 brings.

## Dismissed
- `apps/api/app/Http/Resources/VisitResource.php:30` (architecture): the Resource reads the allowed actions with its own `now()`. Reason: the plan approved one `VisitActions` class, and no input gives a different answer today; worth one clock when #13 adds state changes.
- `apps/api/app/Actions/RequestPerson.php:27` (architecture): the allowed check reads the status without the visit's version. Reason: a handoff does not change the visit, and nothing in this ticket makes a visit final. Noted for #13 and #15.
- `apps/mobile/src/components/visit-row.tsx:14` (integration): the app writes its own status words. Reason: it belongs to the app PR, where it is answered.
- `apps/mobile/src/app/visits/[id].tsx:32` (integration): the app ignores the visit in a 409. Reason: it belongs to the app PR, where it is fixed.
- PR size (architecture): about 2,400 changed lines in `apps/api`, a third of them tests. Reason: not a defect. The plan named the risk, the owner chose two PRs, and the PR says it.

## Fixes applied
- 80eb504 docs: record the plan's approval and the error codes #12 adds
- 4cf6e45 fix(api): list upcoming visits first, with a cursor that keeps whole days
- 36f87cb fix(api): every API error is problem+json with a code
- 3c3b0fd fix(api): review fixes for row 12, show, sign-in limits and handoffs

After the fixes: `scripts/gate.sh api` GATE GREEN, 96 tests, and the API calls in `api.md` were run again.
