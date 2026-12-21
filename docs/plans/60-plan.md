# Plan for #60: Demo-day app fixes: the pro's picker, the stale list and the false offline

Status: approved by the project owner in chat on 2026-12-21. Step 1 changed on the owner's choice in chat the same day (see "Change after approval").

## Change after approval
In the browser, from the top of the list a pick after a failure no longer moved the days. Scrolled to the very end, it still did: the sentence leaving the bar made the scroll area taller, and the browser pulled the days down 84 px. The owner chose to keep the sentence until the next send, since each one is still true after a new pick, so the bar never shrinks on a pick. With that, the first pick still adds the "Nothing moves yet" line, and Chrome's scroll anchoring moved the days up 52 px at the end of the scroll. The picker now sets `overflow-anchor: none` on the web, which React Native does not have. Both changes have a test seen failing first.

The review then found the bar could still shrink: on a send, on clearing the only pick, and when the status line swaps for a shorter one. Within the owner's choice that the days never move, the bar now keeps the tallest height it had on the screen (`docs/evidence/60/review.md`).

## Summary
Four app-only changes in `apps/mobile`, no API change. The pro's picker shows its failure sentence in the bar with the button, as #46 did for the customer's picker, so clearing it no longer moves the days. The visit list asks for its visits and notices again each time the person comes back to it. The five screens that read a paused request as offline say "You're offline" only when the device is offline, and show their loading blocks while a background tab holds a retry. If it stays small, a several-day `option_unavailable` keeps the picks that are still listed.

## Unknowns
- **Where the pro's failure sentence goes.** #46 moved the customer's sentence to just above its button, at the end of the scroll, and scrolls to it. The pro's picker already has a bar fixed under the scroll with the line "This moves right away…" and the button. Assumption: the sentence goes in that bar, above the button, so it is in view without a scroll and its coming and going never moves the days. The "No days with room" screen has no bar and no days, so its sentence stays where it is.
- **What "comes back to the list" means.** Assumption: any return to the list screen from a screen pushed over it (the top bar's "Visits", the back gesture, "Back to your visits"), not the first time it opens. Each return asks for the visits (all loaded pages) and the notices again, whatever `staleTime` says. The rows on screen stay while the new ones load.
- **What to show when a background tab holds a retry.** Assumption: the screen's loading blocks, the same as while the first request runs, since the request is still running from the person's side. Once the tab is in front, React Query runs the retries and the screen shows the data or its error.
- **Criterion 5 (the old `dates_offered` notice).** A notice's title and body are written by the API when it is made (`NotificationResource`), and nothing in the app knows a later notice closes an earlier one. Showing it as closed is a rule about notices, so it belongs in the API. Assumption: left out of this ticket, and the PR says so.
- **Criterion 4's sentence.** The API's 409 does not say which of several days is gone. Assumption: the picks stay, the days are asked for again, and the one the API no longer lists drops out of the picks; the sentence stays the API's title. If the API still listed the full day, a new tap would get the same 409 and nothing would be sent twice.

## Risks
- **The bar grows and shrinks under the scroll.** When the sentence leaves the bar, the scroll area gets taller. If the person is scrolled to the very end, the browser can pull the content down by that height. Picking a day happens near the top, so this is unlikely to land under a finger. Guard: the browser check measures a day's position before and after the pick, once from the top and once scrolled to the end, and the PR says what it saw.
- **A Jest test cannot see layout.** It can only see where the sentence sits in the tree. Guard: the test checks that the sentence is inside the bar and not above the days, it is seen failing first, and the browser check measures the grid's position with `getBoundingClientRect` before and after the pick.
- **Refetching on every return costs a request each time.** Two small GETs per return, which the API already serves on each opening. No polling is added.
- **`focusManager` is global.** A test that sets the page unfocused could leak into the next. Guard: `jest-setup-after-env.js` resets it after each test, like `onlineManager`.
- **Real offline must still say offline.** Guard: the existing offline tests for the list, the visit and the pro's days stay green, and new ones cover the customer's days and the chat.
- **The live demo deploys on merge.** Guard: the gate is green, every screen touched is walked in the browser against the real API, and the PR lists what was not checked.

## Steps
1. **Mobile: the pro's failure sentence sits in the bar above the button.** Move `{failure ? <Note …/> : null}` from above the days into the bar in `reschedule.tsx`, before the "This moves right away…" or "Nothing moves yet…" line, inside a `View` with `testID="reschedule-bar"`. The `Note` keeps its drop-in, a fade with reduced motion. Files: `apps/mobile/src/app/visits/[id]/reschedule.tsx`. Tests first: `apps/mobile/src/__tests__/pro-reschedule-test.tsx`. Criteria: 1.
2. **Mobile: the list asks again on each return.** In `visits/index.tsx`, a `useFocusEffect` that skips the first focus and then invalidates `['visits']` and `['notifications']`. Files: `apps/mobile/src/app/visits/index.tsx`. Tests first: `apps/mobile/src/__tests__/visit-list-test.tsx`. Criteria: 2.
3. **Mobile: offline only when offline.** A helper `waitsForSignal(query, online)` in `src/query.ts`: nothing loaded, the request paused, and the device offline. The list, the visit, the customer's picker, the pro's picker and the chat use it instead of reading `fetchStatus === 'paused'`. Reset `focusManager` after each test. Files: `apps/mobile/src/query.ts`, `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/app/visits/[id]/move.tsx`, `apps/mobile/src/app/visits/[id]/reschedule.tsx`, `apps/mobile/src/app/visits/[id]/assistant.tsx`, `apps/mobile/jest-setup-after-env.js`. Tests first: `apps/mobile/src/__tests__/offline-test.tsx`. Criteria: 3.
4. **Mobile, if it stays small: a several-day `option_unavailable` keeps the picks.** In `onClosed`, the picks are cleared only when the 409 is not `option_unavailable` with several days; the reload drops the day that is gone. Files: `apps/mobile/src/app/visits/[id]/reschedule.tsx`. Tests first: `apps/mobile/src/__tests__/pro-reschedule-test.tsx` (the existing "when one of several days filled up" test changes). Criteria: 4.
5. **Gate.** `scripts/gate.sh` green. Criteria: 1, 2, 3, 4.
6. **Evidence in the browser.** The Expo web app against the API on a fresh `migrate:fresh --seed`, in Claude in Chrome at 390 × 844. Criterion 1: fill a day from the database, tap, then pick another day; a day's position read before and after the pick, and the offer that went out. Criterion 2: two signed-in frames side by side as in `docs/evidence/17/ui-d.md`; the pro goes back to the list after the customer answered. Criterion 3: a visit opened from a background tab with the API stopped: the page text while hidden, then the screen once the tab is in front. Criterion 4: the two-day 409. Reduced motion: the Jest test. Files: `docs/evidence/60/ui.md`, `docs/evidence/60/ui/*.png`, `docs/evidence/60/tests-seen-failing.md`, `docs/evidence/60/timeline.md`. Criteria: 1, 2, 3, 4.

## Files to touch
- `apps/mobile/src/app/visits/[id]/reschedule.tsx`: where the failure sentence sits, the offline check, and criterion 4.
- `apps/mobile/src/app/visits/index.tsx`: ask again on return, and the offline check.
- `apps/mobile/src/app/visits/[id]/index.tsx`, `move.tsx`, `assistant.tsx`: the offline check.
- `apps/mobile/src/query.ts`: `waitsForSignal`.
- `apps/mobile/jest-setup-after-env.js`: reset `focusManager` after each test.
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx`, `visit-list-test.tsx`, `offline-test.tsx`: the tests below.
- `docs/evidence/60/` (new): the browser evidence, the tests seen failing and the timeline.
- `docs/STATUS.md`: the Open question about the false offline closes.

## Tests to write
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx`: after a taken day, the sentence is in the bar with the button and not above the days; after no answer, the same (criterion 1).
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx`: with reduced motion, the sentence in the bar only fades in (criterion 1).
- `apps/mobile/src/__tests__/visit-list-test.tsx`: the pro opens a visit and goes back with "Visits"; the list and the notices are asked for again and show the new status and notice (criterion 2).
- `apps/mobile/src/__tests__/offline-test.tsx`: for the list, the visit, the customer's days, the pro's days and the chat, a request that fails while the page is not focused shows the loading blocks and not "You're offline"; once focused, the error shows (criterion 3).
- `apps/mobile/src/__tests__/offline-test.tsx`: the customer's days and the chat, opened offline, still say "You're offline" (criterion 3).
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx`: when one of two days filled up, the other stays picked after the reload and the offer sends only it (criterion 4).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 5, 6 | `apps/mobile/src/__tests__/pro-reschedule-test.tsx` |
| 2 | 2, 5, 6 | `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 3 | 3, 5, 6 | `apps/mobile/src/__tests__/offline-test.tsx` |
| 4 | 4, 5, 6 | `apps/mobile/src/__tests__/pro-reschedule-test.tsx` |

## Analytics events
- None. No new feature and no new event.

## Out of scope
- Criterion 5, the old `dates_offered` notice that reads as open after a withdraw: it needs the API to mark or rewrite a notice, so it gets its own ticket after the demo.
- The API's generic "That day is not available." for several days, which does not name the day.
- Any API change. Native builds, Android and haptics.
