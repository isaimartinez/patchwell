# UI evidence for #12

The app (Expo web, `npm --prefix apps/mobile run web`) in Chrome, inside a 390 × 844 frame, against the real API of the first PR (`feat/12-visits-api` at `3c3b0fd`, `php artisan serve` on a freshly seeded database). Run on 2026-12-17 between 23:32 and 23:36 UTC, on the app with the review fixes. Screenshots marked "before the fixes" come from the first walk at 23:18 to 23:23 UTC, on screens the fixes did not change.

| Criterion | Result | Screens |
| --- | --- | --- |
| 1. One button per sample person; tapping signs in and opens the list | pass | `1-sign-in.png` (before the fixes), `2-list-customer.png` |
| 2. Own visits, next date first; a pro sees their visits | pass: Dec 18, Dec 23, then Dec 14, 11 and 7, for Morgan and for Dana | `2-list-customer.png`, `2-list-pro.png` |
| 3. The visit drawn from the server's labels and actions | pass. The status words come from the API's `status_label` (added after the review, at the owner's choice). To prove it, the page changed one label in the response, and the app drew the changed words (run at 23:44 UTC on the API at `6ad7ad3`) | `3-status-label-from-api.png`, `5-cancelled.png`, `6-past-cutoff.png` |
| 4. Someone else's or a missing visit | pass: "This visit isn't available." with a way back, at once, with no retries | `4-not-available.png` |
| 5. Row 12: "Nobody came" with only "Ask for a person"; pro read only. Row 13 read only | pass | `5-row-12-customer.png`, `5-row-12-pro.png` (before the fixes), `5-completed-customer.png` (before the fixes), `5-cancelled.png` |
| 6. Row 2: "Change the date" greyed, with the API's reason under it | pass | `6-past-cutoff.png` |
| 7. "Ask for a person" records it; one key per intent | pass, see below | `7-*.png` |
| 8. Empty, loading, error, offline | pass, see below | `8-*.png` |

## Ask for a person (criterion 7)

- The sheet, then "Done. A person will read this. The visit stays as it is.", with no reply time: `7-ask-person-sheet.png`, `7-ask-person-done.png`.
- While sending (the request held for 4 s in the page), "Not now" and the veil were tapped: both were off and the sheet stayed. One request went out with one key, and the database had 1 handoff, 1 `Person Requested` event and 1 idempotency key: `7-sending-cannot-close.png`.
- A lost answer: the page let the request reach the API and then dropped the answer. The sheet said "We couldn't send that" (`7-lost-answer-try-again.png`). "Try again" then sent the same key, and the API answered with the saved response. Four sends carried one key (`6bade8d0…`), and the database had one handoff for that visit and one key with status 201: `7-retry-same-key-done.png`.

## States (criterion 8)

- Empty: Kai, a pro with no visits: `8-empty-pro.png` (before the fixes).
- Loading: still blocks, no spinner: `8-loading.png` (before the fixes).
- Error: the API stopped, "We couldn't load this visit" with "Try again": `8-error.png` (before the fixes; since the fixes only a network error or a 5xx is retried, which `retry-test.ts` covers).
- Offline, simulated by the browser's `offline` event, not a real cut:
  - The list keeps the last data with its time, shows one note, and turns "Sign out" off: `8-offline-list.png`.
  - A visit never loaded shows one note: `8-offline-visit-not-loaded.png`. Before the fixes it showed two.

## Motion and haptics

- Press, enter, the sheet's fade in and out, and `reducedFade` with reduced motion are covered by `motion-test.tsx` and `ask-person-test.tsx`.
- Unverified: reduced motion in the browser (it needs the system setting turned on), and haptics, which only run on iOS and Android. Nothing ran on a phone or a simulator.
- No GIF was recorded: the motion here is seen only in the tests.

## Not covered

- The sign-in loading state: the local API answers too fast to see it.
- A second page of the list: the seed has 5 visits. The app's paging is covered by `visit-list-test.tsx`, the API's by `ListVisitsTest`.
