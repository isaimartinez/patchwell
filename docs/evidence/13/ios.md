# iOS evidence for #13

The same run as [`../12/ios.md`](../12/ios.md): `main` at `c5c2b12`, a Debug build on the iOS Simulator (iOS 27.0), the API on a freshly seeded database, faults made by a local proxy between the app and the API. The database was seeded again before each part that used up the proposal. Run on 2026-12-18 between 03:39 and 03:50 UTC. No app code was changed.

Devices: iPhone 18 Pro for the walk, iPhone 17e and iPhone 18 Pro Max for sizes.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. Open proposal: reason and note first, then the dates, then the deadline and what happens with no answer; "Change the date" blocked; "Waiting for you" / "Waiting for Morgan" | pass. With nothing picked the button reads "Pick a date first", disabled. The deadline is shown in the phone's time zone | ![](ios/1-list-waiting.png) ![](ios/1-proposal-open.png) ![](ios/1-pro-waiting.png) |
| 2. Pick a date, "Move to …", saving, then the old date stitched to the new one | pass. Afterwards Dana's booked days were 18, 23 and 24 (read from `pro_days`), the visit was on Dec 24 at version 3, and the events were `Reschedule Accepted` (`via: buttons`) and `Visit Moved` (`initiated_by: customer`) | ![](ios/2-one-picked.png) ![](ios/2-moving.png) ![](ios/2-moved-stitch.png) ![](ios/13-accept-ios.gif) |
| 3. "Ask for another pro": a sheet says what stays and what is not certain; only its second tap declines | pass. With the sheet open the proposal was still `pending`; after the second tap it was `declined`, the visit `needs_pro` on Dec 22 with no pro, and Dana's 22, 24 and 25 were free | ![](ios/3-decline-sheet.png) ![](ios/3-looking-for-pro.png) ![](ios/3-list-looking-for-pro.png) |
| 4. Closed first: "These dates are closed, so nothing moved" with the current visit | pass, for a proposal whose deadline was moved into the past in the database while the screen was open. A decline sent with curl to the same proposal got 409 `proposal_closed` | ![](ios/4-closed-409.png) |
| 7. Server failure: the visit still stands, try again. No answer: a different sentence, and the retry keeps its key | pass for the screens and the key. Fail for the automatic retry, see below | ![](ios/7-server-error.png) ![](ios/7-no-answer.png) |
| Offline | unverified, see below | — |
| A pending proposal is checked every 15 s | pass: three pairs of reads of the open visit, 15.0 to 15.1 s apart, in the proxy log | — |

Criteria 5, 6, 8 and 9 have no UI part beyond the seeded visit (`api.md`).

## Server failure and no answer (criterion 7)

- 500: the proxy answered 500 to the accept. One request, no retry, and "We couldn't save that. Your Tuesday, December 22 visit still stands. Try again, or ask for a person." The next tap used a new key, as the code says it should after an answer: ![](ios/7-server-error.png)
- No answer: the proxy closed the connection before the request reached the API. "We didn't hear back. Try again to make sure it went through.", both dates locked and "Ask for another pro" disabled: ![](ios/7-no-answer.png) The next tap sent the same key (`adc460f7…`), and the visit moved with the stitch. The database had one idempotency key, status 200.
- **Fail: no automatic retry on iOS.** One request per lost answer, where the app is meant to retry twice by itself. The cause is the same as in #12 (`../12/ios.md`): on a phone, `fetch` fails with `FetchError` and `isNetworkError` only accepts a `TypeError`. Reported to the orchestrator; not fixed in this PR.
- **Seen, not a criterion:** in a first try the proxy let the request reach the API and then dropped the answer. Before the retry, the 15 s check read the visit, and the screen switched from "We didn't hear back" to the moved visit on Thursday, December 24, with no stitch and no "Done" sentence. The visit shown was right. Whether the customer should be told that their tap went through is a product question: ![](ios/7-lost-answer-poll-shows-moved.png)

## Offline

Unverified. The simulator shares the Mac's network, and the app reads the network state from NetInfo, so a real cut would take the Mac offline.

## Motion

- Reduce Motion off: the pick, the saving state and the stitch run on iOS. `13-accept-ios.gif` is made from the frames of a `simctl io recordVideo` recording whose timestamps were not reliable (the whole walk was packed into its last second), so it shows the steps at 12 frames a second and not the real timing.
- Reduce Motion on (Settings, Accessibility, Motion), app restarted, screen recorded: the picked look crossfades with no growth, the stitch is already drawn on the first frame of the moved screen, and the new date fades in over about four frames. The decline sheet only fades: ![](ios/rm-decline-sheet.png) ![](ios/rm-moved-stitch.png) ![](ios/13-accept-ios-reduced-motion.gif) Reduce Motion was turned off again afterwards.
- Haptics: unverified, the simulator does not vibrate.

## Sizes, text and touch targets

- iPhone 17e (the smallest here): the two date cards fit side by side, the sheet's two buttons fit above the fold, and the moved screen keeps the stitch on one line: ![](ios/size-small-proposal.png) ![](ios/size-small-decline-sheet.png) ![](ios/size-small-moved.png)
- iPhone 17e with Dynamic Type at XXXL: the heading, the note and the date cards grow and wrap, nothing is clipped, and the rest scrolls: ![](ios/size-small-proposal-text-xxxl.png)
- iPhone 18 Pro Max: ![](ios/size-large-proposal.png) ![](ios/size-large-moved.png)
- Touch targets in points, from the accessibility frames: date cards about 171 × 134, buttons 56 tall, "‹ Visits" 48 tall.
- The date cards are announced as "radio button, checked" or "unchecked", with the full date as the label.

## Not covered

- The withdrawn sentence (row 9, needs #17).
- Android, haptics, a release build and a real phone.
