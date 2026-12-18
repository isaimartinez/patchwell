# App tests of #15 seen failing

Each test was run before the code it covers existed, or with that code broken on purpose and then restored. Commands run in `apps/mobile`. Failures are trimmed to one line.

| Test | Command | Failure seen |
| --- | --- | --- |
| api-client-test: asks for the days a visit can move to, as the API sends them | `npx jest src/__tests__/api-client-test.ts` | `TypeError: _client.api.moveOptions is not a function` |
| api-client-test: moves a visit to the option it is given, with the Idempotency-Key, and returns the moved visit | same | `TypeError: _client.api.moveVisit is not a function` |
| visit-screen-test: shows only actions the app knows (was "never offers a date change yet") | `npx jest src/__tests__/visit-screen-test.tsx` | `expect(instance).toBeEnabled()` — "Change the date" was always disabled |
| visit-screen-test: opens the picker from "Change the date" when the API allows it | same | `Unable to find an element with role: heading, name: Pick a new date` |
| visit-screen-test: turns "Change the date" off offline | same | `expect(instance).toBeEnabled()` — not enabled even online |
| visit-screen-test: shows the pro a visit the customer moved: the stitch, who moved it, and the day that left their list | same | `Unable to find an element with role: heading, name: Morgan moved it to Saturday, January 16` |
| move-test: every test below, before the route existed (first run) | `npx jest src/__tests__/move-test.tsx` | `Unable to find an element with role: heading, name: Pick a new date` (the offline one: `Unable to find an element with text: You’re offline. The open days show up when you have signal.`) |

The rows below were seen failing a second time, after the screen existed: each behavior was broken on purpose in one file, the change to that file was confirmed with `cmp`, the test file was run, and the file was restored from a copy and compared again.

| Test | What was broken | Failure seen |
| --- | --- | --- |
| move-test: opens from the visit at its own address, and shows still blocks while the days load | loading drew nothing instead of `DayBlocks` | `Unable to find an element with accessibility label: Loading the open days` |
| move-test: lists the open days as a radio group, drawn from the API’s parts, under what stays booked | (first run only; then it failed once on `getByRole('radiogroup')`, which RNTL cannot find on a non-accessible View, and the test now finds the group by its label and checks its role) | `Unable to find an element with role: radiogroup, name: Open days` |
| move-test: says when the pro has no open days, and what stays booked | the empty branch never matched | `Unable to find an element with text: No open days` |
| move-test: asks for a date first, then names it on the button, with a pick haptic | `hapticPicked()` removed | `expect(jest.fn()).toHaveBeenCalledTimes(expected)` Expected 1, Received 0 |
| move-test: says "Moving…" and turns the days off while the move is saving | chips not disabled while busy | `expect(instance).toBeDisabled()` Received instance is not disabled |
| move-test: moves with one key, goes back to the visit, and plays the stitch there once | `takeJustMoved` kept the id (`has` instead of `delete`) | `Unable to find an element with role: heading, name: Saturday, January 16` (the later visit still said "Done") |
| same | the options query not disabled after the move | `expect(received).toHaveLength(expected)` Expected length 1, Received length 2 (`GET /visits/v1/move-options` asked again) |
| move-test: opened from a link, lands on the visit after the move | with nothing to go back to, replaced with `/visits` | `Unable to find an element with text: Done. Dana is coming Saturday, January 16.` |
| move-test: marks a day that filled up "Taken", keeps the list and the visit, and lets the customer pick another | the id not added to `taken` | `Unable to find an element with role: radio, name: Saturday, January 16, taken` |
| move-test: when the visit can no longer move, says why with the API’s reason and offers the way back | the note used the problem title, not the `change_date` blocked label | `Unable to find an element with text: Changes closed on Tuesday, January 12 at 10:00 am, two days before the visit. A person can still help.` |
| move-test: when the move finds the visit closed, takes the chips away and shows the title it sent | `visit_not_movable` handled as any other 409 | `Found multiple elements with role: radio` (the chips stayed) |
| move-test: after any other 409, shows its title, clears the pick and loads the days again | `options.refetch()` removed | `expect(received).toHaveLength(expected)` Expected length 2, Received length 1 |
| move-test: says the visit still stands when the server fails, and a new tap gets a new key | the `stillStands` note removed | `Unable to find an element with text: We couldn’t save that. Your Thursday, January 14 visit still stands. Try again, or ask for a person.` |
| move-test: after no answer, keeps the day and the key, locks the other days, and sends the same move again | `useChange` made a new key on every send (`=` instead of `??=`) | `expect(received).toBe(expected)` Expected 1, Received 2 (distinct keys) |
| move-test: says the days could not load, and tries again | Try again did not refetch the days | `Unable to find an element with text: These are the days Dana has open. Thursday, January 14 stays booked until you move it.` |
| move-test: offline, keeps the days on screen with one offline note and turns the move off | chips not disabled offline | `expect(instance).toBeDisabled()` Received instance is not disabled |
| move-test: offline with nothing loaded, says the days show up with signal and asks nothing | (first run only) | `Unable to find an element with text: You’re offline. The open days show up when you have signal.` |
| move-test: goes back to the visit from the top bar without moving anything | the back link replaced with `/visits` | `expect(received).toHavePathname(expected)` Expected "/visits/v1", Received "/visits" |
| move-test: with reduced motion, the move still saves, and the stitch is drawn while the new date fades in (reduced motion on) | `MovedStitch` drew even with reduced motion (`draws = play`) | `expect(instance).toHaveStyle()` Expected width "100%", Received width "0%" |
| visit-screen-test: turns "Change the date" off offline | `!online` removed from the button’s `disabled` | `expect(instance).toBeDisabled()` Received instance is not disabled |
| visit-screen-test: shows the customer a visit they moved earlier as the normal visit | the pro’s row 4 shown for any role (passed before the change, since it guards existing behavior; this is its failing run) | `Unable to find an element with role: heading, name: Saturday, January 16` |
| After the browser walk: move-test "asks for the open days again each time it opens, so a day filled meanwhile is gone" | before `staleTime: 0` on the open days, the app's default of 30 s applied | `Expected length: 2` `Received length: 1`: the second opening showed the first list without asking the API |
| After review: move-test "when Dana proposed dates meanwhile, says so with the API's reason instead of a taken day" | every 409 `option_unavailable` drawn as a taken day | `Unable to find an element with text: Answer Dana's dates first` |
| After review: move-test "after no answer, still sends the same move when the open days come back without that day" | the button read the picked day from the current list | `Expected instance to have accessible name: Move to Saturday, January 16` `Received:` (empty). A first version passed because it asserted before the new list was drawn; it now waits for the list to change first |
| After review: move-test "when the customer leaves while it saves, the move lands without taking them anywhere or playing later" | (a) the focus check in `onDone` disabled (`if (false && ...)`, line count confirmed, file restored and compared with `cmp`); (b) `moving` removed from "Change the date" | (a) `Unable to find an element with role: heading, name: Saturday, January 16`: the late answer sent the customer back to the list. (b) `Received instance is not disabled` |
| After review: move-test "after the move, lands on that visit even when the picker was opened over another screen" | `back()` with `router.back()` | `Unable to find an element with text: Done. Dana is coming Saturday, January 16.`: it landed on the list |
| After review: move-test "says a visit that is not theirs is not available, with no retry that cannot work" | no 404 state in the picker | `Unable to find an element with text: This visit isn't available.` |
| After review: move-test "tells a pro who opens the picker from a link what the API says, and the way back" | no 403 state in the picker | `Unable to find an element with text: Only the customer can change the date.` |
| After review: motion-test "a day that turns "Taken" fades its new label in over duration.state" | "Taken" drawn at once | `Unable to find an element with testID: taken-po_16` |
