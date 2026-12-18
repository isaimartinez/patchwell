# Review of #15

PR B, the app (`feat/15-move-app`, against `feat/15-move-api`). Three reviewers: correctness, architecture, integration. Every finding was checked against the code. One more finding came from the browser walk.

## Confirmed
### High
- None.
### Medium
- `apps/mobile/src/app/visits/[id]/move.tsx:95` (all three reviewers): every 409 `option_unavailable` was drawn as "<day> was just taken", but the API also answers it when a proposal opened meanwhile (rule 11) or for a day this visit was not offered. Failure: Dana proposes while Morgan has the picker open; Morgan taps a day, is told it was taken, and each later pick is greyed as "Taken", while the visit in the 409 says "Answer Dana's dates first". Fixed in 818bad7: a taken day only while the visit can still move; otherwise the API's blocked reason with "Back to the visit".
- `apps/mobile/src/app/visits/[id]/move.tsx:117` (correctness and architecture): after no answer, the day to send again was read from the current list. Failure: the move was saved without an answer; a fresh list (focus or reconnect, and with `staleTime: 0` from the browser walk) leaves that day out, so the button reads "Pick a date first", the days stay locked and the open intent can never be sent. Fixed in 818bad7: the sent day is kept for the button while the intent is open.
- `apps/mobile/src/app/visits/[id]/move.tsx:88` (correctness and integration): `onDone` runs after the picker is gone. Failure: the customer taps "Move to …", then "Visit"; the late 200 pops the visit and leaves them on the list, and "Done" with the stitch plays the next time they open the visit. Also, "Change the date" stayed enabled, so a second move with a new key could start while the first was out. Fixed in 818bad7: a late answer updates the visit and nothing else, and "Change the date" waits while a move is out.
- `apps/mobile/src/app/visits/[id]/move.tsx:69` (browser walk): the open days used the app's 30 s `staleTime`. Failure: opening the picker again within 30 s showed the earlier list, with a day filled meanwhile still open until the move answered "Taken". Fixed in bbd7f32.
### Low
- `apps/mobile/src/app/visits/[id]/move.tsx:74` (architecture): `back()` went to whatever screen came before. Failure: a picker opened from a link over the list returned to the list after the move, and "Done" played later on the visit. Fixed in 818bad7: `router.dismissTo` the visit.
- `apps/mobile/src/app/visits/[id]/move.tsx:204` (all three reviewers): a 404 or the pro's 403 on the open days showed "We couldn't load the open days" with a "Try again" that can never work. Failure: a pro or a stranger opening a picker link retries forever. Fixed in 818bad7: "This visit isn't available." for 404 and the API's title for 403, each with a way back.
- `apps/mobile/src/components/proposal-options.tsx:157` (architecture): "Taken" replaced the month with no motion, while `identity.md` asks status changes to fade in over `state`. Failure: the day's status jumps with no motion, in both modes. Fixed in ea81aa6 with an `Enter` kind `status`; reduced motion uses `reducedFade` as every `Enter` does.

## Dismissed
- `apps/mobile/src/app/visits/[id]/move.tsx:143` (architecture): offline after a failed load, "Try again" pauses with no word. Reason: the same as the visit screen on `main`, where a paused retry keeps the error card; the offline banner needs data to date. Not made worse here.
- `apps/mobile/src/components/blocks.tsx:52` (architecture): `width: '90%'` typed in a component. Reason: a proportion, not a size or color from the theme, and the same as `VisitBlocks` on `main`.
- The diff size (architecture): about 960 added lines. Reason: the approved plan splits the ticket in two PRs; about half are tests and fixtures.
- `apps/mobile/src/app/visits/[id]/move.tsx:143` (correctness): past the cutoff the screen shows the reason with "Back to the visit" instead of going back on its own, as the plan's step 8 words it. Reason: the plan's criterion 5 asks for the reason to show; leaving on its own would hide it. The plan's wording is loose, the behavior is the intended one.

## Fixes applied
- bbd7f32 fix(mobile): ask for the open days each time the picker opens
- ea81aa6 fix(mobile): fade "Taken" in like any other status change
- 818bad7 fix(mobile): picker answers what the API means, after no answer and after leaving

After the fixes, on 818bad7: 194 Jest tests pass, ESLint and `tsc` clean.
