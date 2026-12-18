# Mobile tests of #13 seen failing

Each test was run before the code it covers existed, or with that code broken on purpose and then restored. Commands run in `apps/mobile`. Failures are trimmed to one line.

| Test | Command | Failure seen |
| --- | --- | --- |
| visit-list-test: marks a visit with an open proposal in the words the API sent | `npx jest src/__tests__/visit-list-test.tsx -t "open proposal"` | `TypeError: Cannot read properties of undefined (reading 'color')` (no tone for the `answer_needed` notice) |
| proposal-test: shows the reason and note first, then the dates, then the deadline and what happens with no answer | `npx jest src/__tests__/proposal-test.tsx` | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: says one date plainly when only one is offered | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: asks for a date first, then names it on the button, with a pick haptic | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: moves the visit with one key, then joins both dates with the stitch and a haptic | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: turns both answers off while the move is saving | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: sends a lost move again with the same key | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: draws the visit the 409 sent when the dates closed first, and says nothing moved | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: says the visit still stands when the server fails, and a new tap gets a new key | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: turns both answers off offline, with one offline note | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: offers no answer the API does not list | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: with reduced motion, the move still saves and the dates are joined | same | `Unable to find an element with text: Dana can’t make Thursday, January 14` |
| proposal-test: asks for the visit again every 15 seconds while the proposal is open | same | `TypeError: Cannot read properties of undefined (reading 'proposal')` (no `poll` in `src/theme/requests.ts`) |
| decline-test: the first tap only opens a sheet that says what stays and what is not certain | `npx jest src/__tests__/decline-test.tsx` | `Unable to find an element with role: button, name: Ask for another pro` |
| decline-test: "Keep Dana’s dates" closes the sheet and sends nothing | same | `Unable to find an element with role: button, name: Ask for another pro` |
| decline-test: the sheet’s button declines with a key, then shows the visit the API returned | same | `Unable to find an element with role: button, name: Ask for another pro` |
| decline-test: cannot be closed or tapped again while it is sending | same | `Unable to find an element with role: button, name: Ask for another pro` |
| decline-test: draws the visit the 409 sent when the dates closed first | same | `Unable to find an element with role: button, name: Ask for another pro` |
| decline-test: says offline that it needs signal, with the button off | same | `Unable to find an element with role: button, name: Ask for another pro` |
| decline-test: with reduced motion, the sheet only fades and the decline still works | same | `Unable to find an element with role: button, name: Ask for another pro` |
| motion-test: the decline sheet fades out over duration.quick when it closes (reduced motion: false, true) | `npx jest src/__tests__/motion-test.tsx` (components stubbed to return null) | `Unable to find an element with testID: decline-overlay` |
| motion-test: the stitch draws from the old date to the new one in duration.state, then the new date fills | same | `Unable to find an element with testID: stitch-thread` |
| motion-test: with reduced motion, the stitch is already drawn and the new date fades in with reducedFade | same | `Unable to find an element with testID: stitch-thread` |
| motion-test: the stitch does not play when the visit was already moved | same | `Unable to find an element with testID: stitch-thread` |
| motion-test: a picked date fills in duration.state and its check grows from 0.6 | same | `Unable to find an element with testID: pick-check` |
| motion-test: with reduced motion, the picked look fades in with reducedFade and nothing grows | same | `Unable to find an element with testID: pick-check` |

These were written after the code, or passed before a specific guard existed, so each was seen failing by breaking that guard on purpose (the file was checked to contain the change), then restored and seen passing.

| Test | Command | Code broken on purpose | Failure seen |
| --- | --- | --- | --- |
| proposal-test: keeps the key for the same date after no answer, and a different date gets a new key | `npx jest src/__tests__/proposal-test.tsx -t "different date"` | `accept.forget()` removed from picking a date in `src/app/visits/[id].tsx` | `Expected: not "34cc6e8e-…"` (the second date reused the first date's key) |
| proposal-test: stops asking once nothing is open | `npx jest src/__tests__/proposal-test.tsx -t "stops asking"` | `refetchInterval` returned `poll.proposal` with no open proposal | `Expected length: 1, Received length: 2` |
| proposal-test: offers no answer the API does not list | `npx jest src/__tests__/proposal-test.tsx -t "does not list"` | `onPick` passed whether or not `accept_proposal` was allowed | `Found multiple elements with role: radio` |
| decline-test: the first tap only opens a sheet that says what stays and what is not certain | `npx jest src/__tests__/decline-test.tsx -t "first tap only opens"` | the screen's "Ask for another pro" called `decline.send()` instead of opening the sheet | `Unable to find an element with testID: decline-sheet` |
| proposal-test: turns both answers off offline, with one offline note | `npx jest src/__tests__/proposal-test.tsx -t "offline note"` | `!online` removed from the "Ask for another pro" button | `Received instance is not disabled` |
| proposal-test: draws the stitch from the start after the API returned the moved visit, and still otherwise | `npx jest src/__tests__/proposal-test.tsx -t "draws the stitch from the start"` | `play={false}` on `MovedStitch` | `- width: "0%" + width: "100%"` |
| decline: the sheet's button declines, then shows the visit the API returned (changed: also the `looking_for_pro` sentence) | `npx jest src/__tests__/decline-test.tsx` | TypeError: Cannot read properties of undefined (reading 'color'): no tone for the new notice code |
| visit list: shows "Looking for a pro" on a visit whose customer asked for another pro (new) | `npx jest src/__tests__/visit-list-test.tsx` | TypeError: Cannot read properties of undefined (reading 'color') |

## After review

The fixes from the review of the app work. Each new or changed test was run against the code as it was before the fix, in `apps/mobile` of the `feat/13-visits-app` worktree.

| Test | Command | Failure seen |
| --- | --- | --- |
| proposal-test: shows the reason and note first, then the dates, … (changed: chips drawn from `parts`) | `npx jest src/__tests__/proposal-test.tsx` | `expect(exactly('Sat')).toBeGreaterThan(…)`, `Received: -1` |
| proposal-test: names the pro by the first name the API sent (new) | same | `Unable to find an element with text: Pick one. Mary Ann can come any of these days.` |
| proposal-test: draws each date from its parts: the weekday, the day, then the month or "Picked" (new) | same | `Unable to find an element with text: Sat` |
| proposal-test: shows a visit the customer moved earlier as the normal visit, without "Done" or the stitch (new) | same | `Unable to find an element with role: heading, name: Saturday, January 16` |
| proposal-test: retries the intent it started with, even when the visit on screen changed in between (new) | same | `- "/proposals/p1/accept" + "/proposals//accept"`, `- "option_id": "po_16" + "option_id": ""` |
| proposal-test: after no answer, keeps the date and the key, locks the other answer, and does not claim the visit stands (replaces "a different date gets a new key") | same | `Unable to find an element with text: We didn’t hear back. Try again to make sure it went through.` |
| proposal-test: draws a 409 visit whose proposal is still pending but cannot be answered as the normal visit (new) | same | `Unable to find an element with role: heading, name: Thursday, January 14` |
| proposal-test: turns both answers off offline, with one offline note, and greys the dates (changed) | same | `expect(instance).toHaveStyle()` on `backgroundColor: colors.disabled` |
| proposal-test: shows a proposal past its deadline, which the API lets nobody answer, as the normal visit (replaces "offers no answer the API does not list") | same | `Unable to find an element with role: heading, name: Thursday, January 14` |
| proposal-test: checking the proposal › does not ask for a proposal past its deadline (new) | same | `Expected length: 1, Received length: 2` |
| proposal-test: checking the proposal › pauses while the move is saving (new) | same | `Received length: 2` (expected 1) |
| proposal-test: checking the proposal › stops after a 409 whose visit cannot be answered any more (new) | same | `expect(gets(calls)).toHaveLength(before)` failed: the poll went on |
| decline-test: names the pro by the first name the API sent (new) | `npx jest src/__tests__/decline-test.tsx` | `Unable to find an element with role: button, name: Keep Mary Ann’s dates` |
| decline-test: draws "Looking for a pro": the tag, the date, the API’s sentence as plain text, then what to expect (new) | same | `Unable to find an element with text: You don’t have to do anything. The new pro’s name will show up here.` |
| decline-test: after no answer, keeps the key, says so without claiming the visit stands, and locks the dates (new) | same | `Unable to find an element with text: We didn’t hear back. Try again to make sure it went through.` |
| decline-test: keeps its words while it fades out, even when the visit behind it changed (new) | same | `Unable to find an element with text: Thursday, January 14 stays booked. Dana leaves this visit …` |
| motion-test: the stitch draws from the old date to the new one … (changed: the thread's opacity starts at 0) | `npx jest src/__tests__/motion-test.tsx` | `Expected: 0, Received: undefined` |
| motion-test: with reduced motion, the stitch is already drawn … (changed: thread opacity 1) | same | `Expected: 1, Received: undefined` |
| motion-test: the stitch does not play when the visit was already moved (changed: thread opacity 1) | same | `Expected: 1, Received: undefined` |
| motion-test: a picked date fills in duration.state and its check grows from 0.6 (changed: `pickCheckFrom` from `motion.ts`) | same | `expect(pickCheckFrom).toBe(0.6)`: `Expected: 0.6, Received: undefined` |

These new tests passed against the code before the fix as well, so each was seen failing by breaking the guard it covers (the file was checked to contain the change), then restored. All 162 tests pass after restoring.

| Test | Command | Code broken on purpose | Failure seen |
| --- | --- | --- | --- |
| proposal-test: checking the proposal › stops after the move was saved | `npx jest src/__tests__/proposal-test.tsx src/__tests__/decline-test.tsx -t "stops after the (move\|decline) was saved"` | `refetchInterval` polled whenever no answer was saving, whether or not the API lists an answer | `expect(gets(calls)).toHaveLength(before)` failed |
| decline-test: checking the proposal › stops after the decline was saved | same | same | `Expected length: 1, Received length: 2` |
| proposal-test: clears the key after a 4xx answer, so the next tap is a new request | `npx jest src/__tests__/proposal-test.tsx -t "4xx"` | `intent.current = null` removed from the API-error branch of `useChange` | `- "option_id": "po_18" + "option_id": "po_16"` (the old intent was sent again) |
| decline-test: checking the proposal › closes the sheet when a check finds the proposal closed | `npx jest src/__tests__/decline-test.tsx -t "closes the sheet when a check"` | the decline sheet's `visible` no longer required an answerable proposal | `expect(...).toBeNull()`, received the `decline-sheet` view |
