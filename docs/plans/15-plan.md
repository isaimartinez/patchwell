# Plan for #15: The customer changes the date

Status: approved by the owner on 2026-12-18 ("Approved, two PRs"): the API, then the app.

## Summary
The API gains `GET /visits/{visit}/move-options` and `POST /visits/{visit}/move`. A `MoveOptions` class lists the days the customer can pick now: the pro's days with room, or only the open proposal's dates (rule 11). A `MoveVisit` Action moves the visit in one transaction, at its version, taking the new day with `booked < capacity` and releasing the old one. "Change the date" joins `allowed_actions` through `VisitActions`, so the cutoff stays in one place. The app opens a "Pick a new date" screen from the visit, shows the stitch after the move, marks a day "Taken" on 409, and shows the pro who moved it. Following #12 and #13, two PRs: the API, then the app.

## Unknowns
- **Shape of `move-options`.** The design says only "the days this user can choose now". Assumption: `{ "data": [ { "id", "date", "label", "parts", "inside_window" } ] }`, sorted by date. `inside_window` is for #17's pro view, which the flow in section 8 marks inside or outside the window. The shape is added to design section 7 in PR A.
- **How far ahead a customer can move.** Rule 10 says "any day the pro has room", with no limit; rule 6's 14 days is for offered dates. Assumption: no limit beyond the days the pro published. The seed publishes 14.
- **A `po_` id sent to `move`.** With a proposal open, the options are the proposal's own `po_` ids. Assumption: `move` with a `po_` id runs `AcceptProposal`, so every option the list gives can be sent back to `move`. That is the path #16's drafts confirm through. A `pd_` id while a proposal is open is 409 `option_unavailable` (criterion 6).
- **The pro asking.** The contract says "Both", but pro moves are #17. Assumption: in #15 a pro gets 403 `wrong_role` from both endpoints, through a `move` ability in `VisitPolicy` that #17 opens to the visit's pro.
- **`original_date`.** The design says it follows the visit until the pro's first attempt. Assumption: a customer move also moves `original_date` when the visit has no proposal at all, since pro moves do not exist yet. #17 needs a lasting mark of a pro's move (a pro move can be followed by a customer move, and `last_move` only keeps the last one).
- **Feature flag.** `CLAUDE.md` puts anything user-facing and risky behind a flag; section 13 has none for this. Assumption: a new Pennant flag `customer-move`, decided by the customer, with a config switch `PATCHWELL_CUSTOMER_MOVE` that turns it off for everyone. When off, `change_date` is in neither list and a `pd_` move answers 409 `visit_not_movable`. Answering a proposal, through `accept` or a `po_` id, never checks it. Added to section 13 in PR A.
- **What the pro reads (row 4, pro).** `last_move` has `by: "customer"` both after an accepted proposal and after a direct move. Assumption: one wording for both, from the screens: the stitch, "Morgan moved it to Saturday, January 19" and "Thursday, January 14 is off your list". The app builds it from the API's labels and `customer.first_name`, like #13's fixed words.
- **The "Taken" day.** Assumption: after a 409 `option_unavailable`, the app keeps the list as it is and marks that day "Taken", as the screen draws it, instead of loading the list again and losing the day.

## Risks
- **Two customers on the last place.** SQLite hides it. Guard: the only room check is the conditional `UPDATE pro_days ... WHERE booked < capacity`, no read before it, so a loser on PostgreSQL waits on the row and then updates nothing. The race test runs two real HTTP requests through `race:request`, each holding its transaction open, and is seen failing with the condition removed.
- **A move and a proposal at once.** Guard: the move raises the visit's version first, so either the move or the proposal rolls back. A second race test runs `ProposeDates` against the move.
- **Deadlocks.** The move takes one day and gives back another. Guard: a `ProDays::swap()` updates both in id order, and the idempotency transaction retries up to three times (section 6).
- **Rules drifting between the button and the endpoint.** Guard: `MoveVisit` asks `VisitActions` whether `change_date` is allowed, the same answer the visit screen draws.
- **Size.** API and app together are well over 400 lines. Guard: PR A, the API ("Part of #15"), then PR B, the app ("Closes #15"), each with its own evidence and review.
- **#14 in parallel.** It touches the theme, auth, the seed, the design and the agent log. Guard: new components read `useTheme()`; when `main` moves, merge it in and keep both sides. The seed change here is one line.
- **Moving `visits/[id].tsx`.** A route for the picker needs `visits/[id]/move.tsx`. Guard: `git mv` the screen to `visits/[id]/index.tsx` so the diff is a rename, and check deep links on web.

## Steps
1. **API: options and the rule set.** `MoveOptions` lists, for the customer: the open proposal's `po_` options, or, when `change_date` is allowed, the pro's days that are tomorrow or later in the property's zone, not the visit's date, with room, as `pd_` ids with labels, `parts` and `inside_window`. `VisitActions` lists `change_date` in row 1 when the flag is on. `ProDay` gets `PREFIX` and `publicId()`. New flag `CustomerMove`. Files: `apps/api/app/Visits/MoveOptions.php` (new), `apps/api/app/Visits/VisitActions.php`, `apps/api/app/Enums/VisitAction.php`, `apps/api/app/Models/ProDay.php`, `apps/api/app/Features/CustomerMove.php` (new), `apps/api/config/patchwell.php`. Tests first: `apps/api/tests/Unit/VisitActionsTest.php` (row 1 allows `change_date`, flag off hides it). Criteria: 1, 5, 6.
2. **API: `GET /visits/{visit}/move-options`.** Policy ability `move` (404 for others, 403 `wrong_role` for a pro), the `reads` limit, a thin controller and a resource. Past the cutoff, with no pro or in a final state: 409 `visit_not_movable` with the visit. Files: `apps/api/app/Policies/VisitPolicy.php`, `apps/api/app/Http/Controllers/MoveController.php` (new), `apps/api/app/Actions/ListMoveOptions.php` (new), `apps/api/app/Http/Resources/MoveOptionResource.php` (new), `apps/api/routes/api.php`. Tests first: `apps/api/tests/Feature/Visits/MoveOptionsTest.php`. Criteria: 1, 5, 6.
3. **API: `POST /visits/{visit}/move`.** `MoveVisitRequest` needs `option_id`. `MoveVisit` resolves it: `po_` goes to `AcceptProposal`; `pd_` runs in one transaction:
   - read the visit again and check rules 10 and 11 through `VisitActions` (open proposal: 409 `option_unavailable`; not allowed: 409 `visit_not_movable`);
   - check the day is one `MoveOptions` would list, room aside (else 409 `option_unavailable`);
   - raise the version, with the new date, a one-day window, `last_move` `{ from, to, by: "customer", reason: null, note: null, at }`, and `original_date` when no pro has tried;
   - take the new day and release the old one with `ProDays::swap()` in id order; no room is 409 `option_unavailable` and everything rolls back;
   - write `Visit Moved`.

   The answer is the moved visit. Files: `apps/api/app/Actions/MoveVisit.php` (new), `apps/api/app/Http/Requests/MoveVisitRequest.php` (new), `apps/api/app/Exceptions/OptionUnavailable.php` (new), `apps/api/app/Visits/ProDays.php`, `apps/api/app/Http/Controllers/MoveController.php`, `apps/api/routes/api.php` (`changes` limit, `can:move,visit`, `Idempotency`). Tests first: `apps/api/tests/Feature/Visits/MoveVisitTest.php`. Criteria: 2, 4, 5, 6.
4. **API: the pro's view.** Check that the pro's `GET /visits/{visit}` carries `last_move` with both dates and `by: "customer"`, and that the old day is free on the pro's side. No new field is expected. Files: none new if the test passes. Tests first: a case in `apps/api/tests/Feature/Visits/MoveVisitTest.php`. Criteria: 3.
5. **API: races on PostgreSQL.** Two customers of the same pro take the last place on a day at once: one 200, one 409 `option_unavailable`, `booked` equals `capacity`, one `Visit Moved`. And a move against `ProposeDates` on the same visit: exactly one wins. Files: `apps/api/tests/Race/MoveRaceTest.php` (new), `apps/api/tests/Support/MoveScene.php` (new), `apps/api/tests/Support/RaceCommand.php` (a `propose` answer). Tests first: the race tests themselves, seen failing with the `booked < capacity` condition and the version condition removed. Criteria: 7.
6. **API: seed and design.** One of Dana's days is seeded full, so the list visibly skips it. The design gains the `move-options` shape, `po_` through `move`, `change_date` in row 1, the `customer-move` flag and the `original_date` note. Files: `apps/api/database/seeders/DemoSeeder.php`, `docs/system-design.md`, `docs/system-design.html`. Tests first: `apps/api/tests/Feature/SeedTest.php`. Criteria: 1.
7. **Mobile: client and types.** `api.moveOptions(id)` and `api.moveVisit(id, optionId, key)`, the `MoveOption` type. Files: `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/types.ts`. Tests first: `apps/mobile/src/__tests__/api-client-test.ts`. Criteria: 1, 2.
8. **Mobile: "Pick a new date".** A route `visits/[id]/move`. States: loading (still blocks), no open days, the chips, picked, saving ("Moving…"), day taken (chip disabled with "Taken", error note from the API's labels, the visit kept), past the cutoff (the 409 visit replaces the screen's visit and goes back), server error, no answer (same key on retry) and offline. The chips reuse `ProposalOptions`, extended with `taken`. `useChange` moves to its own file so both screens share it. Haptics: pick, confirmed, failure. Files: `apps/mobile/src/app/visits/[id].tsx` → `apps/mobile/src/app/visits/[id]/index.tsx` (renamed), `apps/mobile/src/app/visits/[id]/move.tsx` (new), `apps/mobile/src/components/proposal-options.tsx`, `apps/mobile/src/visits/use-change.ts` (new). Tests first: `apps/mobile/src/__tests__/move-test.tsx` (new). Criteria: 1, 2, 4.
9. **Mobile: the visit screen.** "Change the date" is tappable when allowed and opens the picker; blocked, it stays in place, greyed, with the API's reason. After the move, the customer sees the stitch and "Done. Dana is coming …" once. The pro sees the stitch, "Morgan moved it to …" and "… is off your list" whenever `last_move.by` is `customer`. Files: `apps/mobile/src/app/visits/[id]/index.tsx`. Tests first: `apps/mobile/src/__tests__/visit-screen-test.tsx`, `apps/mobile/src/__tests__/move-test.tsx`. Criteria: 2, 3, 5.
10. **Evidence.** Every criterion as real calls against a seeded server, the races on PostgreSQL, every UI state in the browser with screenshots, a GIF of the move, and reduced motion once. Files: `docs/evidence/15/api.md`, `docs/evidence/15/ui.md`, `docs/evidence/15/timeline.md`. Criteria: all.

## Files to touch
- `apps/api/app/Visits/MoveOptions.php` (new): the one list of days a customer can pick now.
- `apps/api/app/Actions/ListMoveOptions.php` (new), `apps/api/app/Actions/MoveVisit.php` (new): the two Actions.
- `apps/api/app/Http/Controllers/MoveController.php` (new), `apps/api/app/Http/Requests/MoveVisitRequest.php` (new), `apps/api/app/Http/Resources/MoveOptionResource.php` (new): thin HTTP layer.
- `apps/api/app/Exceptions/OptionUnavailable.php` (new): 409 `option_unavailable` with the visit.
- `apps/api/app/Features/CustomerMove.php` (new), `apps/api/config/patchwell.php`: the flag and its switch.
- `apps/api/app/Visits/VisitActions.php`, `apps/api/app/Enums/VisitAction.php`: `change_date` allowed in row 1.
- `apps/api/app/Visits/ProDays.php`: `swap()` in id order.
- `apps/api/app/Models/ProDay.php`: `pd_` public id.
- `apps/api/app/Policies/VisitPolicy.php`, `apps/api/routes/api.php`: the two routes.
- `apps/api/database/seeders/DemoSeeder.php`: one full day.
- `apps/api/tests/Support/MoveScene.php` (new), `apps/api/tests/Support/RaceCommand.php`: race setup.
- `apps/mobile/src/app/visits/[id]/index.tsx` (renamed), `apps/mobile/src/app/visits/[id]/move.tsx` (new), `apps/mobile/src/visits/use-change.ts` (new), `apps/mobile/src/components/proposal-options.tsx`, `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/types.ts`.
- `docs/system-design.md`, `docs/system-design.html`, `docs/STATUS.md`, `docs/agent-log.md` if anything goes wrong.

## Tests to write
- `apps/api/tests/Unit/VisitActionsTest.php`: row 1 allows `change_date`, row 2 blocks it with `past_cutoff`, the flag off hides it (criteria 1, 5).
- `apps/api/tests/Feature/Visits/MoveOptionsTest.php`: days with room, tomorrow or later, never the current date, full days left out, labels and parts; past the cutoff 409 `visit_not_movable`; an open proposal gives only its `po_` dates; 404 for others, 403 for the pro, 401 without a token (criteria 1, 5, 6).
- `apps/api/tests/Feature/Visits/MoveVisitTest.php`: the move, one-day window, `last_move`, version, counters, `original_date`, `Visit Moved` with `initiated_by`, `inside_window`, `via`; a full day 409 `option_unavailable` and nothing changes; past the cutoff 409 `visit_not_movable`; a `pd_` id during a proposal 409 `option_unavailable`; a `po_` id accepts the proposal; another pro's day, the current date, today and a made-up id 409; missing `option_id` 422; missing key 400; replay; the pro's view after the move (criteria 2, 3, 4, 5, 6).
- `apps/api/tests/Race/MoveRaceTest.php`: two customers on the last place, and a move against a proposal, on PostgreSQL (criterion 7).
- `apps/api/tests/Feature/SeedTest.php`: the full day exists and is not listed (criterion 1).
- `apps/mobile/src/__tests__/api-client-test.ts`: the two calls send the right path, body and key (criteria 1, 2).
- `apps/mobile/src/__tests__/move-test.tsx`: loading, no open days, pick, saving, moved, taken, past the cutoff, server error, no answer with the same key, offline, reduced motion (criteria 1, 2, 4, 5).
- `apps/mobile/src/__tests__/visit-screen-test.tsx`: "Change the date" opens the picker when allowed and stays greyed with the reason when blocked; the pro's row 4 (criteria 3, 5).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 2, 6, 7, 8 | `apps/api/tests/Feature/Visits/MoveOptionsTest.php`, `apps/api/tests/Unit/VisitActionsTest.php`, `apps/mobile/src/__tests__/move-test.tsx` |
| 2 | 3, 7, 8, 9 | `apps/api/tests/Feature/Visits/MoveVisitTest.php`, `apps/mobile/src/__tests__/move-test.tsx` |
| 3 | 4, 9 | `apps/api/tests/Feature/Visits/MoveVisitTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 4 | 3, 8 | `apps/api/tests/Feature/Visits/MoveVisitTest.php`, `apps/mobile/src/__tests__/move-test.tsx` |
| 5 | 1, 2, 3, 9 | `apps/api/tests/Unit/VisitActionsTest.php`, `apps/api/tests/Feature/Visits/MoveVisitTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 6 | 1, 2, 3 | `apps/api/tests/Feature/Visits/MoveOptionsTest.php`, `apps/api/tests/Feature/Visits/MoveVisitTest.php` |
| 7 | 5 | `apps/api/tests/Race/MoveRaceTest.php` |

## Analytics events
- `Visit Moved`: `visit_id`, `original_date`, `from`, `to`, `initiated_by: "customer"`, `inside_window` (the new day was inside the old window), `reason: null`, `via: "buttons"`, and `brand`. Written in the move's transaction.
- A `po_` id sent to `move` writes what accept already writes: `Reschedule Accepted` and `Visit Moved`.

## Out of scope
- Moving to a day the pro has not published.
- The pro's side of `move-options` and `move` (reason, note, inside or outside the window): #17. It needs to open the `move` ability to the pro, add `reason` and `note` to `MoveVisitRequest`, and keep a lasting mark of the pro's first attempt for `original_date`.
- The assistant (#16). Its draft confirms through `MoveVisit` with the option id it was given, `pd_` or `po_`, and `via: "assistant"`.
- Expiring proposals in a request (#18).
- Notifications to the pro; the pro reads the change on the visit.
