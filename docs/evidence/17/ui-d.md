# UI evidence for #17, PR D

Branch `feat/17-pro-offer-app` at `cc23b4c`, Chrome on macOS, the app at 390 × 844, run on Fri Dec 18 17:24 CST 2026 (the demo's local date; the run went from about 17:15 to 17:24). The Expo web app ran on port 8098 against the API on port 8018, with a fresh `migrate:fresh --seed`. Ports 8000 and 8081 belonged to other sessions. The queue is `database`, so `php artisan queue:work --stop-when-empty` ran after each change and before the notices were read.

**`pro-move`.** This PR turns its default on (`env('PATCHWELL_PRO_MOVE', true)` in `config/patchwell.php`). The worktree had no `apps/api/.env`, so it was copied from `.env.example`, which itself has `PATCHWELL_PRO_MOVE=true`. A deny rule blocks reading or editing `.env`, so the line could not be dropped: the server ran with `PATCHWELL_PRO_MOVE=true` passed on the command line. The browser therefore saw the flag on, not the unset default. The default itself is unverified here. One curl before the walk: Dana's Saturday, December 19 visit gave `allowed_actions: ["move_inside_window","propose_dates"]`.

**Frame.** The Chrome window did not resize (its viewport stayed 454 × 657), so the app ran in a 390 × 844 iframe scaled to 0.77 inside the tab. Each image is that frame, captured at 2.2× and shrunk with `sips -Z 900`.

PR D covers offering dates and withdrawing in the app: criteria 4, 6 and 7 for the app, the app's side of 5 (the deadline it shows), and rows 6, 9 and 11.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 4. One to three days outside the window → "Offer N dates" → "Dates sent" with the deadline, and the original day is still the pro's (row 5) | pass. Dana's Saturday, December 19 visit (row 1, a one-day window, Dec 19) opens "When can you come?" with only "Other days" and "Offer up to three. Morgan picks one.", since no other day is inside the window. December 20 and 22 were picked. Each day is a toggle, and `aria-pressed` was `true` on exactly those two. "Equipment problem" was picked and the note "The mower is in the shop until Monday." typed. The bar then read "Nothing moves yet. Saturday, December 19 is still yours until Morgan answers." with "Offer 2 dates". Back on the visit: the "Waiting for Morgan" tag, "Dates sent. Saturday, December 19 is still yours.", "You offered" with SUN 20 and TUE 22, "Morgan has until Saturday, December 19, 10:00 am. With no answer, this visit goes to another pro." and "I can make Saturday, December 19 after all". On the server: one `pending` proposal with `expires_at 2026-12-19 16:00:00` UTC (10:00 CST), `reason: equipment` and the note; the 20th and 22nd each had booked 1 of 3 afterwards; one `Reschedule Proposed` with `options_count: 2`, `hours_to_visit: 16`. On the Thursday, December 24 visit (window Dec 24 to 25), the picker showed both sections. An inside pick and outside picks cleared each other: picking Friday 25 (a `radio`, `aria-checked=true`) left nothing `aria-pressed`, and then picking 21 and 22 set 25 back to `aria-checked=false` | ![](ui-d/1-visit.png) ![](ui-d/1-other-days.png) ![](ui-d/1-two-picked.png) ![](ui-d/1-ready.png) ![](ui-d/1-dates-sent.png) ![](ui-d/4-inside-and-other.png) |
| 4, the customer's side (row 5) and `dates_offered` | pass. Morgan's list opens with the notice "Dana can't make Saturday, December 19 / Pick one of two dates by Saturday, December 19, 10:00 am." above the seeded one for December 23. The visit shows "Waiting for you", "Dana can't make Saturday, December 19", "**Equipment problem.** “The mower is in the shop until Monday.”", "Pick one. Dana can come any of these days." with 20 and 22, "Ask for another pro" and "Answer by Saturday, December 19, 10:00 am." | ![](ui-d/2-customer-notice.png) ![](ui-d/2-customer-row-5.png) |
| 5. The deadline (app's side) | pass for display only: the pro and the customer both see Saturday, December 19, 10:00 am, which matches `expires_at`. Rule 7's four rows are proved by Pest in PR B, not here | ![](ui-d/1-dates-sent.png) ![](ui-d/2-customer-row-5.png) |
| 6. "I can make … after all" → withdrawn, the held days released, the customer sees the date stand (row 9) | pass. Dana tapped "I can make Saturday, December 19 after all". The visit shows "Confirmed", "You kept Saturday, December 19. The dates you offered are closed." and "I can't make Saturday, December 19" again. On the server the proposal is `withdrawn`, the 20th and 22nd are back to booked 0 of 3, the visit is still on the 19th, and there is one `Reschedule Withdrawn` (`minutes_open: 0`). As Morgan, the list opens with "Dana can make it after all / Saturday, December 19 stands." (`pro_kept_date`), and the visit reads "Dana can make it after all. Saturday, December 19 stands." | ![](ui-d/3-pro-kept.png) ![](ui-d/3-customer-notice.png) ![](ui-d/3-customer-row-9.png) |
| Row 6, pro: the customer picked | pass. Dana offered Monday 21 and Tuesday 22 on the December 24 visit (reason Health). Morgan picked Tuesday 22 ("Move to Tuesday, December 22" → "Done. Dana is coming Tuesday, December 22."). Dana's list then opens with the notice "Morgan picked Tuesday, December 22 / Thursday, December 24 is off your list." The visit shows Was Thursday, December 24 and Now Tuesday, December 22, "Morgan picked Tuesday, December 22", "Thursday, December 24 is off your list." and "Confirmed" | ![](ui-d/4-pro-notice-picked.png) ![](ui-d/4-pro-row-6.png) |
| 7 / row 11. Two offers used: offering is blocked with its label, and moving inside still works | pass. Dana's seeded Monday, December 28 visit (window Dec 28 to 30, two withdrawn offers) reads "You kept Monday, December 28. The dates you offered are closed." Under "I can't make Monday, December 28" is the API's `proposal_limit_reached` label: "You've offered dates twice for this visit. You can still move it inside Morgan's window." The picker has only "Inside Morgan's window" with 29 and 30, and no "Other days". With 29 and Bad weather picked, the bar reads "This moves right away. Morgan will see your reason." and "Move to Tuesday, December 29". It was not tapped: PR C moved this visit for real. The same label appeared live on the December 19 visit after its second offer was withdrawn (see "Seen on the way") | ![](ui-d/5-row-11-visit.png) ![](ui-d/5-row-11-picker.png) ![](ui-d/5-row-11-move-ready.png) ![](ui-d/7-limit-one-day-window.png) |
| A 409 on the offer (`option_unavailable`) | pass, in two forms. **One day:** Tuesday 22 was picked alone ("Offer Tuesday, December 22"). On the server it went from booked 1 to its capacity 3, and then Offer was tapped. The app said "Tuesday, December 22 was just taken. Your Saturday, December 19 visit still stands, so pick another when you're ready.", kept the reason, cleared the pick and reloaded the days: the 22nd is gone, since the API no longer lists a full day, so no "Taken" chip was visible. It was restored to booked 1. **Two days:** with 20 and 21 picked, the 21st went from booked 0 to 3. Offer showed the API's title "That day is not available.", cleared both picks (the 20th was still free), kept the reason and reloaded the days without the 21st. It was restored to booked 0. Neither attempt opened a proposal: the visit still had one proposal, `withdrawn`, and the `Reschedule Proposed` count did not change | ![](ui-d/6-one-picked-before-full.png) ![](ui-d/6-one-day-taken.png) ![](ui-d/6-picked-before-full.png) ![](ui-d/6-option-unavailable.png) |

## States of the offer

| State | Result | How it was reached | Evidence |
| --- | --- | --- | --- |
| Outside picked | pass: the "Nothing moves yet …" bar with "Offer 2 dates" or "Offer Tuesday, December 22" | Two days, then one day | ![](ui-d/1-ready.png) ![](ui-d/6-one-picked-before-full.png) |
| Sending | pass: "Sending…", the days greyed, the picks kept | API stopped with 20 and 24 picked and Bad weather chosen, then Offer, captured at once | ![](ui-d/state-sending.png) |
| No answer to the offer | pass: "We didn't hear back. Try again to make sure it went through." The picks, the reason and "Offer 2 dates" stay. After the API was started again the same way (it answered 401 to an unsigned `GET /visits`), tapping Offer once gave "Dates sent" with 20 and 24. On the server there was one new `pending` proposal, not two, and `Reschedule Proposed` went from 4 to 5 | API stopped, then Offer, then restarted | ![](ui-d/state-offer-no-answer.png) ![](ui-d/state-offer-retried.png) |
| Sent | pass (row 4 above) | | ![](ui-d/1-dates-sent.png) |
| Limit reached | pass (row 11 above) | | ![](ui-d/5-row-11-visit.png) |
| No days with room | pass: "No days with room / You have no days with room to move it to right now. Saturday, December 19 stays booked." | The December 19 visit (one-day window) after its second offer was withdrawn: `move-options` returned no days | ![](ui-d/state-no-days.png) |
| Loading, error, offline of the picker | not re-run here: PR C's run covers the same screen (`ui-c.md`) | | |
| Past the pro cutoff | unverified in the browser: it needs a clock past 12:00 on the visit's day | | |
| The pro's visit polls every 15 s while open | unverified in the browser: Dana's open visit was not left open while Morgan answered | | |

## The offer, as a GIF

![](ui-d/17-pro-offer.gif)

Built with `ffmpeg` from 8 of the screenshots above (visit, other days, two picked, ready, dates sent, Morgan's row 5, Dana kept, Morgan's row 9). The extension's recorder was not used, so nothing was downloaded. It shows the steps, not the animation frames. 360 × 780, 233 KB.

## Compared with `docs/design/screens.html`

- "Outside the window": "Other days", "Offer up to three. Morgan picks one.", the bar "Nothing moves yet. … is still yours until Morgan answers.", "Offer 2 dates" and "Sending…" match. The design writes the weekday only ("Offer Saturday"); the app writes the full date ("Offer Tuesday, December 22"), as in #15 and PR C.
- "Dates sent": the tag, the title, "You offered" chips, "Morgan has until … With no answer, this visit goes to another pro." and "I can make … after all" match.
- "Moved, pro" (row 6): Was and Now, "Morgan picked …", "… is off your list." and "Confirmed" match.
- "The pro can make it after all" (row 9, customer): "Dana can make it after all. … stands." matches.
- "Two offers used" (row 11): **differs.** The design's button reads "Move it to Tuesday or Wednesday" with "You've offered dates twice for this visit, so you can't offer more. … is inside Morgan's window, so you can still move it there." When there are no inside days, the design greys "I can't make …". The app keeps "I can't make Monday, December 28" and shows the API's shorter label. On a one-day window (see below), the button stays active and leads to "No days with room".

## Seen on the way

- On the one-day December 19 window, after two offers, the API still allowed `move_inside_window` and its label said "You can still move it inside Morgan's window", but there is no other day inside the window. "I can't make …" opened "No days with room". The design greys the button in this case. Fixed in aa8d397 and c8019d4 (`review-d.md`). The recheck below shows the one-day December 19 picker with "Other days" only.
- After Dana withdrew, Morgan's list still showed the earlier `dates_offered` notice for December 19 ("Pick one of two dates by …") under the newer "Dana can make it after all". The notices are a history, but the old one reads as still open.
- With two days picked, `option_unavailable` cleared both picks, including the day that was still free, and showed the API's generic "That day is not available." The one-day case names the day and says the visit stands.
- After a single-day 409, the full day disappears on the reload, so the "Taken" chip from `proposal-options.tsx` was not seen in the browser.
- "I can make Saturday, December 19 after all" wraps to two lines with the text left-aligned, like PR C's wrapped button.
- Picking a day after an error clears the error banner and moves the grid up. One tap meant for Monday 21 landed on Thursday 24 for that reason; the offer went out with 20 and 24.
- Morgan's visit after the withdraw says "Changes closed on Thursday, December 17 at 10:00 am", which is right for a visit the next day.
- Four tracked files changed in the worktree at 17:19 to 17:20 during this run, and not by this run: `apps/api/phpunit.xml`, `apps/api/tests/Feature/SeedTest.php`, `docs/plans/17-plan.md` and `docs/system-design.md`. None is read by the running API or app. They were the review's edits, committed in aa8d397 and covered by the recheck below.

Reduced motion: Jest `pro-reschedule-test.tsx` "with reduced motion, the offer still saves" passed (1 passed, 44 skipped with `-t`). Jest `motion-test.tsx` "with reduced motion, a day toggled on among several fades in with reducedFade and nothing grows" passed (1 passed, 18 skipped). Browser: unverified (it needs macOS "Reduce motion" turned on by the owner).

## Recheck after the review fixes

Branch `feat/17-pro-offer-app` at `02fcb95`, which holds the review's fixes (aa8d397, c8019d4). Run on Fri Dec 18 2026, 17:39 to 17:44 CST. The setup was the same as above: a fresh `migrate:fresh --seed`, the API on port 8018 with `PATCHWELL_PRO_MOVE=true` passed on the command line and `--no-reload`, the Expo web app on port 8098, and Chrome. This time the tab held two 390 × 844 iframes of the app side by side: Dana signed in on the left, Morgan on the right. The app keeps its session in memory, so both stayed signed in at once. Each image is Dana's frame, shrunk with `sips -Z 900`, except the last, which shows both frames.

| Check | Result | Evidence |
| --- | --- | --- |
| 1. Offer two days outside the window, then withdraw (row 9) | pass. On the Saturday, December 19 visit, a one-day window, "When can you come?" shows only "Other days" with "Offer up to three. Morgan picks one.". That text comes from `meta.offer.hint` (curl below); in `apps/mobile/src` it is only in the test fake. Dana picked 20 and 21 and Bad weather, then tapped "Offer 2 dates". The screen showed the "Waiting for Morgan" tag, "Dates sent. Saturday, December 19 is still yours.", the days offered, the deadline and "I can make Saturday, December 19 after all". Tapping that showed the "Confirmed" tag and "You kept Saturday, December 19. The dates you offered are closed." | ![](ui-d/r1-other-days.png) ![](ui-d/r1-dates-sent.png) ![](ui-d/r1-withdrawn.png) |
| 2. Row 6, then a move by the customer | pass. On the Thursday, December 24 visit, Dana offered 21 and 22 (Health) and kept the screen open. Morgan picked Tuesday 22. Without a tap, within about 17 s, Dana's screen showed "Morgan picked Tuesday, December 22" and "Thursday, December 24 is off your list.". Morgan then used "Change the date" to move the visit to Wednesday, December 23. Dana's visit read "Morgan moved it to Wednesday, December 23", not "picked". `picked_offer` was `true` after the pick and `false` after the move | ![](ui-d/r2-pro-picked.png) ![](ui-d/r2-pro-customer-moved.png) |
| 3. Row 11, the seeded visit | pass. The seeded window is three days (Dec 28 to 30). The limit label "You've offered dates twice for this visit. You can still move it inside Morgan's window." sits under an active "I can't make Monday, December 28", which opens only TUE 29 and WED 30, with no "Other days". The greyed button on a one-day window at the limit: unverified in the browser, covered by the Jest test in `tests-seen-failing-app.md` | ![](ui-d/r3-row-11-visit.png) ![](ui-d/r3-row-11-picker.png) |
| 4. A visit lost while open | pass. Dana offered Sunday, December 20 on the December 19 visit and left "Dates sent" open. Morgan asked for another pro and confirmed. Without a tap, Dana's screen showed "This visit isn't available." with "Back to your visits" about 2 s later, unchanged 18 s after that. As Dana, `GET /visits/{id}` then answered `404` | ![](ui-d/r4-lost-visit.png) |

As Dana (token not shown), `GET /api/v1/visits/{December 19 visit}/move-options`, with `data` reduced to a count:

```json
{"meta":{"reasons":[{"code":"weather","label":"Bad weather","note_required":false},{"code":"equipment","label":"Equipment problem","note_required":false},{"code":"health","label":"Health","note_required":false},{"code":"running_behind","label":"Running behind","note_required":false},{"code":"no_access","label":"Can’t get in","note_required":false},{"code":"other","label":"Other","note_required":true}],"offer":{"max":3,"hint":"Offer up to three. Morgan picks one."}},"n_days":12}
```

`GET /api/v1/visits/{December 24 visit}` after Morgan's pick, trimmed:

```json
{"status":"scheduled","window":{"start":"2026-12-22","end":"2026-12-22","label":"Dec 22"},"last_move":{"from":{"date":"2026-12-24","label":"Thursday, December 24"},"to":{"date":"2026-12-22","label":"Tuesday, December 22"},"by":"customer","reason":{"code":"health","label":"Health"},"note":null,"inside_window":false,"picked_offer":true,"at":"2026-12-18T23:41:41Z"},"allowed_actions":["propose_dates"]}
```

After Morgan's own move to the 23rd: `{"from":"2026-12-22","to":"2026-12-23","by":"customer","picked_offer":false,"inside_window":false}`.

Seen on the way:

- Dana's visit list did not refresh when Dana came back to it. It still showed "Thursday, December 24 · Waiting for Morgan" after the visit had moved twice. The list stays mounted under the stack and its query has `staleTime: 30_000`, so going back does not refetch it. The visit screen was right each time. Left as a follow-up.
- Morgan's list showed two "Wednesday, December 23" visits after the move: the moved one and the seeded one. That is the data, not a bug.
