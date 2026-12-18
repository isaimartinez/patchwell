# App tests seen failing for #17

Each test was run before the code it covers existed, and failed for the reason below. Commands run in `apps/mobile`. Failures are trimmed to one line.

| Test | Command | Failure seen |
| --- | --- | --- |
| api-client-test: asks for the pro’s days and the reasons to pick from, as the API sends them | `npx jest src/__tests__/api-client-test.ts` | `TypeError: _client.api.rescheduleOptions is not a function` |
| api-client-test: moves a visit for the pro with the reason and the note, and the customer’s move with neither | same | `expect(received).toEqual(expected)`: body was `{ option_id }`, without `reason` and `note` |
| api-client-test: offers dates with the Idempotency-Key, and returns the visit with its new proposal | same | `TypeError: _client.api.proposeDates is not a function` |
| api-client-test: withdraws a proposal with the Idempotency-Key, and returns the visit | same | `TypeError: _client.api.withdrawProposal is not a function` |
| api-client-test: reads the first page of notices, and the next one with the cursor | same | `TypeError: _client.api.listNotifications is not a function` |
| api-client-test: keeps the field errors of a 422 | same | `expect(received).toMatchObject(expected)`: `errors` missing from the ApiError |
| visit-list-test: shows the customer’s notices above the visits, newest first as the API sent them, each tagged "Notice" | `npx jest src/__tests__/visit-list-test.tsx` | `Unable to find an element with role: heading, name: Dana moved your visit to Friday, January 15` |
| visit-list-test: shows the pro a notice about a visit that left their list, even with no visits | same | `Unable to find an element with role: heading, name: Morgan chose another pro` |
| visit-list-test: shows no notice card when there are none | same, with `NoticeList` broken on purpose to draw a "Notice" tag with no notices (reverted) | `expect(received).toBeNull()` on `queryByText('Notice')` |
| visit-list-test: still shows the visits, with nothing in the way, when the notices fail | same, with `NoticeList` broken on purpose to draw `LoadFailed` on an error (reverted) | `expect(received).toBeNull()` on the "Try again" button |
| visit-list-test: does not wait for the notices to show the visits | same, with `NoticeList` broken on purpose to draw still blocks while pending (reverted) | `expect(received).toHaveLength(expected)`: progressbar, expected 0 |
| visit-list-test: the order check of the first notices test | same, with `NoticeList` moved under the visits on purpose (reverted) | `expect(received).toBeLessThan(expected)`: expected < 3, received 11 |
| pro-visit-test: offers "I can’t make …" while the pro can move it inside the window, and opens "When can you come?" | `npx jest src/__tests__/pro-visit-test.tsx` | `Unable to find an element with role: button, name: I can’t make Thursday, January 14` |
| pro-visit-test: offers it too when the pro can only offer other dates | same | `Unable to find an element with role: button, name: I can’t make Thursday, January 14` |
| pro-visit-test: greys it out with the first reason the API gave when both ways are blocked | same | `Unable to find an element with role: button, name: I can’t make Thursday, January 14` |
| pro-visit-test: turns it off offline | same | `Unable to find an element with role: button, name: I can’t make Thursday, January 14` |
| pro-visit-test: shows the pro a visit they moved earlier: the stitch drawn still and "You moved it to …" | same | `Unable to find an element with role: heading, name: You moved it to Friday, January 15` |
| pro-visit-test: shows the customer the move the pro made inside their window, with the reason and the note | same | `Unable to find an element with role: heading, name: Dana moved it to Friday, January 15` |
| pro-visit-test: says "inside your window" only when the API says the new date is | same | `Unable to find an element with role: heading, name: Dana moved it to Friday, January 15` |
| pro-visit-test: draws a visit whose notice is "pro_kept_date" with the API’s words | same | `TypeError: Cannot read properties of undefined (reading 'color')` (no tone for the code) |
| pro-visit-test: leaves it out when the API lists neither way | same, with `CantMake` broken on purpose to draw the button with nothing listed (reverted) | `expect(received).toBeNull()` on the "I can’t make …" button |
| pro-reschedule-test: opens from the visit at its own address, and shows still blocks while the days load | `npx jest src/__tests__/pro-reschedule-test.tsx` | `Unable to find an element with role: heading, name: When can you come?` (the route was `expo-router-unmatched`) |
| pro-reschedule-test: lists the days inside Morgan’s window, the reasons the API sent and the note | same | same |
| pro-reschedule-test: names what is missing on the button, one step at a time, then the move | same | same |
| pro-reschedule-test: moves with one key, the reason and the note, then plays the stitch and "Done" on the visit once | same | same |
| pro-reschedule-test: sends no note when the optional one is left empty | same | same |
| pro-reschedule-test: says "Moving…" and turns everything off while the move is saving | same | same |
| pro-reschedule-test: after no answer, keeps the day, the reason, the note and the key, and sends the same move again | same | same |
| pro-reschedule-test: shows the API’s note error under the field from a 422, and sends the fix with a new key | same | same |
| pro-reschedule-test: marks a day that filled up "Taken", keeps the reason, and lets the pro pick another | same | same |
| pro-reschedule-test: past the cutoff, says why with the API’s reason and offers the way back | same | same |
| pro-reschedule-test: when the move finds the visit closed, takes the days away and shows the API’s reason | same | same |
| pro-reschedule-test: after a 409 approval_required, shows its title, clears the day and loads the days again | same | same |
| pro-reschedule-test: after a 409 visit_changed, shows its title, clears the day and loads the days again | same | same |
| pro-reschedule-test: says the visit still stands when the server fails, and a new tap gets a new key | same | same |
| pro-reschedule-test: says when the pro has no days with room, and what stays booked | same | same |
| pro-reschedule-test: says the days could not load, and tries again | same | same |
| pro-reschedule-test: offline, keeps the days on screen with one offline note and turns everything off | same | same |
| pro-reschedule-test: offline with nothing loaded, says the days show up with signal and asks nothing | same | `Unable to find an element with text: You’re offline. Your days show up when you have signal.` |
| pro-reschedule-test: says a visit that is not theirs is not available, with no retry that cannot work | same | `Unable to find an element with role: heading, name: When can you come?` |
| pro-reschedule-test: tells a pro the API turns away what it says, and the way back | same | same |
| pro-reschedule-test: goes back to the visit from the top bar without moving anything | same | same |
| pro-reschedule-test: asks for a note for any reason the API marks note_required, whatever its code | same | `Unable to find an element with accessibility label: Note for Morgan` (the app still keyed the note on the code `other`) |
| pro-reschedule-test: with reduced motion, the move still saves, and the stitch is drawn while the new date fades in (reduced motion on) | same | same |

Four guard tests passed before the code existed, because they check that something is not drawn: the three visit-list tests marked "broken on purpose" and "leaves it out when the API lists neither way". Each was then seen failing against a version of the code broken on purpose (`NoticeList` or `CantMake`), the break was confirmed in the file first (`grep -c BROKEN`), and then reverted. The order check of the first notices test was proved the same way.

The pro-reschedule tests all first failed on the missing route. After `reschedule.tsx` was written, all 22 passed on the first run. To see some fail on a narrower reason, `reschedule.tsx` was then broken on purpose in three places at once (confirmed with `grep -c BROKEN`, then reverted):

| Break | Tests that failed |
| --- | --- |
| No note error drawn from a 422 | shows the API’s note error under the field from a 422 …: `Unable to find an element with text: Keep the note to 280 characters or fewer.` |
| "Other" with no note no longer asks for one | names what is missing on the button …: `expect(instance).toHaveAccessibleName()` |
| The note sent as typed, not trimmed or null | moves with one key, the reason and the note …: `toMatchObject` on the body; sends no note when the optional one is left empty: `toEqual` on the body |

The other pro-reschedule tests were seen failing only on the missing route.

Last run: `npx jest --ci` in `apps/mobile`: `Tests: 390 passed, 390 total`. `scripts/gate.sh mobile`: `GATE GREEN (only: mobile)`.

## PR D

Offering dates, "Dates sent", taking them back, and rows 6, 9 and 11. Same rules as above.

| Test | Command | Failure seen |
| --- | --- | --- |
| pro-visit-test: shows the pro the dates they sent: the tag, the title, the days and what happens next | `npx jest src/__tests__/pro-visit-test.tsx` | `Unable to find an element with role: heading, name: Dates sent. Thursday, January 14 is still yours.` |
| pro-visit-test: draws no way back while the API does not allow it, even with a withdraw_label | same | same |
| pro-visit-test: takes the dates back with its own key, and shows the date kept | same | `Unable to find an element with role: button, name: I can make Thursday, January 14 after all` |
| pro-visit-test: says "Taking them back…" while the withdraw is saving, and sends it once | same | same |
| pro-visit-test: after no answer, sends the withdraw again with the same key | same | same |
| pro-visit-test: when the dates closed first, shows the visit the API sent and says why | same | same |
| pro-visit-test: says the date still stands when the withdraw fails on the server, and a new tap gets a new key | same | same |
| pro-visit-test: turns the withdraw off offline | same | same |
| pro-visit-test: row 11: keeps "I can’t make …" open and shows why no more dates can be offered | same | `Unable to find an element with text: You’ve offered dates twice for this visit. You can still move it inside Morgan’s window.` |
| pro-visit-test: row 6: shows the pro the day the customer picked, and the day that left their list | same | `Unable to find an element with role: heading, name: Morgan picked Saturday, January 16` |
| pro-visit-test: row 9: tells each side in its own words that the date stands, under the status | same | `Unable to find an element with text: Confirmed` (the notice was drawn as the tag) |
| pro-visit-test: row 9 for the customer: the sentence under the status, with the window still shown | same | `Unable to find an element with text: Confirmed` |
| pro-visit-test: checking the dates sent › asks for the pro’s visit again every 15 seconds while the dates wait for an answer | same | `Unable to find an element with role: heading, name: Dates sent. Thursday, January 14 is still yours.` |
| pro-visit-test: draws the offered days from the API’s parts | same | `Unable to find an element with accessibility label: Saturday, January 16` |
| pro-reschedule-test: lists the other days the API sent as toggles, and lets the pro pick up to three | `npx jest src/__tests__/pro-reschedule-test.tsx` | `Unable to find an element with text: Offer up to three. Morgan picks one.` |
| pro-reschedule-test: an inside pick and outside picks clear each other | same | same |
| pro-reschedule-test: names the offer on the button, and says nothing moves yet | same | same |
| pro-reschedule-test: offers the days with one key, the reason and the note, and shows "Dates sent" on the visit | same | same |
| pro-reschedule-test: says "Sending…" and turns everything off while the offer is saving | same | same |
| pro-reschedule-test: after no answer, keeps the days, the reason and the key, and sends the same offer again | same | same |
| pro-reschedule-test: marks the one day offered "Taken" when it filled up, and lets the pro offer another | same | same |
| pro-reschedule-test: when one of several days filled up, says so, clears the days and loads them again | same | same |
| pro-reschedule-test: when the offers ran out meanwhile, keeps the move inside the window and says why | same | same |
| pro-reschedule-test: when dates are already open, takes the days away and shows the API’s reason | same | same |
| pro-reschedule-test: with only days outside the window, shows those and no window section | same | same |
| pro-reschedule-test: offline turns the other days off | same | same |
| pro-reschedule-test: with reduced motion, the offer still saves (reduced motion on) | same | same |
| motion-test: with reduced motion, a day toggled on among several fades in with reducedFade and nothing grows (reduced motion on) | `npx jest src/__tests__/motion-test.tsx` | `Unable to find an element with role: button, name: Saturday, January 16` (no multi-select mode) |
| pro-visit-test: checking the dates sent › does not ask once the dates are closed | `npx jest src/__tests__/pro-visit-test.tsx`, with the pro's poll broken on purpose to run always (reverted) | `expect(received).toHaveLength(expected)`: expected 1 read of the visit |
| pro-reschedule-test: row 11: with only days inside the window listed, there is no "Other days" | `npx jest src/__tests__/pro-reschedule-test.tsx`, with "Other days" broken on purpose to show with no days (reverted) | `expect(received).toBeNull()`: received the "Other days" label |

The last two are guards: they passed before the code existed, because nothing polled for the pro and nothing drew "Other days". Each was then seen failing against code broken on purpose, confirmed in the file first (`grep -c BROKEN`) and reverted.

One PR D test, "when the dates closed first …", failed after the code was written. The screen was right, but the test checked the heading in the same tick as the 409's title, before React Query's update reached the screen. The check now waits with `findByRole`.

Last run: `scripts/gate.sh mobile`: `GATE GREEN (only: mobile)`, 420 tests. `scripts/gate.sh api`: `GATE GREEN (only: api)`, 633 tests. `node scripts/brand-scan.mjs`: exit 0.
