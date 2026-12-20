# UI evidence for #18, PR C

Branch `feat/18-app-and-metric` at `25f9688`, Chrome on macOS (Claude in Chrome), a window 500 × 844 (Chrome would not go narrower than 500), run on Sun Dec 20 17:09 CST 2026.

The web app ran with `npm --prefix apps/mobile run web` against the API on a fresh `migrate:fresh --seed` (SQLite), served from `public/` as in `api-a.md`, with `PATCHWELL_PROPOSAL_EXPIRY=true` and `PATCHWELL_PRO_MOVE=true` set on the command, since the local `.env` predates both defaults. The states came from the real commands, not from app code:

1. Morgan's seeded proposal from Dana was moved past halfway in the database (`created_at` 13 hours ago, `expires_at` in 11 hours), then `php artisan patchwell:proposal-deadlines` ran: "Reminded 1, expired 0".
2. Its `expires_at` was moved to a minute ago, and the command ran again: "Reminded 0, expired 1". The visit became `needs_pro` on Friday, December 25.
3. `php artisan patchwell:assign-pro <visit> --pro=kai@patchwell.test`: "Kai took the visit on Friday, December 25."

`php artisan queue:work --stop-when-empty` ran after each step, since notices are queued. Because the deadline was moved in step 1, the reminder's deadline (Monday, December 21, 4:07 am) differs from the seeded notice's (5:06 pm).

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. One reminder halfway, with the dates | pass | ![](1-reminder.jpg) |
| 2. Past the deadline: the visit is `needs_pro` with its date kept (row 8) | pass | ![](2-row8-customer-visit.jpg) |
| 4. The customer sees that time ran out and the date stands; the pro sees that no answer came and the visit left the list | pass | ![](4-row8-customer-list.jpg) ![](4-row8-pro-list.jpg) |
| 5. Another pro takes it: the customer sees the new pro's name and that the date is the same (row 10); the new pro sees row 1 | pass | ![](5-row10-customer-notices.jpg) ![](5-row10-customer-list.jpg) ![](5-row10-customer-visit.jpg) ![](5-row10-new-pro-visit.jpg) |

Criteria 3, 6, 7 and 8 have no screen of their own: 3 and 6 are in `api-a.md`, 7 in `api-b.md`, 8 in `metric.md`.

## What each screenshot shows

- **1-reminder:** Morgan's list, with "Dana is waiting for your answer" at the top: "Pick Sunday, December 27 or Monday, December 28 by Monday, December 21, 4:07 am."
- **2-row8-customer-visit:** the visit: "Looking for a pro", Friday, December 25, "Time to answer ran out, so we’re looking for another pro. Friday, December 25 stays booked.", "You don’t have to do anything. The new pro’s name will show up here.", Pro "Not yet". "Change the date" is disabled with "We’re looking for another pro. You can change the date once one takes the visit.", and "Ask for a person" stays. This matches row 8 of `docs/design/screens.html`.
- **4-row8-customer-list:** "Time to answer ran out" / "Friday, December 25 stays booked. We’re looking for another pro." at the top. The visit's row reads "Pro not assigned yet, Looking for a pro".
- **4-row8-pro-list:** Dana's list, with "No answer from Morgan in time" / "Friday, December 25’s visit left your list, and the day is free again." The Friday visit is not in her list (read from the page text, which lists every row).
- **5-row10-customer-notices:** "Kai took your visit" / "Friday, December 25 stays the same." above the earlier notices.
- **5-row10-customer-list:** the Friday row now reads "With Kai, Confirmed".
- **5-row10-customer-visit:** "Confirmed", Friday, December 25, "Kai took your visit. The date is the same.", Pro "Kai", "Your window Dec 25", and "Change the date" is enabled again. This matches row 10 of the screens.
- **5-row10-new-pro-visit:** Kai's view: "Confirmed", Customer Morgan, "Morgan’s window Dec 25", and "I can’t make Friday, December 25". It has no notice and none of Dana's dates: row 1. The visit's window is one day, so "move inside the window" is not offered, as section 7 says.

## States and motion

- **No new screen.** Rows 8 and 10 and the notices are states of the existing visit and list screens, so loading, empty, error and offline were not run again here. Their Jest tests are unchanged and pass.
- **No GIF.** Nothing in this PR is a tap: every state arrives from the server. No haptic fires for it. After the review, the customer's status tag fades in when its label changes on screen, with `state` and `easing.standard`, or `reducedFade` with reduce motion on, as the pro's tag already did. The screenshots above were taken before that fix, from fresh loads, where the tag does not move.
- **The way back after a check.** Also after the review, a change of the visit's status or notice on screen asks for the list and the notices again. Before that, a customer who saw row 8 arrive while the proposal was open went back to a list that still said "Waiting for you". Jest covers it (`visit-list-test.tsx`, "on the way back from the visit"); the browser run above used fresh loads and did not check it.
- **Reduced motion:** Jest `rows 8 and 10 (reduced motion: true)` and `replaces the open dates with row 8, with no haptic, and stops checking (reduced motion: true)` pass: `visit-screen-test.tsx` and `visit-list-test.tsx` gave `Tests: 51 passed, 51 total`. Browser: unverified. Checking it in the browser would need the owner to turn on macOS "Reduce motion", and this PR adds no motion.
