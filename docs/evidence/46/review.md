# Review of #46

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- `apps/mobile/src/app/visits/[id]/assistant.tsx:63` (correctness, architecture and integration): the switched-off sentence said "Your {date} visit stands" whenever `message_assistant` was missing. The API also drops it in rows 12 and 13 (`date_passed`, `completed`, `cancelled`, `docs/system-design.md:427`). Failure: the chat is open when ops cancels the visit, or its date passes, and the visit is read again (on focus, or after a 503). The chat then says "Your Thursday, January 14 visit stands" about a cancelled visit, or one nobody came to. Fixed in e262e31: for those three notices the sentence ends with the API's notice label ("This visit was cancelled."), with a test for a cancelled visit and one for a passed date.
- `apps/mobile/src/app/visits/[id]/assistant.tsx:437` (integration): with the assistant switched off, a confirm that gets no answer left the cached visit as it was, so the notice said the old date stands right under "We didn’t hear back. Try again to make sure it went through.", while the move may already be saved (as the no-answer run in `ios.md` shows the API does). Failure: switched off, confirm, three network errors → "Your Thursday, January 14 visit stands" under the no-answer sentence. Fixed in e262e31: while a confirm or discard has no answer, the sentence names no date ("You can’t write to the assistant about this visit now. You can do this without it."), with a test.
### Low
- None.

## Dismissed
- `apps/mobile/src/app/visits/[id]/move.tsx:142` (architecture): `scrollToEnd({ animated: true })` takes the platform's scroll duration, not one from `motion.ts`. Reason: the rule is about durations the app sets; a native scroll has none to set. The owner said yes to a scroll described as working the same way the chat keeps its newest message in view, and the chat on `main` makes the same call (`assistant.tsx`, `onContentSizeChange`). A scroll driven by Reanimated would change both screens and is not part of this ticket.
- `docs/evidence/46/ios.md` and the screenshots (architecture, correctness): not in the reviewed diff. Reason: they were written during verification and are committed with the evidence before the push; the diff was taken before that commit.
- `apps/mobile/src/__tests__/move-test.tsx:53` (architecture, a test note): the spy on `ScrollView.prototype.scrollToEnd` would count a call from any scroll view. Reason: only the chat calls `scrollToEnd`, and it is not rendered in these tests; the assertions also check that nothing scrolls before the failure.
- The chat's "Pick a date yourself" on a cancelled or completed visit (integration, in passing). Reason: on `main` before #46, and when `change_date` is missing the button goes back to the visit, which shows the API's notice. Not changed here.

## Fixes applied
- e262e31 fix(mobile): the switched-off notice names a standing date only when it stands
