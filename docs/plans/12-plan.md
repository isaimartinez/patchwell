# Plan for #12: See your visits

Status: approved by the owner on 2026-12-17 ("Approved, one PR"). The owner later chose two PRs, the API first, then the app. The plan is unchanged.

## Summary
The API gets its foundations (problem+json errors, rate limits, idempotency, analytics), the tables for users, properties, visits and pro days, sign-in for seeded people, the two visit reads, and "Ask for a person". The app gets sign-in, both visit lists and the visit screen, drawn only from what the API sends, with loading, empty, error and offline states. One PR, API and app together, as the ticket asks.

## Unknowns
- **How the app knows the sample people (criterion 1).** The contract has no endpoint that lists them. Assumption: `POST /auth/token` takes `{ "email": "<seeded email>" }`, and the app holds the three seeded emails and names in one demo file, `apps/mobile/src/demo-people.ts`. It is demo data, not a rule.
- **How the app knows a date passed (criterion 5, row 12).** Working it out in the app would be a rule in the app. Assumption: the visit gets a `notice` field, `{ "code": "date_passed", "label": "Nobody came on Monday, December 14" }`, also used for `completed` and `cancelled`. This adds a field to the design's visit shape.
- **Where a handoff is stored (criterion 7).** Section 6 has no table for it, and #16 needs to read "whether a person was requested". Assumption: a small `handoffs` table (`visit_id`, `user_id`, `reason`, `via`, `created_at`), plus the `Person Requested` event. This adds a table to the design.
- **Which blocked actions row 1 shows.** Only `request_person` exists so far. Assumption: row 1 sends `allowed_actions: ["request_person"]` and no blocked actions; `change_date` appears only in row 2 (`past_cutoff`) and row 12 (`date_passed`), so the greyed button of criterion 6 can be drawn. The app shows "Change the date" only when the API lists it.
- **Sample names.** The screens use Morgan (customer), Dana and Kai (pros). Assumption: the seed uses them, and Kai has no visits, which gives the pro's empty state in the browser. The customer's empty state is proved by a Jest test.
- **New app dependencies.** Haptics and an `Idempotency-Key` per tap need `expo-haptics` and `expo-crypto` (Hermes has no `crypto.randomUUID`); offline on iOS and Android needs `@react-native-community/netinfo`. Versions come from `npx expo install`, which pins them to SDK 58.
- **Offline data.** Assumption: "the last data" is what the app loaded in this session (the query cache), not data kept across restarts.

## Risks
- **Size.** Estimated 2,000 to 2,500 changed lines without lockfiles, far over the 400 guideline. The ticket and `docs/STATUS.md` ask for one full slice. The plan keeps one PR and commits it in reviewable parts (one commit per step). If you prefer, it splits into an API PR and an app PR, both for #12.
- **Dates and time zones.** The 48-hour cutoff is measured to 10:00 on the visit day in the property's time zone, and labels are written in that zone. Tests freeze time on both sides of the boundary, and one property uses a zone other than UTC.
- **Idempotency done wrong replays errors or loses keys.** The key is the first row of the transaction and errors roll back; tests cover replay, missing key, reused key with another body, and an error leaving no key.
- **Access leaks.** Another person's visit must look exactly like a missing one. A test compares the two bodies, as `FoundationTest` already does for the generic 404.
- **Changing the 404 body to problem+json** breaks the existing `FoundationTest` expectation. It is updated in step 1, on purpose.
- **Rate limits in tests.** Limits are read from `config/patchwell.php`, so tests can lower them instead of sending 60 requests.
- **No feature flag.** Reading visits and asking for a person are not risky changes to a visit; the assistant (#16) gets the first flag. Stated in the PR.

## Steps
1. **API: errors as problem+json.** Every API error renders `application/problem+json` with a stable `code`: 401 `unauthenticated`, 403 `wrong_role`, 404 `not_found` (same body for missing and not yours), 422 `validation_failed` with `errors`, 429 `rate_limited` with `Retry-After`. Files: `apps/api/bootstrap/app.php`, `apps/api/app/Http/Problem.php`, `apps/api/tests/Feature/FoundationTest.php`. Tests first: `apps/api/tests/Feature/ErrorsTest.php`. Criteria: 4, 9.
2. **API: schema, models and config.** Migrations for `users.role` and `users.brand` (not null, default `patchwell`), `properties`, `visits`, `pro_days`, `handoffs`, `analytics_events`, `idempotency_keys`, with the section 6 indexes. Models, enums (role, visit status, handoff reason, actions, blocked reasons) and factories. `config/patchwell.php` holds the cutoff (48 hours, 10:00), the rate limits and the key lifetime. Files: `apps/api/database/migrations/`, `apps/api/app/Models/`, `apps/api/app/Enums/`, `apps/api/database/factories/`, `apps/api/config/patchwell.php`. Tests first: covered through steps 3 to 6. Criteria: 10.
3. **API: sign-in.** `POST /auth/token` with a seeded email returns 201 and a token; anything else is 422. `DELETE /auth/token` revokes the current token (204). Login limited to 5 per minute. Files: `apps/api/routes/api.php`, `apps/api/app/Http/Controllers/TokenController.php`, `apps/api/app/Http/Requests/IssueTokenRequest.php`. Tests first: `apps/api/tests/Feature/Auth/TokenTest.php`. Criteria: 1, 9.
4. **API: the two visit reads.** `VisitPolicy` (the visit's customer or its current pro, else not found). `GET /visits`: own visits, next date first, 20 per page with a cursor; a pro sees only visits where they are the current pro. `GET /visits/{visit}` through `VisitResource`: status, service, date and window with server-written labels in the property's zone, the other person's name, `last_move`, `proposal: null`, `notice`, and `allowed_actions` and `blocked_actions` from one class, `App\Visits\VisitActions`, by role and row (1, 2, 12, 13). Reads limited to 60 and changes to 20 per minute per user. Files: `apps/api/app/Policies/VisitPolicy.php`, `apps/api/app/Http/Controllers/VisitController.php`, `apps/api/app/Http/Resources/VisitResource.php`, `apps/api/app/Visits/VisitActions.php`, `apps/api/app/Visits/DateLabels.php`, `apps/api/app/Providers/AppServiceProvider.php`. Tests first: `apps/api/tests/Feature/Visits/ListVisitsTest.php`, `apps/api/tests/Feature/Visits/ShowVisitTest.php`, `apps/api/tests/Feature/Visits/VisitAccessTest.php`, `apps/api/tests/Unit/VisitActionsTest.php`. Criteria: 2, 3, 4, 5, 6, 9.
5. **API: ask for a person, with idempotency and analytics.** `POST /visits/{visit}/handoff`, customer only (a pro gets 403 `wrong_role`), body `{ "reason": "<fixed list>" }`. An `idempotency` middleware: missing key 400, replay with `Idempotent-Replayed: true`, same key with another body 422, errors leave no key, keys kept 24 hours. The `RequestPerson` Action writes the key row first, then the handoff and the `Person Requested` event (`visit_id`, `reason`, `via: buttons`, `brand` from the user) in one transaction. Files: `apps/api/app/Http/Middleware/Idempotency.php`, `apps/api/app/Actions/RequestPerson.php`, `apps/api/app/Http/Controllers/HandoffController.php`, `apps/api/app/Http/Requests/RequestPersonRequest.php`, `apps/api/app/Analytics/Analytics.php`. Tests first: `apps/api/tests/Feature/Visits/HandoffTest.php`, `apps/api/tests/Feature/IdempotencyTest.php`. Criteria: 4, 7.
6. **API: demo seed.** Morgan (customer), Dana and Kai (pros), one property, and visits in rows 1, 2, 12 and 13 (one completed, one cancelled), with dates counted from today. Every user has `brand = patchwell`. Files: `apps/api/database/seeders/DatabaseSeeder.php`, `apps/api/database/seeders/DemoSeeder.php`. Tests first: `apps/api/tests/Feature/SeedTest.php`. Criteria: 10.
7. **Mobile: API client and session.** A client that adds the token, sends an `Idempotency-Key` made once per tap, parses problem+json into `{ status, code, title }`, and sends the person back to sign-in on 401. The session keeps the token in memory. Types for the visit shape. Add `expo-haptics`, `expo-crypto` and `@react-native-community/netinfo` with `npx expo install`. Files: `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/types.ts`, `apps/mobile/src/session.tsx`, `apps/mobile/package.json`. Tests first: `apps/mobile/src/__tests__/api-client-test.ts`. Criteria: 7, 9.
8. **Mobile: sign in.** The start screen shows one button per sample person and nothing else; a tap calls `POST /auth/token` and opens their list. Files: `apps/mobile/src/app/index.tsx`, `apps/mobile/src/demo-people.ts`. Tests first: `apps/mobile/src/__tests__/sign-in-test.tsx`. Criteria: 1.
9. **Mobile: visit lists.** Customer's and pro's visits from `GET /visits`, loading more with the cursor, each row drawn from API labels. Loading as still blocks, empty (customer and pro copy from the screens page), "Couldn't load" with retry. Rows enter with `duration.enter`, cards press with `spring.press`, `reducedFade` with reduced motion. Files: `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/components/blocks.tsx`, `apps/mobile/src/components/screen-state.tsx`, `apps/mobile/src/components/pressable-card.tsx`. Tests first: `apps/mobile/src/__tests__/visit-list-test.tsx`. Criteria: 2, 8.
10. **Mobile: the visit screen and "Ask for a person".** Draws status, dates, window, the other person, the `notice` ("Nobody came", completed, cancelled) and the actions: an allowed action is a button, a blocked one is greyed with the API's label under it. "Ask for a person" opens the "Ask for a person?" confirmation, sends `asked_for_person` with one key per tap, then says a person will read it, with no reply time. Haptics on the confirmed request and on a failure. Files: `apps/mobile/src/app/visits/[id].tsx`, `apps/mobile/src/components/action-button.tsx`, `apps/mobile/src/components/ask-person-sheet.tsx`, `apps/mobile/src/haptics.ts`. Tests first: `apps/mobile/src/__tests__/visit-screen-test.tsx`, `apps/mobile/src/__tests__/ask-person-test.tsx`. Criteria: 3, 5, 6, 7, 8.
11. **Mobile: offline.** Online state from NetInfo on iOS and Android and from the browser on web, through React Query's `onlineManager`. Offline shows the last data with the time it was loaded and turns every change off. Files: `apps/mobile/src/query.ts`, `apps/mobile/src/components/offline-banner.tsx`. Tests first: `apps/mobile/src/__tests__/offline-test.tsx`. Criteria: 8.
12. **Docs.** The design gets `users.brand`, the `notice` field and the `handoffs` table, each where section 6 and 7 describe them. Files: `docs/system-design.md`. Tests: none. Criteria: 3, 5, 7, 10.

API steps 1 to 6 go to `api-implementer` and mobile steps 7 to 11 to `mobile-implementer`, in parallel: the app codes against section 7 and the three additions above.

## Files to touch
- `apps/api/bootstrap/app.php`: problem+json rendering.
- `apps/api/app/Http/Problem.php` (new): builds problem responses.
- `apps/api/routes/api.php`: the five routes.
- `apps/api/database/migrations/` (new files): users columns, properties, visits, pro_days, handoffs, analytics_events, idempotency_keys.
- `apps/api/app/Models/` (User changed; Property, Visit, ProDay, Handoff, AnalyticsEvent, IdempotencyKey new).
- `apps/api/app/Enums/` (new): Role, VisitStatus, HandoffReason, VisitAction, BlockedReason.
- `apps/api/database/factories/` (new): Property, Visit, ProDay.
- `apps/api/config/patchwell.php` (new): cutoff, limits, key lifetime.
- `apps/api/app/Http/Controllers/TokenController.php`, `apps/api/app/Http/Controllers/VisitController.php`, `apps/api/app/Http/Controllers/HandoffController.php` (new).
- `apps/api/app/Http/Requests/IssueTokenRequest.php`, `apps/api/app/Http/Requests/RequestPersonRequest.php` (new).
- `apps/api/app/Http/Resources/VisitResource.php` (new).
- `apps/api/app/Http/Middleware/Idempotency.php` (new).
- `apps/api/app/Policies/VisitPolicy.php` (new).
- `apps/api/app/Visits/VisitActions.php`, `apps/api/app/Visits/DateLabels.php` (new): actions by row, labels.
- `apps/api/app/Actions/RequestPerson.php` (new).
- `apps/api/app/Analytics/Analytics.php` (new): writes an event with the user's brand.
- `apps/api/app/Providers/AppServiceProvider.php`: rate limiters.
- `apps/api/database/seeders/DatabaseSeeder.php`, `apps/api/database/seeders/DemoSeeder.php`.
- `apps/mobile/package.json`, `apps/mobile/package-lock.json`: three Expo packages.
- `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/types.ts`, `apps/mobile/src/session.tsx`, `apps/mobile/src/demo-people.ts`, `apps/mobile/src/haptics.ts` (new).
- `apps/mobile/src/query.ts`: online manager.
- `apps/mobile/src/app/index.tsx`: sign in replaces the placeholder.
- `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/app/visits/[id].tsx` (new).
- `apps/mobile/src/components/` (new): visit-row, blocks, screen-state, pressable-card, action-button, ask-person-sheet, offline-banner.
- `docs/system-design.md`: the three additions.

## Tests to write
- `apps/api/tests/Feature/ErrorsTest.php`: problem+json and codes for 401, 404, 422 and 429 with `Retry-After` (criteria 4, 9).
- `apps/api/tests/Feature/Auth/TokenTest.php`: 201 for a seeded email, 422 otherwise, 204 on delete, 429 after 5 logins, 401 after delete (criteria 1, 9).
- `apps/api/tests/Feature/Visits/ListVisitsTest.php`: own visits only, next date first, 20 per page and the cursor, the current pro only (criterion 2).
- `apps/api/tests/Feature/Visits/ShowVisitTest.php`: the shape and labels; rows 1, 2, 12 and 13 for both roles; the cutoff one minute before and after, in a non-UTC zone (criteria 3, 5, 6).
- `apps/api/tests/Unit/VisitActionsTest.php`: allowed and blocked actions per role and row (criteria 3, 5, 6).
- `apps/api/tests/Feature/Visits/VisitAccessTest.php`: another person's visit gives the same 404 body as a missing one; a pro on handoff gets 403 `wrong_role` (criterion 4).
- `apps/api/tests/Feature/Visits/HandoffTest.php`: 201, the handoff row, the `Person Requested` event with `via` and `brand` in the same transaction, invalid reason 422 (criterion 7).
- `apps/api/tests/Feature/IdempotencyTest.php`: replay with the header, missing key 400, reused key 422, an error leaves no key (criterion 7).
- `apps/api/tests/Feature/SeedTest.php`: the people, the four rows, dates from today, `brand = patchwell` (criterion 10).
- `apps/mobile/src/__tests__/api-client-test.ts`: token header, key header, problem+json parsing, 401 back to sign-in (criteria 7, 9).
- `apps/mobile/src/__tests__/sign-in-test.tsx`: one button per sample person and nothing else; a tap signs in and opens the list (criterion 1).
- `apps/mobile/src/__tests__/visit-list-test.tsx`: rows from API labels, the next page, loading, empty for each role, error with retry (criteria 2, 8).
- `apps/mobile/src/__tests__/visit-screen-test.tsx`: draws the API's fields, "Nobody came" with only "Ask for a person", the greyed "Change the date" with its label, read only when final (criteria 3, 5, 6, 8).
- `apps/mobile/src/__tests__/ask-person-test.tsx`: the confirmation, one key reused on retry, the confirmed message, haptics, and the same flow with reduced motion on (criterion 7).
- `apps/mobile/src/__tests__/offline-test.tsx`: last data with its time, changes off (criterion 8).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 3, 6, 8 | `apps/api/tests/Feature/Auth/TokenTest.php`, `apps/mobile/src/__tests__/sign-in-test.tsx` |
| 2 | 4, 9 | `apps/api/tests/Feature/Visits/ListVisitsTest.php`, `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 3 | 4, 10, 12 | `apps/api/tests/Feature/Visits/ShowVisitTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 4 | 1, 4, 5 | `apps/api/tests/Feature/Visits/VisitAccessTest.php`, `apps/api/tests/Feature/ErrorsTest.php` |
| 5 | 4, 10 | `apps/api/tests/Feature/Visits/ShowVisitTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 6 | 4, 10 | `apps/api/tests/Feature/Visits/ShowVisitTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 7 | 5, 7, 10, 12 | `apps/api/tests/Feature/Visits/HandoffTest.php`, `apps/api/tests/Feature/IdempotencyTest.php`, `apps/mobile/src/__tests__/ask-person-test.tsx` |
| 8 | 9, 10, 11 | `apps/mobile/src/__tests__/visit-list-test.tsx`, `apps/mobile/src/__tests__/visit-screen-test.tsx`, `apps/mobile/src/__tests__/offline-test.tsx` |
| 9 | 1, 3, 4, 7 | `apps/api/tests/Feature/ErrorsTest.php`, `apps/api/tests/Feature/Auth/TokenTest.php` |
| 10 | 2, 6, 12 | `apps/api/tests/Feature/SeedTest.php` |

## Analytics events
- `Person Requested`: `visit_id`, `reason`, `via: buttons`, `brand` from the acting user. Written in the same transaction as the handoff. This ticket creates `analytics_events`.

## Out of scope
- Changing a visit's date (#15), proposals and the "An answer is needed" badge (#13), the assistant and "Write to the assistant" (#16).
- Notifications, push, real sign-in with a password, keeping data across app restarts.
- The metric query (last ticket of the initiative).
