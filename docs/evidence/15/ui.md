# UI evidence for #15

Branch `feat/15-move-app` at `b3039bd`, Chrome on macOS, the app at 390 × 844, run on 2026-12-18 (UTC; the demo's local date was Thursday, December 17). The Expo web app ran on port 8095 against the API on port 8015, with a fresh `migrate:fresh --seed` and `customer-move` on (the default in this PR). Ports 8000 and 8081 belonged to another session.

The Chrome window kept its full width after `resize_window`, so the app ran in a 390 × 844 frame inside the tab, and every image is that frame.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. "Change the date" opens the pro's open days, tomorrow or later, never the visit's own date | pass: Morgan's Wednesday, December 23 visit lists December 18 to 31 without the 23rd (its date) and the 26th (seeded full) | ![](ui/1-visit-change-the-date.png) ![](ui/1-picker.png) ![](ui/1-picker-end.png) |
| 2. Picking a day and moving it: one change, the visit on the new day with a one-day window | pass: "Done. Dana is coming Thursday, December 24.", Was and Now cards, window "Dec 24". On the server, the pro's 23rd went down and the 24th up by one, and one `Visit Moved` was written | ![](ui/2-picked.png) ![](ui/2-moved-entering.png) ![](ui/2-moved.png) |
| 3. The pro sees the old and new dates and that the customer moved it | pass: as Dana, "Morgan moved it to Thursday, December 24" and "Wednesday, December 23 is off your list." | ![](ui/3-pro-sees-the-move.png) |
| 4. A day that filled up after the list loaded: "Taken", nothing changes | pass: with the picker open, the pro's December 28 was filled on the server (as another customer's booking does). Moving to it answered 409; the app marked the 28th "Taken", cleared the pick and said "Monday, December 28 was just taken. Your Thursday, December 24 visit still stands…". The 24th stayed at 2/3, the 28th at 3/3, still one `Visit Moved` | ![](ui/4-taken-marked.png) ![](ui/4-taken-message.png) |
| 5. Past the cutoff: greyed, with the API's reason | pass: the Friday, December 18 visit shows "Change the date" disabled, with "Changes closed on Wednesday, December 16 at 10:00 am, two days before the visit. A person can still help." | ![](ui/5-past-cutoff.png) |
| 6. With a proposal open, only its dates | pass: the Tuesday, December 22 visit offers only Dana's two dates (24 and 25); "Change the date" is disabled with "Answer Dana's dates first" | ![](ui/6-proposal-open.png) |
| 7. Two customers on the last place | n/a in the UI; the race test on PostgreSQL in PR A | |

## States of "Pick a new date"

| State | Result | How it was reached | Evidence |
| --- | --- | --- | --- |
| Loading | pass: still blocks, no spinner | API stopped, picker opened with nothing cached (captured while the reads retried) | ![](ui/state-loading.png) |
| Empty | pass: "No open days. Dana has no open days to move to right now. Thursday, December 24 stays booked." | Every open day of the pro filled on the server, then restored from a copy | ![](ui/state-empty.png) |
| Error | pass: "We couldn't load the open days. Your visit hasn't changed." with "Try again", which loaded the list once the API was back | API stopped, picker opened with nothing cached | ![](ui/state-error.png) |
| Offline | pass: the last list, disabled, with "You're offline. This is from 10:07 pm, and changes need signal." | On the web the app follows the browser's `offline` event, not the API: with the API stopped and the cached list stale, the picker kept the list and showed no banner, as the other screens on `main` do. The banner was reached by firing `offline` in the app's frame (`navigator.onLine` set to false) | ![](ui/state-offline.png) |
| No answer to the move | pass: "We didn't hear back. Try again to make sure it went through." The picked day stays and the others stay locked, so the retry sends the same option with the same key. After the API came back, the visit was still on the 24th | API stopped after the list loaded, then "Move to Friday, December 25" | ![](ui/state-move-no-answer.png) |

## The move, as a GIF

![](ui/15-move.gif)

Built with `ffmpeg` from the screenshots above (visit, picker entering, list, end of the list, picked, Was and Now entering, Was and Now settled), not with the extension's recorder, so nothing was downloaded. It shows the steps, not every animation frame.

## Seen on the way

- The picker reads the open days with the app's default `staleTime` of 30 s. Opened again within 30 s, it shows the earlier list without asking the API, so a day that filled up meanwhile still looks open until the move answers "Taken". Taken to the review.
- Reloading the page on the web signs the user out (the token lives in memory), as on `main`.

## After the review fixes

The review changed how the picker goes back (`router.dismissTo` the visit) and four edge cases (`review-app.md`). On `818bad7`, with a fresh seed, the main move ran again in the browser: Wednesday, December 23 to Thursday, December 24, landing on the visit with "Done. Dana is coming Thursday, December 24." and Was and Now. The edge cases are Jest only. A pro opening a picker link (403) and someone else's visit (404) are unverified in the browser: on the web a typed link reloads the page, which signs the user out.

![](ui/2-moved-after-review.png)

Reduced motion: Jest `move-test.tsx` "with reduced motion, the move still saves, and the stitch is drawn while the new date fades in" pass. Browser: unverified (it needs macOS "Reduce motion" switched on by the owner).
