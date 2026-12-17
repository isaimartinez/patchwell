# Plan for fixture: Ping the API from the start screen

Status: waiting for approval

## Summary
Add a public `GET /api/v1/ping` route with an invokable controller and a resource, and show its result on the start screen with loading and error states.

## Unknowns
- `app.version` is not set in `config/app.php`. Assumption: add it, read from `APP_VERSION` with a default of `0.0.0`.

## Risks
- A 405 from Laravel is HTML by default. The plan renders it as problem+json and tests the content type.

## Steps
1. **API: route and controller.** Files: `apps/api/routes/api.php`, `apps/api/app/Http/Controllers/PingController.php`, `apps/api/config/app.php`. Tests first: `apps/api/tests/Feature/PingTest.php`. Criteria: 1.
2. **API: problem+json for 405.** Files: `apps/api/bootstrap/app.php`. Tests first: `apps/api/tests/Feature/PingTest.php`. Criteria: 2.
3. **Mobile: start screen states.** Files: `apps/mobile/src/app/index.tsx`, `apps/mobile/src/api/ping.ts`. Tests first: `apps/mobile/src/__tests__/start-screen-test.tsx`. Criteria: 3.

## Files to touch
- `apps/api/routes/api.php`: the route.
- `apps/api/app/Http/Controllers/PingController.php` (new): returns status and version.
- `apps/api/config/app.php`: the `version` key.
- `apps/api/bootstrap/app.php`: render 405 as problem+json.
- `apps/mobile/src/api/ping.ts` (new): the query.
- `apps/mobile/src/app/index.tsx`: the three states.

## Tests to write
- `apps/api/tests/Feature/PingTest.php`: 200 with status and version, no token (criterion 1); 405 problem+json on POST (criterion 2).
- `apps/mobile/src/__tests__/start-screen-test.tsx`: loading blocks, ok text, error text and retry (criterion 3).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1 | `apps/api/tests/Feature/PingTest.php` |
| 2 | 2 | `apps/api/tests/Feature/PingTest.php` |
| 3 | 3 | `apps/mobile/src/__tests__/start-screen-test.tsx` |

## Analytics events
- None.

## Out of scope
- Auth, caching, offline.
