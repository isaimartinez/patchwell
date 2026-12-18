# UI evidence for #13 (PR B)

Branch `feat/13-visits-app` at `6928e2a`, which includes the Glass restyle (#23). The API is PR A (`feat/13-customer-answers`, #25), seeded fresh before each part. Chrome on macOS, the app on web (`expo start --web`) in a 390 × 844 frame, run from 2026-12-18T00:28:03Z to 00:32:42Z. Faults were made from outside the app: the deadline was moved in the database, and `fetch` was wrapped in the page to answer 500 or drop a request. Offline was set through `navigator.onLine` and the `offline` event. No app code was changed.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. Open proposal: reason and note first, then the dates, then the deadline and what happens with no answer; "Change the date" blocked; "Waiting for you" / "Waiting for Morgan" | pass | ![](ui/1-list-waiting.png) ![](ui/1-proposal-open.png) ![](ui/1-pro-waiting.png) |
| 2. Pick a date, "Move to …", saving, then the old date stitched to the new one | pass. Afterwards Dana's booked days were 18, 23 and 24 (read from `pro_days`) | ![](ui/2-one-picked.png) ![](ui/2-moving.png) ![](ui/2-moved-stitch.png) ![](ui/13-accept.gif) |
| 3. "Ask for another pro": a sheet says what stays and what is not certain; only its second tap declines | pass | ![](ui/3-decline-sheet.png) ![](ui/3-looking-for-pro.png) ![](ui/3-list-looking-for-pro.png) |
| 4. Closed first: "These dates are closed, so nothing moved" with the current visit | pass, for a proposal past its deadline (still `pending` in the API until #18) | ![](ui/4-closed-409.png) |
| 7. Server failure: the visit still stands, try again. No answer: a different sentence, and the retry keeps its key | pass. After a dropped request the other date was locked (`aria-disabled`), and the retry sent the same `Idempotency-Key` (one distinct key over two requests), then moved the visit | ![](ui/7-server-error.png) ![](ui/7-no-answer.png) |
| Offline | pass: the last data with its time; dates and both answers disabled | ![](ui/offline.png) |
| A pending proposal is checked every 15 s | pass: two checks 15 s apart in 31.5 s, counted at `fetch` | — |

Criteria 5, 6, 8 and 9 have no UI part beyond the seeded visit in row 1 (`api.md` on PR A).

Checks on the proposal screen, the decline sheet and the moved screen, read from computed styles: the smallest text is 15 px, the smallest touch target is 48 px ("‹ Visits"), and the lowest text contrast is 6.2:1. White text on the picked chip was measured against the chip's fill layer.

Reduced motion: Jest, all pass. The tests are "with reduced motion, the stitch is already drawn and the new date fades in with reducedFade", "… the picked look fades in with reducedFade and nothing grows", "… the move still saves and the dates are joined" and "… the sheet only fades and the decline still works". The full suite has 162 tests. Browser with macOS "Reduce motion" on: unverified (not switched on this machine).

Not seen: the withdrawn sentence (row 9, needs #17); the stitch on iOS and Android (web only); haptics (no device).
