# Plan for #17: The pro moves a visit or offers dates

Status: approved by the owner on 2026-12-18 ("Approved, four PRs"): API A, API B, app C, app D.

## Summary
The pro gets their side of the handshake on the endpoints that already exist. `move-options` lists the pro's days with room for 14 days, marked inside or outside the customer's window. `move` takes a `reason` and a `note` from the pro, applies at once inside the window, and answers 409 `approval_required` outside it. `POST /visits/{visit}/proposals` puts the existing `ProposeDates` Action behind an endpoint. A new `WithdrawProposal` Action releases the held days. `VisitActions` gains the three pro actions with their blocked reasons. A stored notification, written after commit, tells each side what the other did, and `GET /notifications` lists it. The app gets a "When can you come?" picker, "Dates sent", "I can make … after all", rows 3, 6, 9 and 11, and notices at the top of the list. Everything pro-facing stays behind a new `pro-move` flag, which is off until the last PR. The work ships as four PRs, split where the ticket says: the move inside the window, then the proposal, for the API and then for the app.

## Unknowns
- **Shape of `GET /notifications`.** The design names the endpoint and gives no shape. Assumption: `{ "data": [ { "id", "code", "title", "body", "visit_id", "created_at" } ], "meta": { "next_cursor" } }`, newest first, 20 per page, with the same cursor style as `GET /visits`. The server writes `title` and `body` when the notice is made. Codes:
  - `dates_offered` and `moved_by_pro` go to the customer;
  - `pro_kept_date` goes to the customer;
  - `customer_picked` and `customer_declined` go to the pro.

  There is no read state; marking notices read is out of scope. Added to section 7 in PR A.
- **How notices are stored.** Assumption: Laravel database notifications. A notice is queued with `afterCommit()` and written to the `notifications` table and to the log, as section 5 and the flow in section 8 describe. In tests it runs on the `sync` queue.
- **What `POST /visits/{visit}/proposals` answers.** The design says "201 with the proposal". Every other change and every 409 answers with the visit, and the app needs the visit to draw "Dates sent". Assumption: 201 with the visit, whose `proposal` is the new one. Changed in section 7 in PR B.
- **A flag for the pro's side.** `reschedule-handshake` decides `propose_dates`. Criterion 9 says moving inside the window still works with it off, so it cannot also hide the move inside the window. `main` deploys to the public demo, so the move cannot ship unflagged before the app. Assumption: a new Pennant flag `pro-move`, decided by the pro, as `customer-move` was in #15. Its config switch is `PATCHWELL_PRO_MOVE`. It is off in PRs A to C and turned on in PR D. While it is off, the pro gets no actions, and `move`, `move-options`, `proposals` and `withdraw` answer 403 `wrong_role` to a pro, which is #15's behavior. The customer's answers never check it. Added to section 13 in PR A.
- **Which days the pro's `move-options` lists.** Rules 2 and 6 apply. The list has the pro's days with room, from tomorrow in the property's zone up to 14 days after the visit's current date, never the visit's date, each with `inside_window`. This is the same range `ProposeDates` already checks. Days outside the window are listed only while `propose_dates` is allowed, so row 11 and the handshake off give only the inside days. When neither pro action is allowed, including while a proposal is open, the answer is 409 `visit_not_movable` with the visit.
- **A proposal with a day inside the window.** Rule 4 makes proposals for days outside the window. Assumption: `ProposeDates` refuses an inside day with 409 `option_unavailable`, so the API keeps the rule even if a client sends one.
- **The window after a pro's move.** Rule 1 makes the window a single day only when the customer picks. Assumption: a move inside the window keeps the window, so the new date is still inside it. `last_move` gains `inside_window`, which the server computes and the app reads for row 3.
- **`original_date` after a pro's move.** The design says it follows the visit until the pro's first attempt, and #15 left a note that this needs a lasting mark. Assumption: a nullable `visits.pro_tried_at` column, set by the pro's move and by `ProposeDates`. A customer's later move keeps `original_date` once it is set. Added to section 6.
- **Withdrawing.** Assumption: withdrawing needs the proposal pending and before its deadline, the same `openAt` guard accept and decline use. A late proposal waits for #18's expiry, so the pro cannot keep a visit the customer has already lost. The visit's version goes up, the held days are released, and the visit keeps its date and pro. Withdraw is a pro action, so it needs `pro-move`.
- **The pro's labels on a proposal.** `ProposalResource` is worded for the customer ("Dana can't make …"). Assumption: for the pro, the same keys carry the pro's words from the screens:
  - `title`: "Dates sent. Thursday, December 24 is still yours."
  - `expires_label`: "Morgan has until …"
  - `no_answer_label`: "With no answer, this visit goes to another pro."
  - a new `withdraw_label`: "I can make Thursday, December 24 after all".
- **Visit notice for row 9.** Assumption: a new notice code `pro_kept_date`. The customer reads "Dana can make it after all. Thursday, December 24 stands." The pro reads "You kept Thursday, December 24. The dates you offered are closed." It shows while the latest proposal is withdrawn and the visit is still on that proposal's missed date.
- **Reason labels in the app.** The API sends `reason.label` on proposals and `last_move`, but the picker needs the list before any proposal exists. Assumption: `move-options` answers with `meta.reasons`, the fixed list with its labels, so the app types none of them.

## Risks
- **A move and a proposal on the same visit at once.** Both go through the visit's version. Guard: the existing race in `tests/Race/MoveRaceTest.php` (customer's move against `ProposeDates`) runs again on PostgreSQL. New races cover the pro's withdraw against the customer's accept, and the pro's move inside the window against the customer's move. Each is seen failing with its guard removed.
- **Live demo on every merge.** Guard: `pro-move` is off in PRs A to C, so the deployed app gets no unknown action, notice code or `by: "pro"` move. `GET /notifications` is new and only reads. Notices from the customer's accept and decline are already written after PR A, and the deployed app ignores them until PR C, which lists them for both sides with the flag still off. The list only reads, so it is not behind the flag (decided in the review of PR C). Row 9's visit notice, `pro_kept_date`, waits for the visit's pro to have `pro-move` (the review of PR B found it crashed the app on `main` otherwise).
- **Notices sent for a change that rolled back.** Guard: every notice is dispatched with `afterCommit()` from inside the Action's transaction. A test rolls the change back after the notice was sent and finds nobody told, for the move, the offer and the withdraw (a 409 is thrown before `notify()`, so it cannot prove this).
- **Rules drifting between the button and the endpoint.** Guard: `MoveVisit`, `ProposeDates` and `WithdrawProposal` ask `VisitActions` whether their action is allowed, the same answer the visit screen draws, as #15 does for `change_date`.
- **The seed.** It calls `ProposeDates` with `pro-move` off. Guard: the flag is checked in the policy and in `VisitActions`, never inside the Actions, so the seed still works. `tests/Feature/SeedTest.php` runs with the flag on and with it off.
- **Size.** The ticket is the largest so far. Guard: four PRs, each with its own evidence and review. The app's visit screen is already about 530 lines, so the pro's rendering moves to `src/components/pro-visit.tsx`.
- **The app's closed notice union.** `noticeTone` maps `Notice['code']` exhaustively. Guard: PR C widens the union before any new code can reach the app.
- **The queue in local runs.** `.env.example` uses the `database` queue. Guard: `verify-api` runs `php artisan queue:work --stop-when-empty` after each change before it reads `GET /notifications`. The demo deploy already runs a worker.

## Steps
1. **API (PR A): the pro's actions and the flag.**
   - `VisitAction` gains `move_inside_window`, `propose_dates` and `withdraw_proposal`. `BlockedReason` gains `proposal_limit_reached`.
   - `VisitActions` decides the pro's rows:
     - rows 1, 2, 3, 4, 6 and 9: both actions until 12:00 on the visit day;
     - past that time: both blocked with `past_cutoff` and a label;
     - row 5: `withdraw_proposal`, with both others blocked with `proposal_open`;
     - row 11: `propose_dates` blocked with `proposal_limit_reached` ("You've offered dates twice for this visit. You can still move it inside Morgan's window.");
     - rows 12 and 13, and a late proposal: nothing.
   - `propose_dates` also needs `reschedule-handshake`. Every pro action needs `pro-move`, a new flag with its switch, and the policy's `move` ability opens to the pro under it.

   Files: `apps/api/app/Enums/VisitAction.php`, `apps/api/app/Enums/BlockedReason.php`, `apps/api/app/Visits/VisitActions.php`, `apps/api/app/Features/ProMove.php` (new), `apps/api/config/patchwell.php`, `apps/api/app/Policies/VisitPolicy.php`. Tests first: `apps/api/tests/Unit/VisitActionsTest.php`. Criteria: 1, 7, 9.
2. **API (PR A): the pro's `move-options`.**
   - `MoveOptions` branches on the viewer. The pro gets their days with room from tomorrow to 14 days after the visit's date, marked `inside_window`.
   - Outside days are listed only while `propose_dates` is allowed. Neither action allowed is 409 `visit_not_movable`.
   - The response gains `meta.reasons`.

   Files: `apps/api/app/Visits/MoveOptions.php`, `apps/api/app/Actions/ListMoveOptions.php`, `apps/api/app/Http/Controllers/MoveController.php`, `apps/api/app/Enums/RescheduleReason.php`. Tests first: `apps/api/tests/Feature/Visits/ProMoveOptionsTest.php` (new). Criteria: 1, 7, 9.
3. **API (PR A): the pro moves inside the window.**
   - `MoveVisitRequest` needs a `reason` from the fixed list when the user is a pro. `note` is at most 280 characters and is required for `other`, else 422 `validation_failed` with `errors`. A customer's request ignores both fields.
   - `MoveVisit` takes the pro's path in one transaction:
     - check `move_inside_window` through `VisitActions`;
     - a `pd_` day outside the window is 409 `approval_required` (new `ApprovalRequired` exception), and a `po_` id is 409 `option_unavailable`;
     - swap the days in id order;
     - bump the version, keep the window, set `last_move` to `{ by: "pro", reason, note, inside_window: true }`, set `pro_tried_at`, and leave `original_date` as it is;
     - write `Visit Moved` with `initiated_by: "pro"`, `inside_window: true`, `reason` and `via: "buttons"`;
     - send the customer a `moved_by_pro` notice after commit.
   - The customer's path keeps `original_date` once `pro_tried_at` is set. `VisitResource` adds `last_move.inside_window`.

   Files: `apps/api/app/Actions/MoveVisit.php`, `apps/api/app/Http/Requests/MoveVisitRequest.php`, `apps/api/app/Exceptions/ApprovalRequired.php` (new), `apps/api/app/Http/Resources/VisitResource.php`, `apps/api/database/migrations/2026_12_18_200001_add_pro_tried_at_to_visits_table.php` (new), `apps/api/app/Models/Visit.php`. Tests first: `apps/api/tests/Feature/Visits/ProMoveVisitTest.php` (new). Criteria: 2, 3, 4, 7, 9.
4. **API (PR A): notifications.**
   - The `notifications` table, from Laravel's migration.
   - `App\Notifications\VisitNotice`, queued with `afterCommit()`, through the `database` channel and a small `log` channel.
   - `GET /notifications`: own notices, newest first, a cursor, the `reads` limit, and a thin controller with an Action and a resource.
   - `AcceptProposal` and `DeclineProposal` notify the pro: `customer_picked` "Morgan picked Saturday, December 26" and `customer_declined` "Morgan chose another pro". A released pro still gets a 404 on the visit.

   Files: `apps/api/database/migrations/2026_12_18_200002_create_notifications_table.php` (new), `apps/api/app/Notifications/VisitNotice.php` (new), `apps/api/app/Notifications/LogChannel.php` (new), `apps/api/app/Enums/NotificationCode.php` (new), `apps/api/app/Actions/ListNotifications.php` (new), `apps/api/app/Http/Controllers/NotificationController.php` (new), `apps/api/app/Http/Resources/NotificationResource.php` (new), `apps/api/routes/api.php`, `apps/api/app/Actions/AcceptProposal.php`, `apps/api/app/Actions/DeclineProposal.php`. Tests first: `apps/api/tests/Feature/Notifications/NotificationsTest.php` (new). Criteria: 3, 10.
5. **API (PR A): design and seed.**
   - The design gets:
     - the notification shape, the `pro-move` flag, `pro_tried_at` and `last_move.inside_window`;
     - the pro's `move-options` and `move`;
     - the new codes `move_inside_window`, `propose_dates`, `withdraw_proposal`, `proposal_limit_reached`, `pro_kept_date` and the notification codes.
   - The seed adds a row-11 visit: in 10 days, a window of three days, with two withdrawn proposals by Dana.

   Files: `docs/system-design.md`, `docs/system-design.html`, `apps/api/database/seeders/DemoSeeder.php`. Tests first: `apps/api/tests/Feature/SeedTest.php`. Criteria: 7, 10.
6. **API (PR B): `POST /visits/{visit}/proposals`.**
   - `ProposeDatesRequest`: `option_ids` is one to three different `pd_` ids, `reason` comes from the list, and `note` is at most 280 characters and required for `other`, else 422.
   - A `propose` policy ability, `throttle:changes`, `Idempotency`, and a thin `ProposalController@store` that answers 201 with the visit.
   - `ProposeDates`:
     - checks `propose_dates` through `VisitActions`. An open proposal is 409 `proposal_already_open`, the limit is 409 `proposal_limit_reached`, and the flag off or past the cutoff is 409 `visit_not_movable`;
     - refuses a day inside the window with `option_unavailable`;
     - sets `pro_tried_at`;
     - sends the customer a `dates_offered` notice after commit.
   - `ProposalResource` writes the pro's labels and `withdraw_label` for the pro.

   Files: `apps/api/app/Http/Requests/ProposeDatesRequest.php` (new), `apps/api/app/Http/Controllers/ProposalController.php`, `apps/api/app/Actions/ProposeDates.php`, `apps/api/app/Policies/VisitPolicy.php`, `apps/api/app/Http/Resources/ProposalResource.php`, `apps/api/routes/api.php`. Tests first: `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php` (new), `apps/api/tests/Feature/Proposals/ProposeDatesTest.php`. Criteria: 2, 4, 5, 7, 9.
7. **API (PR B): the deadline at the endpoint.** The four rows of rule 7's table through `POST /proposals` at a frozen clock, with the property in `America/Mexico_City` and again in `America/New_York`, so the zone is the property's and not the server's. The unit test exists. Files: none new. Tests first: `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php`, `apps/api/tests/Unit/DeadlineTest.php`. Criteria: 5.
8. **API (PR B): `POST /proposals/{proposal}/withdraw`.**
   - The `withdraw` ability in `ProposalPolicy`: 404 for others, 403 `wrong_role` for the customer, and 403 for the pro while `pro-move` is off.
   - A `WithdrawProposal` Action in one transaction:
     - check `withdraw_proposal`;
     - run `UPDATE … WHERE status = 'pending'` within the deadline, else 409 `proposal_closed`;
     - bump the version and release the held days in id order;
     - write `Reschedule Withdrawn` with `visit_id` and `minutes_open`;
     - send the customer a `pro_kept_date` notice after commit.
   - `VisitNotice` gains the visit-screen notice `pro_kept_date` for both sides.

   Files: `apps/api/app/Actions/WithdrawProposal.php` (new), `apps/api/app/Policies/ProposalPolicy.php`, `apps/api/app/Http/Controllers/ProposalController.php`, `apps/api/app/Visits/VisitNotice.php`, `apps/api/app/Enums/NoticeCode.php`, `apps/api/routes/api.php`. Tests first: `apps/api/tests/Feature/Proposals/WithdrawProposalTest.php` (new). Criteria: 6, 7.
9. **API (PR B): races on PostgreSQL.**
   - The customer's move against `ProposeDates` exists and runs again.
   - New: the pro's withdraw against the customer's accept, where exactly one wins, the days stay correct, and one event is written.
   - New: the pro's move inside the window against the customer's move, where exactly one wins. Moved to PR A during its review, with the fix it needed (see `docs/evidence/17/review-a.md`).

   Files: `apps/api/tests/Race/WithdrawRaceTest.php` (new), `apps/api/tests/Race/MoveRaceTest.php`, `apps/api/tests/Support/RaceCommand.php`. Tests first: the races themselves, seen failing with the status guard and the version condition removed. Criteria: 8.
10. **Mobile (PR C): client, notices and the move inside the window.**
    - Types: `RescheduleReason`, `Notification`, the pro actions, and the new notice codes, with `noticeTone` covering them.
    - `api.moveVisit` takes `{ reason, note }`. New calls: `api.listNotifications(cursor)`, `api.proposeDates` and `api.withdrawProposal`. `ApiError` keeps the 422 `errors`.
    - A new route `visits/[id]/reschedule.tsx`, "When can you come?":
      - the "Inside Morgan's window" days, the reason chips and the note;
      - the bar "This moves right away. Morgan will see your reason." and the button "Move to …";
      - the button gating "Pick a date first", "Pick a reason first" and "Add a note first".
    - States: saving, no days with room, error, offline, and past the cutoff from a 409.
    - After the move, "Done. You moved it to …" and "Morgan was told why." with the stitch. The customer sees row 3 from `last_move.by === "pro"`.
    - The list shows the first page of notices at the top for both roles.
    - Haptics on pick, confirm and failure. Reduced motion uses `reducedFade`.

    Files: `apps/mobile/src/api/types.ts`, `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/errors.ts`, `apps/mobile/src/app/visits/[id]/reschedule.tsx` (new), `apps/mobile/src/components/reason-options.tsx` (new), `apps/mobile/src/components/pro-visit.tsx` (new), `apps/mobile/src/components/notice-list.tsx` (new), `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/theme/requests.ts`, `apps/mobile/src/testing/fake-api.ts`. Tests first: `apps/mobile/src/__tests__/pro-reschedule-test.tsx` (new), `apps/mobile/src/__tests__/pro-visit-test.tsx` (new), `apps/mobile/src/__tests__/visit-list-test.tsx`, `apps/mobile/src/__tests__/api-client-test.ts`. Criteria: 1, 2, 3, 10.
11. **Mobile (PR D): offering dates and withdrawing, flag on.**
    - The picker's "Other days" section. `ProposalOptions` gains a multi-select mode with `aria-pressed`, up to three days. An inside pick and outside picks clear each other.
    - The bar "Nothing moves yet. … is still yours until Morgan answers." and the button "Offer N dates" or "Offer …", which reads "Sending…" while saving.
    - "Dates sent", with the offered chips, the deadline, and "I can make … after all". The pro's visit polls every 15 seconds while the proposal is open.
    - 409s:
      - `proposal_closed` and `proposal_already_open` replace the visit;
      - `proposal_limit_reached` and `option_unavailable` replace the visit too, and mark the day "Taken".
    - Row 11: "I can't make …" stays, with the API's `proposal_limit_reached` label under it, and the picker shows only the inside days. This follows "Two offers used" on the screens board; the plan first said a greyed "Offer other dates", a button the picker design has no place for (changed in the review of PR D).
    - Row 6 for the pro: "Morgan picked …". Row 9 for both sides.
    - `PATCHWELL_PRO_MOVE` defaults to on.

    Files: `apps/mobile/src/app/visits/[id]/reschedule.tsx`, `apps/mobile/src/components/proposal-options.tsx`, `apps/mobile/src/components/pro-visit.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/testing/fake-api.ts`, `apps/api/config/patchwell.php`, `docs/system-design.md`. Tests first: `apps/mobile/src/__tests__/pro-reschedule-test.tsx`, `apps/mobile/src/__tests__/pro-visit-test.tsx`. Criteria: 4, 6, 7, 9, 10.
12. **Evidence, per PR.**
    - Every criterion as real calls against a seeded server, and the races on PostgreSQL.
    - Every UI state in the browser with screenshots, GIFs of the move and of offering and withdrawing, and reduced motion once.
    - The timeline.

    Files: `docs/evidence/17/api.md`, `docs/evidence/17/ui.md`, `docs/evidence/17/timeline.md`, `docs/STATUS.md`. Criteria: all.

## Files to touch
- `apps/api/app/Visits/VisitActions.php`, `apps/api/app/Enums/VisitAction.php`, `apps/api/app/Enums/BlockedReason.php`: the pro's rows.
- `apps/api/app/Features/ProMove.php` (new), `apps/api/config/patchwell.php`: the flag and its switch.
- `apps/api/app/Visits/MoveOptions.php`, `apps/api/app/Actions/ListMoveOptions.php`, `apps/api/app/Http/Controllers/MoveController.php`: the pro's days and `meta.reasons`.
- `apps/api/app/Actions/MoveVisit.php`, `apps/api/app/Http/Requests/MoveVisitRequest.php`, `apps/api/app/Exceptions/ApprovalRequired.php` (new): the move inside the window.
- `apps/api/database/migrations/2026_12_18_200001_add_pro_tried_at_to_visits_table.php` (new), `apps/api/app/Models/Visit.php`: the lasting mark of the pro's attempt.
- `apps/api/app/Notifications/VisitNotice.php` (new), `apps/api/app/Notifications/LogChannel.php` (new), `apps/api/app/Enums/NotificationCode.php` (new), `apps/api/database/migrations/2026_12_18_200002_create_notifications_table.php` (new): stored notices.
- `apps/api/app/Actions/ListNotifications.php` (new), `apps/api/app/Http/Controllers/NotificationController.php` (new), `apps/api/app/Http/Resources/NotificationResource.php` (new): `GET /notifications`.
- `apps/api/app/Actions/ProposeDates.php`, `apps/api/app/Http/Requests/ProposeDatesRequest.php` (new), `apps/api/app/Http/Controllers/ProposalController.php`: the proposals endpoint.
- `apps/api/app/Actions/WithdrawProposal.php` (new), `apps/api/app/Policies/ProposalPolicy.php`, `apps/api/app/Policies/VisitPolicy.php`: withdraw and the pro's abilities.
- `apps/api/app/Actions/AcceptProposal.php`, `apps/api/app/Actions/DeclineProposal.php`: notify the pro.
- `apps/api/app/Http/Resources/VisitResource.php`, `apps/api/app/Http/Resources/ProposalResource.php`, `apps/api/app/Visits/VisitNotice.php`, `apps/api/app/Enums/NoticeCode.php`: what the pro and the customer read.
- `apps/api/routes/api.php`, `apps/api/database/seeders/DemoSeeder.php`.
- `apps/api/tests/Support/RaceCommand.php`, `apps/api/tests/Support/ProposalScene.php`: race and scene helpers.
- `apps/mobile/src/api/types.ts`, `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/errors.ts`: the contract.
- `apps/mobile/src/app/visits/[id]/reschedule.tsx` (new), `apps/mobile/src/components/reason-options.tsx` (new), `apps/mobile/src/components/pro-visit.tsx` (new), `apps/mobile/src/components/notice-list.tsx` (new), `apps/mobile/src/components/proposal-options.tsx`, `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/theme/requests.ts`, `apps/mobile/src/testing/fake-api.ts`.
- `docs/system-design.md`, `docs/system-design.html`, `docs/STATUS.md` (stale: it still says #13 is in progress), `docs/agent-log.md` if anything goes wrong.

## Tests to write
- `apps/api/tests/Unit/VisitActionsTest.php`: the pro's actions for each row, `past_cutoff` at 12:00 in the property's zone, `proposal_open`, `proposal_limit_reached` with withdrawn proposals counted, the handshake off keeping the move, and `pro-move` off listing nothing (criteria 1, 7, 9).
- `apps/api/tests/Feature/Visits/ProMoveOptionsTest.php`: the days with room up to 14 days, `inside_window`, full days left out, only inside days in row 11 and with the handshake off, `meta.reasons`, 409 `visit_not_movable` past the cutoff and with a proposal open, and 403 for the pro with `pro-move` off (criteria 1, 7, 9).
- `apps/api/tests/Feature/Visits/ProMoveVisitTest.php`, covering criteria 2, 3, 4, 7 and 9:
  - a move inside the window applies at once: the window is kept, `last_move` has `by: "pro"`, the reason, the note and `inside_window`, the counters, the version and `original_date` are right, `Visit Moved` has its properties, and the customer gets a `moved_by_pro` notice;
  - a day outside the window is 409 `approval_required` and nothing changes;
  - a note over 280 characters, or `other` with no note, is 422 with `errors`;
  - a missing reason is 422;
  - it still works in row 11 and with the handshake off;
  - a customer's move after a pro's move keeps `original_date`;
  - the missing key and the replay.
- `apps/api/tests/Feature/Notifications/NotificationsTest.php`: own notices only, newest first, the cursor, 401, a 409 writes none, `customer_picked` and `customer_declined` reach the pro, and the released pro gets a 404 on the visit (criteria 3, 10).
- `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php`, covering criteria 2, 4, 5, 7 and 9:
  - 201 with the visit, the days held, the proposal with its deadline, the pro's labels, `Reschedule Proposed` and the `dates_offered` notice;
  - each of the four rows of rule 7 in two zones;
  - 409 for `proposal_already_open`, for `proposal_limit_reached` with withdrawn proposals counted, for `option_unavailable` on an inside or full day, and for `visit_not_movable` with the handshake off or past the cutoff;
  - 422 for zero or four ids, a repeated id, and the note rules;
  - 403 for the customer, 404 for others, and the key rules.
- `apps/api/tests/Feature/Proposals/WithdrawProposalTest.php`: the withdraw releases the held days, the version goes up, and the date and pro stay. `Reschedule Withdrawn` is written, the customer sees `pro_kept_date`, and the pro sees their own label. A closed or late proposal is 409 `proposal_closed`. The customer gets 403 and others 404. After it, `propose_dates` is allowed again until the second proposal (criteria 6, 7).
- `apps/api/tests/Race/WithdrawRaceTest.php`, `apps/api/tests/Race/MoveRaceTest.php`: withdraw against accept, the pro's move against the customer's move, and the customer's move against a proposal, on PostgreSQL (criterion 8).
- `apps/api/tests/Feature/SeedTest.php`: the row-11 visit is seeded, and the seed works with `pro-move` off (criterion 7).
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx`, covering criteria 1, 2, 3, 4, 7 and 9:
  - the inside and outside split, and the pick rules;
  - the reason and note gating, and the field error from a 422;
  - the move and proposal bodies, each with one key and the same key after a lost answer;
  - every 409;
  - no days with room, offline, error, haptics and reduced motion.
- `apps/mobile/src/__tests__/pro-visit-test.tsx`: "I can't make …" from the actions, "Dates sent", withdraw with its key and a 409, row 11's limit label, row 6 for the pro, and rows 3 and 9 for both sides (criteria 3, 4, 6, 7, 10).
- `apps/mobile/src/__tests__/visit-list-test.tsx`: notices at the top, newest first, empty and failed states (criterion 10).
- `apps/mobile/src/__tests__/api-client-test.ts`: the new calls send the right path, body and key (criteria 2, 4, 6).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 2, 10 | `apps/api/tests/Unit/VisitActionsTest.php`, `apps/api/tests/Feature/Visits/ProMoveOptionsTest.php`, `apps/mobile/src/__tests__/pro-reschedule-test.tsx` |
| 2 | 3, 6, 10 | `apps/api/tests/Feature/Visits/ProMoveVisitTest.php`, `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php`, `apps/mobile/src/__tests__/pro-reschedule-test.tsx` |
| 3 | 3, 4, 10 | `apps/api/tests/Feature/Visits/ProMoveVisitTest.php`, `apps/api/tests/Feature/Notifications/NotificationsTest.php`, `apps/mobile/src/__tests__/pro-visit-test.tsx` |
| 4 | 3, 6, 11 | `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php`, `apps/api/tests/Feature/Visits/ProMoveVisitTest.php`, `apps/mobile/src/__tests__/pro-reschedule-test.tsx` |
| 5 | 6, 7 | `apps/api/tests/Unit/DeadlineTest.php`, `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php` |
| 6 | 8, 11 | `apps/api/tests/Feature/Proposals/WithdrawProposalTest.php`, `apps/mobile/src/__tests__/pro-visit-test.tsx` |
| 7 | 1, 2, 5, 6, 8, 11 | `apps/api/tests/Unit/VisitActionsTest.php`, `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php`, `apps/api/tests/Feature/Visits/ProMoveVisitTest.php`, `apps/mobile/src/__tests__/pro-visit-test.tsx` |
| 8 | 9 | `apps/api/tests/Race/MoveRaceTest.php`, `apps/api/tests/Race/WithdrawRaceTest.php` |
| 9 | 1, 2, 6, 11 | `apps/api/tests/Unit/VisitActionsTest.php`, `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php`, `apps/api/tests/Feature/Visits/ProMoveVisitTest.php` |
| 10 | 4, 5, 10, 11 | `apps/api/tests/Feature/Notifications/NotificationsTest.php`, `apps/mobile/src/__tests__/visit-list-test.tsx`, `apps/mobile/src/__tests__/pro-visit-test.tsx` |

## Analytics events
- `Visit Moved` (PR A): `visit_id`, `original_date`, `from`, `to`, `initiated_by: "pro"`, `inside_window: true`, `reason`, `via: "buttons"`, and `brand`, in the move's transaction.
- `Reschedule Proposed` (PR B, already written by `ProposeDates`): `visit_id`, `original_date`, `reason`, `options_count`, `hours_to_visit`, and `brand`.
- `Reschedule Withdrawn` (PR B): `visit_id`, `minutes_open`, and `brand`, in the withdraw's transaction.

## Out of scope
- Pros publishing their days (seeded). Pro scoring.
- Push, SMS and email. Notices are stored, logged and shown in the app.
- Marking notices read, and a notices screen of its own: the list shows the first page.
- Expiring proposals and the reminder (#18), and the notices for them.
- A pro releasing a visit with no dates to offer (section 15).
- The metric's SQL, which goes in #18, the initiative's last ticket.

## PRs
1. **PR A, API: the move inside the window and notices**, steps 1 to 5. "Part of #17". `pro-move` ships off.
2. **PR B, API: offering dates and withdrawing**, steps 6 to 9. "Part of #17".
3. **PR C, app: the move inside the window and notices**, step 10. "Part of #17".
4. **PR D, app: offering dates and withdrawing**, step 11. It turns `pro-move` on and closes #17.

Each PR carries its part of step 12. Merge order: A, B, C, D.
