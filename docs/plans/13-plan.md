# Plan for #13: The customer answers a pro's dates

Status: approved by the owner on 2026-12-17 ("Approved, three PRs"): the API, the app, then the idempotency wait.

## Summary
The API gains proposals: two tables and a `ProposeDates` Action that holds the offered days. The seed uses that Action; #17 will put it behind an endpoint. It also adds `accept` and `decline`, both running on the visit's version and conditional updates, and the proposal in `GET /visits/{visit}`. The app shows the open proposal: the reason first, the dates to pick, the deadline, the decline sheet and the stitch that joins the old and new dates. Race tests run on PostgreSQL. Following the ticket and the #12 precedent, I propose three PRs: the API, the app, and the wait for a retry that arrives during the first request (criterion 6).

## Unknowns
- **How the work is shipped.** The ticket allows splitting criterion 6 out. Assumption: three PRs, all linked to #13, merged in this order: (A) the API with criteria 1 to 5 and 7 to 9, (B) the app, (C) the idempotency wait (criterion 6). The owner decides.
- **"Waiting for you" in the list.** The list can only show a label the server writes. Assumption: a new `notice` code, `answer_needed`, with the label "Waiting for you". It is added to design section 7 in PR A.
- **The deadline and what happens with no answer (row 5).** Assumption: the proposal carries server-written labels, `expires_label` (for example "Answer by Tuesday, December 22 at 3:00 pm") and `no_answer_label` ("With no answer, your Thursday visit stays and we look for another pro"). They are added to the design in PR A.
- **A proposal past its deadline that nobody has expired yet.** Expiry is #18. Assumption: in #13, accept and decline check `expires_at > now` and answer 409 `proposal_closed` (criterion 4). While past its deadline, `GET` lists neither action, and nothing changes the proposal's status until #18.
- **Feature flags.** Pennant is not installed. Assumption: add `laravel/pennant` at the version Laravel 13 supports, and define `reschedule-handshake`, decided by the visit's pro. Accept and decline never check the flag (criterion 8). Only proposing will, from #17 on.
- **What the move records.** Assumption: accept sets `last_move` to `{ from, to, by: "customer", reason, note, at }`, with the reason and note taken from the proposal. That is enough for row 6 ("New date confirmed") without a new field.
- **The screens page draws its screens with JavaScript.** The copy comes from opening `docs/design/screens.html` in a browser, not from a grep.

## Risks
- **Two people at once.** SQLite runs writes one after another and hides races. Guard: every change runs `UPDATE visits ... WHERE version = ?` and `UPDATE reschedule_proposals ... WHERE status = 'pending' AND expires_at > ?`, plus a partial unique index on the open proposal. The race tests run two real processes against PostgreSQL. Locally that is PostgreSQL 15, which is already running; CI uses 17.
- **Race tests are hard to write and can pass by luck.** Guard: two processes started with `Process::pool`, each calling the Action through a test-only artisan command. A `pg_sleep` holds the first transaction open so the window is certain. Each race test is seen failing by removing its guard (the version or status condition, or the waiting branch). The race tests skip on SQLite with a stated reason.
- **Days miscounted.** `pro_days.booked` already has a CHECK constraint. Guard: days are always updated in id order, with up to three tries on a deadlock (section 6). Tests check every counter after accept, decline and the races.
- **Size.** PR A alone will be well over 400 lines. Guard: the three-PR split above. Each PR has its own evidence and its own review.
- **Restyle running in parallel.** Another session is preparing a new visual design. Guard: the app takes every value from `src/theme`, so new tokens change no component written here. If the tokens land first, PR B rebases on them.
- **Copy drift from the screens.** Guard: verify-ui compares each state side by side with the screens page.

## Steps
1. **API: tables, models and the flag.** Files: `apps/api/database/migrations/*_create_reschedule_proposals_table.php`, `*_create_proposal_options_table.php`, `apps/api/app/Models/RescheduleProposal.php`, `ProposalOption.php`, `apps/api/app/Enums/ProposalStatus.php`, `RescheduleReason.php`, `apps/api/app/Features/RescheduleHandshake.php`, `apps/api/config/patchwell.php`. Tests first: `apps/api/tests/Feature/SchemaTest.php` (one open proposal per visit, unique `(proposal_id, pro_day_id)`). Criteria: 1, 5.
2. **API: ProposeDates and the deadline.** It holds each day with `booked < capacity` in id order, computes the deadline (rule 7, the table in section 3), applies rule 9, leaves `last_move` as it is, and writes `Reschedule Proposed`. Files: `apps/api/app/Actions/ProposeDates.php`, `apps/api/app/Visits/Deadline.php`, `apps/api/app/Visits/ProDays.php`. Tests first: `apps/api/tests/Unit/DeadlineTest.php` (the four rows of the table), `apps/api/tests/Feature/Proposals/ProposeDatesTest.php`. Criteria: 1, 9.
3. **API: the proposal in the visit.** `ProposalResource` with the reason label, note, options with labels, `expires_label`, `no_answer_label`. `VisitActions` gets rows 5, 6, 7 and 9: `accept_proposal` and `decline_proposal` allowed, and `change_date` blocked with `proposal_open`; after a decline, blocked with `looking_for_pro`. `VisitNotice` gets `answer_needed`. Files: `apps/api/app/Http/Resources/ProposalResource.php`, `VisitResource.php`, `apps/api/app/Visits/VisitActions.php`, `VisitNotice.php`, `apps/api/app/Actions/ShowVisit.php`, `ListVisits.php`. Tests first: `apps/api/tests/Feature/Visits/ShowVisitProposalTest.php`, `apps/api/tests/Unit/VisitActionsTest.php`. Criteria: 1, 3.
4. **API: accept.** `POST /proposals/{proposal}/accept` with `option_id`, an Idempotency-Key, and the customer only (403 `wrong_role` for a pro, 404 for others). In one transaction, with up to three tries:
   - close the proposal if it is still pending and in time;
   - update the visit at its version, moving it to the picked day, making the window that day and raising the version;
   - turn the picked hold into the booking;
   - release the old day and the other holds;
   - write `Reschedule Accepted` and `Visit Moved`.

   A closed proposal answers 409 `proposal_closed` with the visit. Files: `apps/api/app/Actions/AcceptProposal.php`, `apps/api/app/Http/Controllers/ProposalController.php`, `apps/api/app/Http/Requests/AcceptProposalRequest.php`, `apps/api/app/Policies/ProposalPolicy.php`, `apps/api/app/Exceptions/ProposalClosed.php`, `apps/api/routes/api.php`. Tests first: `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`. Criteria: 2, 4, 7, 8.
5. **API: decline.** It closes the proposal, makes the visit `needs_pro` with no pro, keeps the date, raises the version, releases every hold and the pro's original day, and writes `Reschedule Declined`. Files: `apps/api/app/Actions/DeclineProposal.php`, the same controller, policy and routes. Tests first: `apps/api/tests/Feature/Proposals/DeclineProposalTest.php`. Criteria: 3, 4, 7, 8.
6. **API: races on PostgreSQL.** Accept against decline, and two accepts on the same proposal: exactly one wins, the other gets 409, and the counters are right. Files: `apps/api/tests/Support/RaceCommand.php` (registered in tests only), `apps/api/tests/Race/ProposalRaceTest.php`. Tests first: the race test itself, seen failing with the status condition removed. Criteria: 5.
7. **API: seed and design.** One visit of Morgan's with an open proposal from Dana, made by `ProposeDates`, with two offered days held. The design gains `answer_needed`, `expires_label` and `no_answer_label`. Files: `apps/api/database/seeders/DemoSeeder.php`, `docs/system-design.md`, `docs/system-design.html`. Tests first: `apps/api/tests/Feature/SeedTest.php`. Criteria: 1, 9.
8. **Mobile: the open proposal.** The reason and note first, then one to three dates. The "Move to …" button is disabled with "Pick a date first" until a date is picked. Then the deadline and the no-answer line. The proposal is checked every 15 seconds. The list shows the server's "Waiting for you". Files: `apps/mobile/src/api/types.ts`, `apps/mobile/src/api/client.ts`, `apps/mobile/src/app/visits/[id].tsx`, `apps/mobile/src/components/proposal-options.tsx` (new), `apps/mobile/src/components/visit-row.tsx`. Tests first: `apps/mobile/src/__tests__/proposal-test.tsx`, `apps/mobile/src/__tests__/visit-list-test.tsx`. Criteria: 1.
9. **Mobile: accept, the stitch and the failures.** Accept uses one key per intent, reused after no answer. While saving the button is disabled. On success the stitch draws between the old date and the new one, with `reducedFade` under reduced motion and the confirm haptic. A 409 with the visit shows "These dates are closed, so nothing moved" with the current visit. A server error says the visit still stands and offers to try again. Offline turns the changes off. Files: `apps/mobile/src/components/moved-stitch.tsx` (new), `apps/mobile/src/app/visits/[id].tsx`, `apps/mobile/src/theme/motion.ts`. Tests first: `apps/mobile/src/__tests__/proposal-test.tsx`, `apps/mobile/src/__tests__/motion-test.tsx`. Criteria: 2, 4, 7.
10. **Mobile: decline.** A sheet says what stays and what is not certain. Only its second tap declines. Then the visit shows "Looking for a pro" with `looking_for_pro`. Files: `apps/mobile/src/components/decline-sheet.tsx` (new), `apps/mobile/src/app/visits/[id].tsx`. Tests first: `apps/mobile/src/__tests__/decline-test.tsx`. Criteria: 3.
11. **API: wait for a running retry (PR C).** On PostgreSQL, a retry with the same key that arrives while the first request runs waits, then gets the same response, and nothing changes twice. The middleware already relies on the unique insert waiting; this step proves it with two processes and fixes it if it fails. Files: `apps/api/app/Http/Middleware/Idempotency.php`, `apps/api/tests/Race/IdempotencyRaceTest.php`. Tests first: the race test, seen failing with the waiting branch removed. Criteria: 6.
12. **Verify and ship.**
    - verify-api: real calls on a seeded server, the race tests on the local PostgreSQL, a curl for each 409.
    - verify-ui: Chrome, every UI state of the ticket and reduced motion in Jest.
    - review-pr for each PR, the gate, and the evidence in `docs/evidence/13/`.
    - Each PR stops for the owner's merge.

    Files: `docs/evidence/13/` (new). Tests first: none, this step runs the tests above. Criteria: 1, 2, 3, 4, 5, 6, 7, 8, 9.

## Files to touch
- `apps/api/database/migrations/*_create_reschedule_proposals_table.php` (new): proposals, with the partial unique index on pending and the `(status, expires_at)` index.
- `apps/api/database/migrations/*_create_proposal_options_table.php` (new): options, unique `(proposal_id, pro_day_id)`.
- `apps/api/app/Models/RescheduleProposal.php`, `ProposalOption.php` (new).
- `apps/api/app/Enums/ProposalStatus.php`, `RescheduleReason.php` (new); `BlockedReason.php`, `VisitAction.php`, `NoticeCode.php`: new cases.
- `apps/api/app/Features/RescheduleHandshake.php` (new).
- `apps/api/composer.json`, `apps/api/composer.lock`: the Pennant package, at the version Laravel 13 supports.
- `apps/api/app/Actions/ProposeDates.php`, `AcceptProposal.php`, `DeclineProposal.php` (new); `ShowVisit.php`, `ListVisits.php`: load the proposal.
- `apps/api/app/Visits/Deadline.php`, `ProDays.php` (new); `VisitActions.php`, `VisitNotice.php`.
- `apps/api/app/Http/Controllers/ProposalController.php`, `apps/api/app/Http/Requests/AcceptProposalRequest.php`, `apps/api/app/Http/Resources/ProposalResource.php`, `apps/api/app/Policies/ProposalPolicy.php`, `apps/api/app/Exceptions/ProposalClosed.php` (new).
- `apps/api/app/Http/Resources/VisitResource.php`, `apps/api/routes/api.php`.
- `apps/api/config/patchwell.php`: the proposal numbers of rules 6 to 9.
- `apps/api/database/seeders/DemoSeeder.php`: the visit with an open proposal.
- `apps/api/tests/Support/RaceCommand.php` (new): runs one Action in its own process for the race tests.
- `apps/mobile/src/api/types.ts`, `client.ts`: the proposal, accept, decline.
- `apps/mobile/src/app/visits/[id].tsx`, `apps/mobile/src/components/visit-row.tsx`.
- `apps/mobile/src/components/proposal-options.tsx`, `decline-sheet.tsx`, `moved-stitch.tsx` (new).
- `apps/mobile/src/theme/motion.ts`: the stitch's timing, if it needs its own.
- `docs/system-design.md`, `docs/system-design.html`: `answer_needed`, `expires_label`, `no_answer_label`.

## Tests to write
- `apps/api/tests/Unit/DeadlineTest.php`: the four rows of the deadline table in section 3, and the 2-hour floor (criterion 1).
- `apps/api/tests/Feature/Proposals/ProposeDatesTest.php`: holds each day, refuses a full day, one open proposal per visit, two per pro, writes `Reschedule Proposed` (criterion 9).
- `apps/api/tests/Feature/Visits/ShowVisitProposalTest.php`: the proposal's shape and labels, `proposal_open`, "Waiting for you" in the list, the pro sees no customer actions (criteria 1, 3).
- `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`:
  - the move in one transaction, with the version, the window, the counters, `last_move` and both events (criterion 2);
  - a closed or expired proposal gets 409 with the visit (criterion 4);
  - a failure rolls everything back (criterion 7);
  - the flag turned off still allows an answer (criterion 8);
  - idempotency replay, 400 and 422.
- `apps/api/tests/Feature/Proposals/DeclineProposalTest.php`:
  - the visit becomes `needs_pro` with its date kept, the counters, `looking_for_pro` and the event (criterion 3);
  - the 409 (criterion 4), the rollback (criterion 7) and the flag (criterion 8).
- `apps/api/tests/Race/ProposalRaceTest.php`: accept against decline, and accept against accept, on PostgreSQL (criterion 5).
- `apps/api/tests/Race/IdempotencyRaceTest.php`: a retry during the first request waits and replays, on PostgreSQL (criterion 6).
- `apps/api/tests/Feature/SeedTest.php`: the seeded open proposal and its held days (criterion 9).
- `apps/api/tests/Feature/SchemaTest.php`: the partial unique index and the options' unique pair (criteria 5, 9).
- `apps/mobile/src/__tests__/proposal-test.tsx`:
  - the order on screen, nothing picked, one picked, saving and saved (criteria 1, 2);
  - the 409 with the visit (criterion 4);
  - a server error and offline (criterion 7);
  - polling every 15 seconds.
- `apps/mobile/src/__tests__/decline-test.tsx`: two taps, what stays, then "Looking for a pro" (criterion 3).
- `apps/mobile/src/__tests__/motion-test.tsx`: the stitch and the decline sheet, with reduced motion on and off (criterion 2).
- `apps/mobile/src/__tests__/visit-list-test.tsx`: "Waiting for you" from the API (criterion 1).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 2, 3, 7, 8, 12 | `apps/api/tests/Feature/Visits/ShowVisitProposalTest.php`, `apps/api/tests/Unit/DeadlineTest.php`, `apps/mobile/src/__tests__/proposal-test.tsx`, `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 2 | 4, 9, 12 | `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`, `apps/mobile/src/__tests__/proposal-test.tsx`, `apps/mobile/src/__tests__/motion-test.tsx` |
| 3 | 3, 5, 10, 12 | `apps/api/tests/Feature/Proposals/DeclineProposalTest.php`, `apps/mobile/src/__tests__/decline-test.tsx` |
| 4 | 4, 5, 9, 12 | `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`, `apps/api/tests/Feature/Proposals/DeclineProposalTest.php`, `apps/mobile/src/__tests__/proposal-test.tsx` |
| 5 | 1, 6, 12 | `apps/api/tests/Race/ProposalRaceTest.php`, `apps/api/tests/Feature/SchemaTest.php` |
| 6 | 11, 12 | `apps/api/tests/Race/IdempotencyRaceTest.php` |
| 7 | 4, 5, 9, 12 | `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`, `apps/api/tests/Feature/Proposals/DeclineProposalTest.php`, `apps/mobile/src/__tests__/proposal-test.tsx` |
| 8 | 4, 5, 12 | `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`, `apps/api/tests/Feature/Proposals/DeclineProposalTest.php` |
| 9 | 2, 7, 12 | `apps/api/tests/Feature/Proposals/ProposeDatesTest.php`, `apps/api/tests/Feature/SeedTest.php` |

## Analytics events
- `Reschedule Proposed`: `visit_id`, `original_date`, `reason`, `options_count`, `hours_to_visit`. Written by `ProposeDates`, so in #13 only by the seed.
- `Reschedule Accepted`: `visit_id`, `new_date`, `minutes_to_answer`, `via: "buttons"`.
- `Reschedule Declined`: `visit_id`, `minutes_open`.
- `Visit Moved`: `visit_id`, `original_date`, `from`, `to`, `initiated_by: "customer"`, `inside_window`, `reason`, `via: "buttons"`.
- Each one carries `brand` from the acting user and is written in the same transaction as the change.

## Out of scope
- The pro's side: the proposal endpoint, move-options and withdraw (#17). `ProposeDates` is built and tested here, but only the seed calls it.
- Expiry, reminders and finding another pro (#18). The proposal's status never becomes `expired` in #13; a late answer gets 409.
- The assistant and change drafts (#16), notifications, and the customer's own date change (#15).
