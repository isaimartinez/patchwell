# Plan for #18: Unanswered proposals expire

Status: approved by the owner on 2026-12-18 ("Approved"): PRs A, B and C. Waiting for #17's API PRs to reach `main`.

Built on #17's API branches, `feat/17-pro-move-api` and `feat/17-pro-proposals-api`, which are not merged yet. Implementation starts only after the owner approves this plan **and** #17's API PRs are merged into `main`.

## Summary
A scheduled command runs every minute under the scheduler the deploy already runs (`schedule:work`). It reminds the customer once, halfway to the deadline, and expires every proposal past its deadline. Any request that touches a visit does the same expiry first and commits it before it answers. Expiring follows row 8: the held days and the pro's original day are released, the pro is removed, and the visit becomes `needs_pro` with its date kept. Both sides are told through #17's stored notices. A demo command gives a `needs_pro` visit to another seeded pro of the same brand (row 10). A daily command compares each `pro_days.booked` with the real count of visits and holds. The initiative's metric and guardrail SQL come last, run on a seeded history. Everything new stays behind one new switch, off until the last PR. The work ships as three PRs: expiry, then assigning and the check, then the app and the metric.

## Unknowns
- **The switch.** The scheduler acts for nobody in particular, so a Pennant flag per user does not fit. Assumption: a config switch, `patchwell.flags.proposal_expiry` from `PATCHWELL_PROPOSAL_EXPIRY`, off in PRs A and B and turned on in PR C. While it is off:
  - the command does nothing;
  - requests expire nothing;
  - the row 10 notice is not written.

  That matches `main` today, where a late proposal blocks the visit (`VisitActions`, "A late proposal"). Added to section 13.
- **Who an event with no actor belongs to.** `Reschedule Expired` has no user who acted. `analytics_events.user_id` is already nullable. Assumption: a new `Analytics::recordForBrand($name, $brand, $properties)` writes it with no user and the visit's brand. `Visit Assigned` belongs to the pro who took the visit.
- **The reminder.**
  - Halfway is `created_at + (expires_at - created_at) / 2`.
  - The reminder is sent once to a proposal that is pending, past halfway, before its deadline, and not reminded yet. The guard is a conditional `UPDATE ... SET reminded_at = now WHERE reminded_at IS NULL AND status = 'pending'`.
  - A proposal that is already late gets no reminder, only the expiry.
  - Section 12 lists no reminder event. Assumption: none is added, and `reminded_at` keeps the record.
- **The notices and their words.** #17's `NotificationCode` gains:
  - `answer_reminder` to the customer, with the dates: "Dana is waiting for your answer" and "Pick Saturday, December 26 or Monday, December 28 by Tuesday, December 22, 3:00 pm."
  - `time_ran_out` to the customer: "Time to answer ran out" and "Thursday, December 24 stays booked. We’re looking for another pro."
  - `no_answer` to the released pro, as the screens write it: "No answer from Morgan in time" and "Thursday, December 24’s visit left your list, and the day is free again."
  - `pro_assigned` to the customer: "Kai took your visit" and "Thursday, December 24 stays the same."
- **Row 8 on the visit screen.** Assumption: it reuses the `looking_for_pro` visit notice with the screens' words for an expiry: "Time to answer ran out, so we’re looking for another pro. Thursday, December 24 stays booked." The app already draws `looking_for_pro` as a sentence, so the deployed app shows row 8 without a change.
- **Row 10 on the visit screen.** Assumption: a new visit notice `pro_assigned`, "Kai took your visit. The date is the same." No new column is needed. It is worked out like row 9 in #17: the visit is `scheduled`, its latest proposal is declined or expired, the visit's pro is not that proposal's pro, and the date is still the proposal's missed date. The new pro sees row 1 and no notice. It needs the app's PR C, so it is written only with the switch on.
- **Which requests expire first.** Assumption: a route middleware, `ExpireLateProposal`, on every route with a `{visit}`, `{proposal}` or `{draft}`, placed before `can:` and `Idempotency` in the middleware priority list.
  - It acts only when the requester is the visit's customer or current pro, so nobody else causes a write.
  - It expires in a transaction of its own, which commits before the request goes on.
  - It reloads the bound model, so the policy then sees the fresh visit, and a released pro gets 404.
  - `GET /visits` expires the requester's late proposals in `ListVisits` before it lists, so the visit leaves the pro's list.
- **The demo command.** Assumption: `php artisan patchwell:assign-pro {visit} {--pro=}`, where `--pro` is a seeded pro's email.
  - Without `--pro`, it picks the brand's first seeded pro, other than the released one, with room on the date.
  - It refuses with a message and exit code 1: a visit that is not `needs_pro`, a pro of another brand, the pro of the latest proposal, a pro with no room or no day on that date, and a date that has passed.
  - An `AssignPro` Action does the work in one transaction:
    - take a place on the new pro's day with #17's conditional `hold`;
    - `UPDATE visits ... WHERE version = ? AND status = 'needs_pro'`, which sets the pro and `scheduled` and keeps the date;
    - write `Visit Assigned`;
    - send the customer the `pro_assigned` notice after commit.
- **The daily check.** Assumption: `php artisan patchwell:check-booked`, daily at 08:30 UTC, before the 09:00 reset.
  - The real count of a day is its pro's `scheduled` visits on that date, plus the options of its `pending` proposals. Late ones count too, since they hold until they expire.
  - Each difference goes to the output and to the log as a warning (CloudWatch in the deploy). Any difference gives exit code 1. It never fixes a counter.
  - The seed's day 9 is full today with visits that are not seeded, which the check would report every day. Assumption: the seed adds three real visits for a second customer on that day.
- **The metric's split.** Section 2 counts each visit once and shows the result split in two. Assumption: a visit goes in the half of its first attempt: a pro's move inside the window (`Visit Moved` with `initiated_by: "pro"`), or a proposal (`Reschedule Proposed`). Then the halves add up to the total. The original date is the `original_date` of that first event. A visit is completed in time when its `Visit Completed` has `completed_date <= original_date + 7`. Visits whose original date is less than 7 days before `:today` are left out.
- **The guardrail.** Assumption: it is counted per proposal.
  - A proposal is confirmed by its `Reschedule Accepted`, or by the first `Visit Assigned` after its `Reschedule Declined` or `Reschedule Expired`.
  - Withdrawn proposals are left out, since the pro kept the date.
  - The rest are unresolved.
  - It reports the median hours to a confirmed date and the unresolved share, by brand.
- **The SQL dialect.** The metric needs date arithmetic and a median, and SQLite has no `percentile_cont`. The live demo and production run PostgreSQL. Assumption: `docs/metrics/reschedule-handshake.sql` is written for PostgreSQL, and its test runs where the race tests run, on PostgreSQL. The PR shows its results on the seed.
- **Seeded history for the metric.** Assumption: each brand gets a second customer (Patchwell: Riley, Quillmoor: Sasha) with past visits and backdated events, written with the models, as `usedBothProposals` does in #17. They cover a move inside the window completed in time, one cancelled, an accepted proposal completed in time, an expired proposal taken by the spare pro and completed, and a declined proposal never taken. That customer also holds the three day-9 visits.

## Risks
- **Accept and expire at once.** Both close the proposal with `UPDATE ... WHERE status = 'pending'`. Accept adds `expires_at > now` and expire adds `expires_at <= now`. Guard: a race test on PostgreSQL with clocks a second apart, so both see their condition true. Only the status guard then decides. It is seen failing with that guard removed.
- **The expiry rolling back with the request.** If it ran inside the Idempotency transaction, a 409 would undo it. Guard: the middleware commits it before `Idempotency` runs. A test accepts a late proposal, gets 409 `proposal_closed`, and still finds the visit `needs_pro`.
- **Middleware order.** Laravel sorts route middleware by priority, so a listed order may not hold. Guard: `ExpireLateProposal` is added to the priority list in `bootstrap/app.php`. A test shows the released pro gets 404 on the first request after the deadline.
- **The scheduler running twice, or late.** Guard: every write is conditional, so a second run does nothing (section 11). A test runs the command twice. The deploy workflow checks that `schedule:list` shows `patchwell:proposal-deadlines` and `patchwell:check-booked`, as it does for the reset.
- **Live demo on every merge.** Guard: the switch is off in PRs A and B, so a merged A or B changes nothing live. In PR C, the deployed app has every new notice code before the switch turns on. Row 8 uses a notice code the app already knows.
- **The seeded proposal on the live demo.** The reset at 09:00 UTC creates it with a 24-hour deadline. Once the switch is on, the customer is reminded around 21:00 UTC, and it expires near the next reset. That is the intended demo. The README says so in PR C.
- **Counters.** Expiry releases up to four days. Guard: `ProDays::release` in id order, which already fails on a counter at zero, and the daily check.
- **Size.** Guard: three PRs, each under about 400 changed lines without tests.

## Steps
1. **API (PR A): the switch and the expiry.**
   - The `proposal_expiry` switch.
   - `RescheduleProposal::scopeLateAt($now)`: pending, with `expires_at <= now`.
   - An `ExpireProposal` Action in one transaction:
     - re-read the proposal and do nothing if it is no longer pending and late;
     - `UPDATE ... WHERE status = 'pending' AND expires_at <= now` to `expired`, with `closed_at`, and do nothing when no row changed;
     - bump the visit's version with `needs_pro` and no pro, else `VisitChanged`;
     - release the visit's day and the held days in id order;
     - write `Reschedule Expired`;
     - after commit, send `time_ran_out` to the customer and `no_answer` to the pro.
   - `VisitNotice` gives `looking_for_pro` the expiry's words for row 8.

   Files: `apps/api/config/patchwell.php`, `apps/api/app/Models/RescheduleProposal.php`, `apps/api/app/Actions/ExpireProposal.php` (new), `apps/api/app/Analytics/Analytics.php`, `apps/api/app/Notifications/VisitNotice.php`, `apps/api/app/Enums/NotificationCode.php`, `apps/api/app/Visits/VisitNotice.php`. Tests first: `apps/api/tests/Feature/Proposals/ExpireProposalTest.php` (new). Criteria: 2, 4.
2. **API (PR A): the reminder and the command every minute.**
   - A `RemindProposal` Action: the conditional `reminded_at` update and the `answer_reminder` notice after commit.
   - `patchwell:proposal-deadlines` reminds the proposals past halfway and expires the late ones, each in its own transaction. One failure is logged and does not stop the rest.
   - Scheduled `everyMinute()` in `routes/console.php`, while the switch is on.
   - The deploy workflow's scheduler step also greps for the new command.

   Files: `apps/api/app/Actions/RemindProposal.php` (new), `apps/api/app/Console/Commands/ProposalDeadlines.php` (new), `apps/api/routes/console.php`, `.github/workflows/deploy.yml`. Tests first: `apps/api/tests/Feature/Proposals/ProposalDeadlinesTest.php` (new). Criteria: 1, 2.
3. **API (PR A): expire before answering.**
   - `ExpireLateProposal` middleware on every route with a `{visit}`, `{proposal}` or `{draft}`, ahead of `can:` and `Idempotency` in the priority list.
   - `ListVisits` expires the requester's late proposals first.
   - `VisitActions` keeps its "late proposal" branches. With the switch on, a request never reaches them, since the middleware expires first. With it off, they keep today's behavior. Their comments drop "until #18".

   Files: `apps/api/app/Http/Middleware/ExpireLateProposal.php` (new), `apps/api/bootstrap/app.php`, `apps/api/routes/api.php`, `apps/api/app/Actions/ListVisits.php`, `apps/api/app/Visits/VisitActions.php`. Tests first: `apps/api/tests/Feature/Proposals/ExpireOnRequestTest.php` (new). Criteria: 2, 4, 6.
4. **API (PR A): accept against expire on PostgreSQL.**
   - A `race:expire` command.
   - `race:answer` and `race:expire` take `--now`, so each process freezes its own clock: accept one second before the deadline, expire one second after it.
   - Exactly one wins. The loser gets `proposal_closed` or does nothing. The days add up, and one closing event is written.

   Files: `apps/api/tests/Support/RaceExpireCommand.php` (new), `apps/api/tests/Support/RaceCommand.php`, `apps/api/tests/Race/ExpireRaceTest.php` (new). Tests first: the race itself, seen failing with the status guard removed. Criteria: 3.
5. **API (PR A): design.** Section 6 gets the middleware. Section 7 gets the four notification codes and the row 8 label. Section 13 gets the switch. `docs/deploy.md` names the command. Files: `docs/system-design.md`, `docs/system-design.html`, `docs/deploy.md`. Criteria: 1, 2.
6. **API (PR B): another pro takes the visit.**
   - The `AssignPro` Action and the `patchwell:assign-pro` command, as in Unknowns.
   - The row 10 visit notice `pro_assigned`, with the switch on.

   Files: `apps/api/app/Actions/AssignPro.php` (new), `apps/api/app/Console/Commands/AssignPro.php` (new), `apps/api/app/Enums/NoticeCode.php`, `apps/api/app/Visits/VisitNotice.php`, `apps/api/app/Notifications/VisitNotice.php`, `apps/api/app/Enums/NotificationCode.php`. Tests first: `apps/api/tests/Feature/Visits/AssignProTest.php` (new). Criteria: 5.
7. **API (PR B): the daily check.**
   - `patchwell:check-booked`, as in Unknowns, scheduled `dailyAt('08:30')`.
   - The deploy workflow greps for it too.
   - The seed's day 9 gets three real visits for the second customer.

   Files: `apps/api/app/Console/Commands/CheckBooked.php` (new), `apps/api/routes/console.php`, `apps/api/database/seeders/DemoSeeder.php`, `.github/workflows/deploy.yml`. Tests first: `apps/api/tests/Feature/CheckBookedTest.php` (new), `apps/api/tests/Feature/SeedTest.php`. Criteria: 7.
8. **Mobile (PR C): rows 8 and 10, and the new notices.**
   - `Notice['code']` gains `pro_assigned`, with an `ok` tone, drawn as a sentence.
   - `Notification['code']` gains the four new codes. `NoticeList` already draws any title and body.
   - The fake API serves rows 8 and 10 and the pro's `no_answer` notice.
   - The pro's list no longer shows the released visit, since the API leaves it out.
   - Motion: the existing `Enter` and `reducedFade`, with no new animation. A row arriving from a poll is no tap, so no haptic.

   Files: `apps/mobile/src/api/types.ts`, `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/testing/fake-api.ts`. Tests first: `apps/mobile/src/__tests__/visit-screen-test.tsx`, `apps/mobile/src/__tests__/visit-list-test.tsx`. Criteria: 4, 5.
9. **API (PR C): the switch on, and the metric.**
   - `PATCHWELL_PROPOSAL_EXPIRY` defaults to on.
   - The seed's history customer per brand, with backdated events, including `Visit Completed`.
   - `docs/metrics/reschedule-handshake.sql`: the metric, split in two, and the guardrail, with `:today`, `:from` and `:to`.
   - A test runs both queries on the seed on PostgreSQL and checks the numbers.
   - The README's demo notes and `docs/STATUS.md` say what changed.

   Files: `apps/api/config/patchwell.php`, `apps/api/database/seeders/DemoSeeder.php`, `docs/metrics/reschedule-handshake.sql` (new), `apps/api/tests/Race/HandshakeMetricTest.php` (new), `README.md`, `docs/STATUS.md`, `docs/system-design.md`. Tests first: `apps/api/tests/Race/HandshakeMetricTest.php`, `apps/api/tests/Feature/SeedTest.php`. Criteria: 8.
10. **Evidence, per PR.**
    - Every criterion as real calls and commands against a seeded server, with the clock moved by `travel` in tests and by a short deadline in the real run.
    - The race and the metric on PostgreSQL.
    - Rows 8 and 10 and the pro's notice in the browser with screenshots, and reduced motion once.
    - The timeline.

    Files: `docs/evidence/18/api-a.md`, `docs/evidence/18/api-b.md`, `docs/evidence/18/ui.md`, `docs/evidence/18/metric.md`, `docs/evidence/18/timeline.md`. Criteria: all.

## Files to touch
- `apps/api/config/patchwell.php`: the `proposal_expiry` switch.
- `apps/api/app/Actions/ExpireProposal.php` (new), `apps/api/app/Actions/RemindProposal.php` (new), `apps/api/app/Actions/AssignPro.php` (new): the three changes, each in one transaction.
- `apps/api/app/Console/Commands/ProposalDeadlines.php` (new), `apps/api/app/Console/Commands/AssignPro.php` (new), `apps/api/app/Console/Commands/CheckBooked.php` (new), `apps/api/routes/console.php`: the scheduled and demo commands.
- `apps/api/app/Http/Middleware/ExpireLateProposal.php` (new), `apps/api/bootstrap/app.php`, `apps/api/routes/api.php`, `apps/api/app/Actions/ListVisits.php`: expiry before answering.
- `apps/api/app/Models/RescheduleProposal.php`, `apps/api/app/Analytics/Analytics.php`, `apps/api/app/Visits/VisitActions.php`: the late scope, events with no actor, and the "waiting for #18" branches.
- `apps/api/app/Notifications/VisitNotice.php`, `apps/api/app/Enums/NotificationCode.php`, `apps/api/app/Visits/VisitNotice.php`, `apps/api/app/Enums/NoticeCode.php`: what each side reads.
- `apps/api/database/seeders/DemoSeeder.php`: real day-9 visits and the metric's history.
- `apps/api/tests/Support/RaceExpireCommand.php` (new), `apps/api/tests/Support/RaceCommand.php`: race helpers.
- `apps/mobile/src/api/types.ts`, `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/testing/fake-api.ts`: rows 8 and 10 and the codes.
- `docs/metrics/reschedule-handshake.sql` (new): the metric and the guardrail.
- `.github/workflows/deploy.yml`: the scheduler lists the new commands.
- `docs/system-design.md`, `docs/system-design.html`, `docs/deploy.md`, `README.md`, `docs/STATUS.md`, `docs/agent-log.md` if anything goes wrong.

## Tests to write
- `apps/api/tests/Feature/Proposals/ExpireProposalTest.php`, covering criteria 2 and 4:
  - a late proposal becomes `expired` with `closed_at`, and the visit is `needs_pro` with no pro, the same date and its version up;
  - the held days and the pro's day each go down by one;
  - `Reschedule Expired` is written with `visit_id`, `minutes_open` and the brand;
  - `time_ran_out` reaches the customer and `no_answer` the pro;
  - a proposal not yet late, or already closed, changes nothing;
  - a forced failure writes no event and no notice.
- `apps/api/tests/Feature/Proposals/ProposalDeadlinesTest.php`, covering criteria 1 and 2:
  - at halfway one `answer_reminder` with the dates, and a second run sends none;
  - before halfway, none;
  - a late proposal is expired and not reminded;
  - a second run changes nothing;
  - one failing proposal does not stop the others;
  - with the switch off, nothing happens;
  - `schedule:list` shows the command every minute.
- `apps/api/tests/Feature/Proposals/ExpireOnRequestTest.php`, covering criteria 2, 4 and 6, with the scheduler never run:
  - `GET /visits/{visit}` as the customer shows row 8 and the expired proposal;
  - the pro gets 404, and `GET /visits` leaves the visit out of the pro's list;
  - the pro reads `no_answer` in `GET /notifications`;
  - an accept after the deadline is 409 `proposal_closed`, and the expiry stays;
  - a stranger's request changes nothing;
  - with the switch off, nothing expires.
- `apps/api/tests/Race/ExpireRaceTest.php`: accept against expire on PostgreSQL. Exactly one wins, the loser gets `proposal_closed` or does nothing, and the counters and events are right (criterion 3).
- `apps/api/tests/Feature/Visits/AssignProTest.php`, covering criterion 5:
  - the spare pro takes a `needs_pro` visit: `scheduled`, the same date, a place on the new pro's day, and the version up;
  - `Visit Assigned` is written and `pro_assigned` reaches the customer;
  - the customer's visit shows the new pro and row 10;
  - the new pro sees row 1;
  - each refusal case;
  - a second run changes nothing.
- `apps/api/tests/Feature/CheckBookedTest.php`: a clean seed reports nothing and exits 0. A changed counter, a lost hold and an extra visit are each reported, with exit code 1. It is scheduled daily (criterion 7).
- `apps/api/tests/Feature/SeedTest.php`: day 9 is full with real visits, the history customer exists for both brands, and the check is clean after seeding (criteria 7, 8).
- `apps/api/tests/Race/HandshakeMetricTest.php`: on PostgreSQL, the metric's two halves and total, and the guardrail's median and unresolved share, each match the seeded history. Visits less than 7 days old are left out (criterion 8).
- `apps/mobile/src/__tests__/visit-screen-test.tsx`: row 8 shows the API's sentence, the kept date and "You don’t have to do anything". Row 10 shows the new pro and the sentence. Both with reduced motion (criteria 4, 5).
- `apps/mobile/src/__tests__/visit-list-test.tsx`: the pro's `no_answer` notice and the customer's `answer_reminder` notice at the top, and the `pro_assigned` tag (criteria 1, 4, 5).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 2, 5 | `apps/api/tests/Feature/Proposals/ProposalDeadlinesTest.php`, `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 2 | 1, 2, 3, 5 | `apps/api/tests/Feature/Proposals/ExpireProposalTest.php`, `apps/api/tests/Feature/Proposals/ProposalDeadlinesTest.php`, `apps/api/tests/Feature/Proposals/ExpireOnRequestTest.php` |
| 3 | 4 | `apps/api/tests/Race/ExpireRaceTest.php` |
| 4 | 1, 3, 8 | `apps/api/tests/Feature/Proposals/ExpireOnRequestTest.php`, `apps/api/tests/Feature/Proposals/ExpireProposalTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx`, `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 5 | 6, 8 | `apps/api/tests/Feature/Visits/AssignProTest.php`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 6 | 3 | `apps/api/tests/Feature/Proposals/ExpireOnRequestTest.php` |
| 7 | 7 | `apps/api/tests/Feature/CheckBookedTest.php`, `apps/api/tests/Feature/SeedTest.php` |
| 8 | 9 | `apps/api/tests/Race/HandshakeMetricTest.php`, `apps/api/tests/Feature/SeedTest.php` |

## Analytics events
- `Reschedule Expired` (PR A): `visit_id`, `minutes_open` and `brand`, with no user, in the expiry's transaction.
- `Visit Assigned` (PR B): `visit_id`, `original_date` and `brand`, by the pro who took the visit, in the assignment's transaction.
- `Visit Completed` (PR C, seed only): `visit_id`, `original_date`, `completed_date` and `brand`.
- No event for the reminder. `reschedule_proposals.reminded_at` records it.
- The metric and the guardrail: `docs/metrics/reschedule-handshake.sql` (PR C), with their results on the seed in the PR.

## Out of scope
- Real pro matching: a person runs the demo command.
- An alert when the scheduler stops, since the demo has no monitoring.
- Picking a held date after the deadline (section 15).
- What happens if no pro takes the visit before its date (section 15).
- Push, SMS and email. Notices are stored, logged and shown in the app, as in #17.
- Fixing a counter the daily check reports.

## PRs
1. **PR A, API: expiry and the reminder**, steps 1 to 5. "Part of #18". The switch ships off.
2. **PR B, API: another pro takes the visit, and the daily check**, steps 6 and 7. "Part of #18".
3. **PR C, the app, the switch on, and the metric**, steps 8 and 9. It closes #18.

Each PR carries its part of step 10. Merge order: A, B, C. A starts only once #17's API PRs are on `main`.
