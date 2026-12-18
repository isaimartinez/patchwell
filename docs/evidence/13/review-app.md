# Review of #13, app (PR B)

Three reviewers ran in their own subagents, each read-only, with the plan, the ticket and the diff: correctness, architecture and integration. They ran as general-purpose agents told to read their role file. I checked every finding against the code before sorting it. The mobile implementer fixed the confirmed ones, test first. The review read the app before the move onto the restyled `main` (#23), so the line numbers refer to that diff.

## Confirmed
### High
- None.
### Medium
- `apps/mobile/src/app/visits/[id].tsx:79` (correctness): accept and decline read the proposal and option ids from the render, not from the mutation's variables. Failure: an automatic retry runs the newest `mutationFn`. If a check found the proposal accepted before the retry, the retry sent `POST /proposals//accept` with an empty `option_id` and showed an error after a move that had worked. Fixed: the ids travel as variables; a test reproduced the empty path first.
- `apps/mobile/src/app/visits/[id].tsx:114` (correctness, integration): after no answer the key was kept, but picking another date or declining sent a new key, and the copy said the visit "still stands". Failure: if the first accept had committed, the next tap got 409 "These dates are closed, so nothing moved." over a visit that had moved. Fixed: after no answer the intent and its key stay, the other choices are locked, the note says "We didn’t hear back. Try again to make sure it went through.", and "still stands" shows only for an API error.
- `apps/mobile/src/app/visits/[id].tsx:29` (architecture, integration): a proposal counted as open when its status was `pending`, a rule the API owns. Failure: past its deadline, before #18 marks it expired, the screen showed the proposal with a past "Answer by" line, a "Confirmed" tag and no buttons, and checked every 15 s with no end. Fixed: the answer UI and the check follow `allowed_actions`.
- `apps/mobile/src/app/visits/[id].tsx:374` (integration): "Done. Dana is coming …" and the stitch showed whenever `last_move.by` was the customer. Failure: a completed visit, or one whose date passed, still said "is coming". After a later decline the heading read "Done.  is coming". Fixed: they show only right after this session's move.
- `apps/mobile/src/__tests__/proposal-test.tsx:314` (correctness): "stops asking once nothing is open" started from a visit with no proposal, so the check never started. Failure: the check could keep running after an accept, a decline or a 409 with no test failing. Fixed: three tests start from an open proposal, plus one that a closing check closes the decline sheet.
- `apps/mobile/src/__tests__/decline-test.tsx:1` (correctness): no decline test covered no answer. Failure: dropping the key reuse for decline failed no test. Fixed: decline reuses its key after no answer, and a 4xx clears it.
### Low
- `apps/mobile/src/app/visits/[id].tsx:52` (correctness): checks kept running while an answer was saving. Failure: a check could close the proposal mid-save and make "Ask for a person" tappable while the accept was pending. Fixed: checks pause while an answer saves.
- `apps/mobile/src/app/visits/[id].tsx:205` (architecture): the sheet kept its children while fading out, and its labels were recomputed from the new visit. Failure: after a decline or a 409 it read "Keep ’s dates" for 150 ms. Fixed: the labels are frozen while it closes.
- `apps/mobile/src/components/proposal-options.tsx:17` (architecture): `checkFrom = 0.6` was a motion value typed in a component. Failure: against "values come from `src/theme`". Fixed: `pickCheckFrom` in `motion.ts`.
- `apps/mobile/src/components/proposal-options.tsx:96` (architecture): the chips had no disabled look. Failure: offline or saving, they looked tappable and nothing happened. Fixed: unpicked chips take the `disabled` fill.
- `apps/mobile/src/components/proposal-options.tsx:96` (architecture): each chip showed only the label text. Failure: unlike the screens, which show the weekday, the day number and the month. Fixed with the API's new `parts` and the restyle's `monoLabel` and `dateNumber`.
- `apps/mobile/src/app/visits/[id].tsx:378` (architecture): "Looking for a pro" put the date before the tag, the reason in a warning box, and left out "The new pro’s name will show up here." Failure: unlike the approved screen. Fixed.
- `apps/mobile/src/components/moved-stitch.tsx:96` (architecture): the thread was a dashed border with an animated width. Failure: at width 0 the side borders still drew a stub. Fixed: its opacity grows with its width.
- `apps/mobile/src/testing/fake-api.ts:138` (integration): fixtures listed `change_date` as allowed, which the API never sends before #15. Failure: tests drew a button the real API cannot produce. Fixed.
- `apps/mobile/src/app/visits/[id].tsx:34` (integration): the app split `pro.name` to write "Keep Dana’s dates". Failure: a name that differs from the API's `firstName()` reads differently. Fixed: the API sends `first_name` (design section 7) and the app uses it.

## Dismissed
- "The pro withdrew first" sentence, row 9 (architecture). Reason: a withdrawal needs #17's endpoint. The 409 for a withdrawn proposal is handled; the sentence belongs to #17.
- PR size (architecture): about 2,000 changed lines, more than half tests and fixtures. Reason: not a defect. The owner chose three PRs, and the PR says so.

## Fixes applied
- 58c72cc feat(mobile): the customer answers a pro's dates (the review fixes are part of this commit; the work was never committed before the review)
- 29d1512, b6414ce on the API branch: `parts` and `first_name` in the contract
