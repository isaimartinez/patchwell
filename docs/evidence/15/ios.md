# iOS evidence for #15

The same run as [`../14/ios.md`](../14/ios.md): `main` at `5838b4c`, a Debug build of the Patchwell brand on the iOS Simulator (iOS 27.0), the API on a freshly seeded database, faults made by a local proxy between the app and the API (it could hold a request, answer 500, or let a request reach the API and then close the connection with no answer, and it logged each request's `Idempotency-Key`). `customer-move` was on, its default. Run on 2026-12-18 between 22:59 and 23:22 UTC; the database was seeded again before the Reduce Motion and size checks. No app code was changed.

Devices: iPhone 18 Pro for the walk, iPhone 17e and iPhone 18 Pro Max for sizes. The demo's local date was Friday, December 18.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. "Change the date" opens the pro's open days, tomorrow or later, never the visit's own date | pass: Morgan's Thursday, December 24 visit lists December 19 to January 1 without the 24th (its date) and the 27th (seeded full, 3 of 3 in `pro_days`) | ![](ios/1-visit-change-the-date.png) ![](ios/1-picker.png) ![](ios/1-picker-end.png) |
| 2. Pick a day and move: one change, the visit on the new day with a one-day window | pass: "Moving…" while the proxy held the request 4 s, then Was and Now and "Done. Dana is coming Friday, December 25." with window "Dec 25". On the server, Dana's 24th went from 1 to 0 and the 25th from 1 to 2, the visit was at version 2, and one `Visit Moved` was written (`initiated_by: customer`, `via: buttons`) | ![](ios/2-picked.png) ![](ios/2-moving.png) ![](ios/2-moved.png) |
| 3. The pro sees the old and new dates and that the customer moved it | pass: as Dana, "Morgan moved it to Friday, December 25" and "Thursday, December 24 is off your list." | ![](ios/3-pro-sees-the-move.png) |
| 4. A day that filled up after the list loaded: "Taken", nothing changes | pass: with Monday, December 28 picked, the day was filled in the database, then "Move to Monday, December 28" answered 409. The card became "Taken" and disabled, the pick cleared, and the screen said "Monday, December 28 was just taken. Your Thursday, December 24 visit still stands…". The visit stayed on the 24th at version 1, with no `Visit Moved`. See the finding below about where that sentence appears | ![](ios/4-taken-marked.png) ![](ios/4-taken-message.png) |
| 5. Past the cutoff: greyed, with the API's reason | pass: the Saturday, December 19 visit shows "Change the date" disabled with "Changes closed on Thursday, December 17 at 10:00 am, two days before the visit. A person can still help." | ![](ios/5-past-cutoff.png) |
| 6. With a proposal open, only its dates | pass: the Wednesday, December 23 visit offers only Dana's two dates; "Change the date" is disabled with "Answer Dana’s dates first" | ![](ios/6-proposal-open.png) |
| 7. Two customers on the last place | n/a in the UI; the race test on PostgreSQL in PR #32 | |

## States of "Pick a new date"

| State | Result | How it was reached | Evidence |
| --- | --- | --- | --- |
| Loading | pass: still blocks, no spinner | The proxy held `move-options` 8 s, after a new sign-in so nothing was cached | ![](ios/state-loading.png) |
| Empty | pass: "No open days. Dana has no open days to move to right now. Saturday, December 26 stays booked." | Every day of Dana's filled in the database, then put back from a copy | ![](ios/state-empty.png) |
| Error | pass: three reads, 0.5 s apart, each answered 500, then "We couldn’t load the open days. Your visit hasn’t changed." "Try again" loaded the list once the proxy let reads through | The proxy answered 500 to `move-options`, after a new sign-in | ![](ios/state-error.png) |
| No answer to the move | pass: the proxy let the move reach the API and dropped the answer. The app sent **three requests with one key** (`3468a178…`), 0.55 s apart, then "We didn’t hear back. Try again to make sure it went through." with the picked day kept and the others locked. "Move to Saturday, December 26" sent the same key again; the API answered with its saved response and the screen showed the moved visit. One idempotency key, status 200, one `Visit Moved` | The proxy's drop mode | ![](ios/state-move-no-answer.png) ![](ios/state-move-retry-same-key.png) |
| Offline | **unverified** | The simulator shares the Mac's network, and the app reads NetInfo, as in #31 | — |

The three requests with one key are the native retry that #31 found missing and #34 fixed (`isNetworkError` now accepts expo/fetch's `FetchError`). This is the first time it was seen working on iOS.

## Finding: the error sentence can be out of view

On the iPhone 18 Pro the picker's list is longer than the screen, so "Move to …" is reached by scrolling down. Both the "just taken" sentence and the "didn't hear back" sentence appear above the list, at the top, and the screen stays scrolled to the bottom. After the tap, the customer sees the card marked "Taken" and "Pick a date first", or the locked cards, but not the sentence that says the visit still stands, until they scroll up (`4-taken-marked.png` is what was on screen; `4-taken-message.png` is after scrolling up). The criterion passes, since the card is marked and nothing changed. Whether the sentence should be scrolled into view or sit next to the button is left to the owner; not fixed here.

## Motion with Reduce Motion on

Settings, Accessibility, Motion, Reduce Motion was turned on, the app restarted, and the screen recorded with `simctl io recordVideo`. The recording's frame times looked real this time (bursts at 60 fps), so the GIF keeps them.

- The moved screen has the stitch already drawn in its first frame, and the new date is in place 0.3 s after the tap. The pick itself happened before the recording started, so the picked look's change with Reduce Motion on was not recorded (**unverified** on iOS): ![](ios/rm-moved-stitch.png) ![](ios/15-move-ios-reduced-motion.gif)
- Seen, not a finding against the identity: going from the picker back to the visit still slides sideways, because it is the navigation stack's own transition. `docs/design/identity.md` has no row for screen transitions, and the simulator's "Prefer Cross-Fade Transitions" was off.
- Reduce Motion was turned off again afterwards. The move with Reduce Motion off was not recorded on iOS.
- Haptics: **unverified**, the simulator does not vibrate.

## Sizes and text

- iPhone 17e: two date cards per row, the picked card and the moved screen fit: ![](ios/size-small-picker.png) ![](ios/size-small-moved.png)
- iPhone 17e with Dynamic Type at XXXL (after restarting the app): the heading and the cards grow, nothing is clipped, and the list scrolls: ![](ios/size-small-picker-text-xxxl.png) ![](ios/size-small-moved-text-xxxl.png)
- iPhone 18 Pro Max: ![](ios/size-large-picker.png) ![](ios/size-large-moved.png)
- The date cards are announced as "radio button, checked" or "unchecked" with the full date, and a taken day as "Monday, December 28, taken", disabled.

## Not covered

- Offline, haptics, Android, a release build and a real phone: **unverified**.
- A pro opening a picker link (403) was not walked on iOS.
