# Plan for #46: Three iOS usability fixes in the chat and the picker

Status: approved by the project owner in chat on 2026-12-19. Step 3 changed on the owner's yes in chat the same day (see "Change after approval").

## Change after approval
On the iOS Simulator, the sentence above the button was in view after the tap, but at the bottom of a long list it pushed the button below the screen's edge. The owner chose to add a scroll: when a failure sentence shows, the picker scrolls to its end so the sentence and the button are both in view. Animated, and a jump with reduced motion, like the chat keeping its newest message in view.

## Summary
Three app-only changes, no API change. The chat's `ScrollView` lets a tap on a button reach the button while the keyboard is open (`keyboardShouldPersistTaps="handled"`). The switched-off notice stops saying "Nothing has changed" and names the date that stands, read from the visit the API sent. The picker's failure sentence moves from above the list to right above the "Move to …" button, so it is in view after the tap.

## Unknowns
- **Who owns the switched-off sentence.** It is not in the API or `docs/system-design.md`: it is a constant in the app (`assistant.tsx:55`), and `screens.html` has no sentence for "Switched off". Assumption: the app keeps owning it, and the fix only fills in the visit's date label, which the API writes. New words: "You can’t write to the assistant about this visit now. Your {Tuesday, December 29} visit stands, and you can do this without it." This follows Voice rule 2 ("Always say what still stands") and is true before and after a confirmed draft, since the confirm puts the moved visit in the cache. The app makes no decision about the visit.
- **Where the picker's sentence goes.** `screens.html` puts it at the top and the button in a sticky footer, which the app never built, so the screens had the same gap. Assumption: put it right above the button, where the customer just tapped. The other way, keeping it at the top and scrolling up to it, would take the customer away from the list and the button they need next. If you prefer the scroll, I will do that instead.
- **What else the move applies to.** The picker shows one failure sentence at a time ("just taken", "didn't hear back", another 409's title, "still stands" after a server error). Assumption: all of them move together, since they share one slot.

## Risks
- **A Jest test cannot open a keyboard.** React Native Testing Library calls `onPress` directly, so a test of the tap passes before and after the fix. Guard: the test checks the prop on the chat's scroll view, and it is seen failing first. The real check is on the iOS Simulator, with screenshots.
- **`handled` changes where a tap closes the keyboard.** A tap on the chat's empty space must still close it. Guard: checked on the simulator. `keyboardDismissMode` is not changed.
- **Overlap with #17.** `feat/17-pro-move-app` and `feat/17-pro-offer-app` change 8 lines of `move.tsx` (an import) and some error titles in `move-test.tsx` and `assistant-test.tsx`. None of those lines are the ones this plan touches. Guard: a small change, rebased on `main` before the PR. Whichever lands second fixes the conflict.
- **`docs/STATUS.md` lists these findings only on the unmerged iOS evidence branch** (`claude/ios-verify-14-16-5cb5bf`). Guard: this PR does not edit `STATUS.md`; the PR says the three Open questions close once both are on `main`.

## Steps
1. **Mobile: one tap on a chat button with the keyboard open.** Add `keyboardShouldPersistTaps="handled"` and a `testID` to the chat's `ScrollView`. Files: `apps/mobile/src/app/visits/[id]/assistant.tsx`. Tests first: `apps/mobile/src/__tests__/assistant-test.tsx`. Criteria: 1.
2. **Mobile: the switched-off notice names the date that stands.** `offSentence` becomes a function of the visit's `scheduled_date.label`. Update the two tests that assert the old words. Files: `apps/mobile/src/app/visits/[id]/assistant.tsx`. Tests first: `apps/mobile/src/__tests__/assistant-test.tsx`. Criteria: 2.
3. **Mobile: the picker's failure sentence sits above the button.** Move `{failure ? <Note …/> : null}` from under the intro to just above the `Button`, inside a `View` with `testID="move-footer"`. The `Note` keeps its own motion: a drop for `bad`, the fade under reduced motion (`Enter`). When a failure sentence shows, the screen calls `scrollToEnd({ animated: !reduced })` on its `ScrollView` (added after approval). Files: `apps/mobile/src/app/visits/[id]/move.tsx`. Tests first: `apps/mobile/src/__tests__/move-test.tsx`. Criteria: 3.
4. **Gate.** `scripts/gate.sh` green. Criteria: 1, 2, 3.
5. **Evidence on the iOS Simulator.** A Debug build on `feat/46-ios-fixes` against a seeded API with the fault proxy, as in `docs/evidence/15/ios.md`: the keyboard tap on "Pick a date yourself" and on "Move to …"; the switched-off chat after a confirmed draft; the picker after a taken day and after no answer, at the bottom of a long list on iPhone 18 Pro; Reduce Motion on for the picker's sentence. Files: `docs/evidence/46/ios.md`, `docs/evidence/46/ios/*.png`, `docs/evidence/46/tests-seen-failing.md`, `docs/evidence/46/timeline.md`. Criteria: 1, 2, 3.

## Files to touch
- `apps/mobile/src/app/visits/[id]/assistant.tsx`: the scroll view's prop and the switched-off sentence.
- `apps/mobile/src/app/visits/[id]/move.tsx`: where the failure sentence sits.
- `apps/mobile/src/__tests__/assistant-test.tsx`: new tests, two updated assertions.
- `apps/mobile/src/__tests__/move-test.tsx`: new tests.
- `docs/evidence/46/` (new): the iOS evidence, the tests seen failing and the timeline.

## Tests to write
- `apps/mobile/src/__tests__/assistant-test.tsx`: the chat's scroll view lets taps reach its buttons while the keyboard is open (`keyboardShouldPersistTaps` is `handled`) (criterion 1).
- `apps/mobile/src/__tests__/assistant-test.tsx`: switched off, confirming a draft made before shows "Done. Dana is coming …" and a notice that names the new date, with no "Nothing has changed" on screen (criterion 2).
- `apps/mobile/src/__tests__/assistant-test.tsx`: switched off with nothing written, the notice names the visit's current date (criterion 2, the updated existing test).
- `apps/mobile/src/__tests__/move-test.tsx`: after a taken day, the "was just taken" sentence is inside the footer with the button (criterion 3).
- `apps/mobile/src/__tests__/move-test.tsx`: after no answer, the "didn't hear back" sentence is inside the footer with the button (criterion 3).
- `apps/mobile/src/__tests__/move-test.tsx`: after a taken day and after no answer, the screen scrolls to its end, animated; with reduced motion, without animation (criterion 3, added after approval).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 4, 5 | `apps/mobile/src/__tests__/assistant-test.tsx` |
| 2 | 2, 4, 5 | `apps/mobile/src/__tests__/assistant-test.tsx` |
| 3 | 3, 4, 5 | `apps/mobile/src/__tests__/move-test.tsx` |

## Analytics events
- None. No new feature and no new event.

## Out of scope
- Whether the chat's own "Ask for a person" should write `Person Requested` with `via: assistant` (owner decision, finding 3 of `docs/evidence/16/ios.md`).
- A sticky footer for the picker's button, as `screens.html` draws it.
- Offline and haptics on iOS, Android, a real phone.
- Any API change.
