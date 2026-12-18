# iOS evidence for #12

`main` at `c5c2b12`, a Debug build from `expo prebuild` (the `ios/` folder is generated and ignored by git) with CocoaPods 1.16.2 and Xcode 27.1, run on the iOS Simulator (iOS 27.0). Metro served the JavaScript. The API was `php artisan serve` on a freshly seeded database. Run on 2026-12-18 between 03:36 and 03:50 UTC. No app code was changed.

Faults were made from outside the app. The app's `EXPO_PUBLIC_API_URL` pointed at a small local proxy in front of the API, which could hold a request, answer 500, or let a request reach the API and then close the connection with no answer. The proxy logged every request with its `Idempotency-Key`.

Devices: iPhone 18 Pro (402 × 874 pt) for the walk, iPhone 17e (390 × 844 pt) and iPhone 18 Pro Max (440 × 956 pt) for sizes. Screenshots are scaled to 900 px tall.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. One button per sample person; tapping signs in and opens the list | pass | ![](ios/1-sign-in.png) ![](ios/2-list-customer.png) |
| 2. Own visits, next date first; a pro sees their visits | pass: Dec 18, 22, 23, then 14, 11 and 7, for Morgan and for Dana. The list scrolls | ![](ios/2-list-customer-scrolled.png) ![](ios/2-list-pro.png) |
| 3. The visit drawn from the server's labels and actions | pass for the seeded labels. The check that changes one label in the response was not repeated on iOS (unverified here; it passed on web) | ![](ios/6-past-cutoff.png) ![](ios/5-cancelled.png) |
| 4. Someone else's or a missing visit | pass: "This visit isn't available." with a way back. Opened by the link `patchwell://visits/<id>`. Two reads, 0.3 s apart, not three: the second one likely came from the app returning to the front after the system's "Open in Patchwell?" prompt | ![](ios/4-not-available.png) |
| 5. Row 12: "Nobody came" with only "Ask for a person"; pro read only. Row 13 read only | pass | ![](ios/5-row-12-customer.png) ![](ios/5-row-12-pro.png) ![](ios/5-completed-customer.png) ![](ios/5-cancelled.png) |
| 6. Row 2: "Change the date" greyed, with the API's reason under it | pass | ![](ios/6-past-cutoff.png) |
| 7. "Ask for a person" records it; one key per intent | pass, with one failure in the automatic retry, see below | `ios/7-*.png` |
| 8. Empty, loading, error, offline | pass for empty, loading and error. Offline unverified, see below | `ios/8-*.png` |

## Ask for a person (criterion 7)

- The sheet, then "Done. A person will read this. The visit stays as it is.": ![](ios/7-ask-person-sheet.png) ![](ios/7-ask-person-done.png)
- While sending (the proxy held the request 6 s), "Not now" and the veil were tapped. Both buttons read "Sending…" and "Not now" as disabled, and the sheet stayed. One request went out: ![](ios/7-sending-cannot-close.png)
- A lost answer: the request reached the API and the proxy closed the connection. The sheet said "We couldn't send that. The visit stays as it is. Try again." ![](ios/7-lost-answer-try-again.png) "Ask for a person" again sent the same key (`0e0c4765…`), and the API answered with the saved response: ![](ios/7-retry-same-key-done.png) The database had one handoff per visit, two keys, both 201, and two `Person Requested` events for the two visits.
- **Fail: no automatic retry on iOS.** The app is meant to retry a change that got no answer twice, 500 ms apart, with the same key (`src/api/retry.ts`). On web the same case sent four requests with one key. On iOS the proxy saw one request, then nothing until the tap on "Try again". The cause, read from the code and not run: on iOS and Android, Expo SDK 58 replaces the global `fetch` with `expo/fetch` (`node_modules/expo/src/winter/runtime.native.ts`), which fails with `FetchError`, a plain `Error`. `isNetworkError` (`src/api/errors.ts`) only accepts a `TypeError`, so `retryChange` and `retryRead` never retry a lost connection on a phone. The screen still says "didn't hear back", because that branch only checks that the error is not an `ApiError`. `retry-test.ts` passes because it builds a `TypeError`. Reported to the orchestrator; not fixed in this PR.

## States (criterion 8)

- Empty: Kai, a pro with no visits: ![](ios/8-empty-pro.png)
- Loading: still blocks, no spinner, while the proxy held the list for 5 s: ![](ios/8-loading.png)
- Error: the proxy answered 500 to every read. The app tried three times, 0.5 s apart, then showed "We couldn't load your visits. Nothing about them has changed." with "Try again", which loaded the list once the proxy let reads through: ![](ios/8-error.png)
- Offline: **unverified.** On iOS the app reads the network state from NetInfo, and the simulator shares the Mac's network, so a real cut would take the Mac offline. A stopped API is not the same thing: NetInfo still says online.

## Motion with Reduce Motion on

Settings, Accessibility, Motion, Reduce Motion was turned on in the simulator, the app restarted, and the screen recorded with `simctl io recordVideo`. The "Ask for a person" sheet appeared and left in place with a fade and no slide, in under 0.4 s each way (frames read from the recording): ![](ios/rm-ask-person-sheet.png) Reduce Motion was turned off again afterwards. The sheet's motion with Reduce Motion off was not recorded.

## Look, text size and touch targets

- The Glass tokens on iOS: the colors, the Geist and Geist Mono fonts, the cards and the status chips match the web screens of #12 and #13. The frosted glass layer itself is not built yet (`expo-blur` is not installed, `docs/design/identity.md`), so there was no blur to check.
- Touch targets, from the accessibility frames in points: the smallest is "‹ Visits" and "Sign out", 48 pt tall on all three phones (iPhone 18 Pro Max rounds to 47.5). Full-width buttons are 56 pt tall, list cards 150 pt or more.
- Text size: Dynamic Type at the largest standard size (XXXL) on the iPhone 17e. Text grows, wraps and scrolls; nothing was clipped: ![](ios/size-small-sign-in-text-xxxl.png) ![](ios/size-small-list-text-xxxl.png) ![](ios/size-small-visit-text-xxxl.png) The point size of the smallest text was not measured on iOS (on web it is 15 px).
- Small and large phones, default text size: ![](ios/size-small-list.png) ![](ios/size-large-list.png)

## Seen on the way

- The list scrolls under the status bar with nothing behind the clock, because the header is not a floating layer yet (`2-list-customer-scrolled.png`).
- The Debug build shows React Native's warning toast "Open debugger to view warnings" for `Sending onAnimatedValueUpdate with no listeners registered`. It covers the bottom 48 pt in some screenshots and is not in a release build.

## Not covered

- Haptics: the simulator does not vibrate.
- Android: no emulator was run.
- A release build, and a real phone.
