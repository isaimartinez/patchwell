# Plan for #71: The demo's next level, the three changes for tonight

Status: approved by the owner on 2026-12-21 (PRs 1 to 3)

## Summary
Three small mobile-only pull requests from the audit in #71, each able to ship alone, in this order: the list's tray asks about a visit that can move (change 1), the glass blurs again on web (change 2), and the confirmed moment is drawn as `screens.html` approved it (change 3). No API change, no new package, no flag. Everything else in the ranked list waits until after the call.

## Unknowns
- Whether the missing blur also shows on the live demo and in Safari. Assumed yes for Chrome, since the live build is the same code. The plan checks Safari locally once, and the live demo only after the owner merges.
- Why the #64 screenshots showed the tray blurred. Assumed they were taken while the entry animation was still running. It does not change the fix.
- Whether React Native Web writes `transform: none` for an empty transform list. If it writes nothing, the plan returns no `transform` key once the view has arrived. Checked in the browser in step 2.
- How small the WAS tile can be at 375 px in the chat card (about 300 px of content). The assumption is a WAS tile with `dateTile` numerals (30/32) and a NOW tile with `dateHero` numerals (76/72), as `screens.html` draws it, with the NOW tile taking the remaining width. If "Wed 30" in `dateHero` does not fit, the NOW tile uses `dateCard` (48/48) in the chat only, and the PR says so.

## Risks
- Change 1 changes #64's criterion 3, which the owner approved. Guard: the fallback keeps #64's behavior when no visit allows `change_date`, and the existing test for #64 stays, renamed.
- Change 2 touches `Enter`, which every screen uses. Guard: the change only drops a transform that is already the identity, so nothing moves on screen; the motion tests for rise, drop, fade and reduced motion keep passing, with one expectation changed from `translateY: 0` to no transform, seen failing first.
- Change 3 replaces the inside of `MovedStitch`, used by three screens. Guard: its test ids (`stitch-thread`, `stitch-fill`, `stitch-new`), its props and its accessible label stay, so the existing motion, visit, chat and pro tests still hold; new tests cover the tiles' words and the stitch's dots.
- Any merge deploys the live demo the night before the call. Guard: one PR at a time, each verified on both brands at 375 and 1440 px, `scripts/gate.sh` green, and the owner asked before each push. If a deploy shows a problem, the rollback is reverting that one PR.

## Steps
1. **Mobile: the tray asks about a visit that can move.** In `apps/mobile/src/app/visits/index.tsx`, `askAbout` becomes the first row whose `allowed_actions` include `message_assistant` and `change_date`, else the first with `message_assistant`. A short comment says the app only reads the API's actions. Files: `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/testing/fake-api.ts` if a fixture needs a visit with `change_date` blocked. Tests first: `apps/mobile/src/__tests__/assistant-entry-test.tsx`. Criteria: 1, 2, 8.
2. **Mobile: `Enter` leaves no transform once it has arrived.** In `apps/mobile/src/components/enter.tsx`, the animated style returns the `translateY` only while the view is still travelling, and no transform once `progress` is 1 or the offset is 0 (fade, status, reduced motion). Then check in Chrome that the list's tray and the chat's composer have no transformed ancestor and blur, and that the back capsule and the links group still do. Files: `apps/mobile/src/components/enter.tsx`. Tests first: `apps/mobile/src/__tests__/motion-test.tsx`. Criteria: 3, 4, 8.
3. **Mobile: the confirmed moment as designed.** Rebuild the inside of `apps/mobile/src/components/moved-stitch.tsx`: a small WAS tile (mono "Was" and the weekday, then the day number) and a large NOW tile (mono "Now" and the weekday, then the day number in `type.dateHero`, radius `newDate`), with `tileOf` from `visit-row.tsx` for the weekday and day, as the list's tile already does. The thread becomes the stitch: two 8 px dots in `primary` with 8 px dashes and 6 px gaps, 3 px thick, between them, drawn by the same `width` animation inside a clipped slot. New tokens, if any, go in `apps/mobile/src/theme/tokens.ts` (for example `stitch: { dash: 8, gap: 6, thickness: 3, dot: 8 }`). The fill, the timings and the reduced-motion path stay as they are. Files: `apps/mobile/src/components/moved-stitch.tsx`, `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/components/visit-row.tsx` (only if `tileOf` moves to a shared file). Tests first: `apps/mobile/src/__tests__/motion-test.tsx`, `apps/mobile/src/__tests__/visit-screen-test.tsx`. Criteria: 5, 6, 7, 8.
4. **Evidence and gate, for each PR.** Before and after screenshots at 375 and 1440 px on Patchwell and Quillmoor, reduced motion checked once (Jest, and the browser if the owner turns it on), `scripts/gate.sh` green, written to `docs/evidence/71/ui-pr1.md`, `ui-pr2.md` and `ui-pr3.md` with the `verify-ui` skill. Criteria: 4, 7, 8.

## Files to touch
- `apps/mobile/src/app/visits/index.tsx`: which visit the tray is about (PR 1).
- `apps/mobile/src/testing/fake-api.ts`: a customer visit with `change_date` blocked, if the existing fixtures have none (PR 1).
- `apps/mobile/src/components/enter.tsx`: no transform once arrived (PR 2).
- `apps/mobile/src/components/moved-stitch.tsx`: the WAS and NOW tiles and the stitch (PR 3).
- `apps/mobile/src/theme/tokens.ts`: the stitch's sizes, if they are not tokens yet (PR 3).
- `docs/evidence/71/ui-pr1.md`, `ui-pr2.md`, `ui-pr3.md` (new): evidence.

## Tests to write
- `apps/mobile/src/__tests__/assistant-entry-test.tsx`: with tomorrow's visit allowing `message_assistant` but blocking `change_date`, the tray reads "About" the next visit that allows both, and a suggestion opens that visit's chat with the text written in (criteria 1, 2). With no visit allowing `change_date`, it is about the first that allows `message_assistant` (criterion 1).
- `apps/mobile/src/__tests__/motion-test.tsx`: after a rise finishes, the view has no transform; while it travels it has `translateY` (criterion 3). The stitch: the WAS and NOW tiles show "Was", "Now", the weekdays and day numbers; the stitch has two dots; the draw, fill and reduced-motion timings are unchanged (criteria 5, 6).
- `apps/mobile/src/__tests__/visit-screen-test.tsx`: the customer's moved visit and the pro's moved visit both show the new tiles and keep the accessible label (criteria 5, 7).
- Browser checks with `verify-ui`, not Jest: the blur on web (criterion 4), and no wrapped day number at 375 px (criterion 7).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1 | `apps/mobile/src/__tests__/assistant-entry-test.tsx` |
| 2 | 1 | `apps/mobile/src/__tests__/assistant-entry-test.tsx` |
| 3 | 2 | `apps/mobile/src/__tests__/motion-test.tsx` |
| 4 | 2, 4 | `docs/evidence/71/ui-pr2.md` (browser check) |
| 5 | 3 | `apps/mobile/src/__tests__/motion-test.tsx`, `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 6 | 3 | `apps/mobile/src/__tests__/motion-test.tsx` |
| 7 | 3, 4 | `apps/mobile/src/__tests__/visit-screen-test.tsx`, `docs/evidence/71/ui-pr3.md` |
| 8 | 1, 2, 3, 4 | `scripts/gate.sh` |

## Analytics events
- None. No new feature and no new action: the tray opens the same chat, and the moved moment draws what the API already returned.

## Out of scope
- Everything after the call in #71's ranked list, including finding 3 (the assistant's history after "Not this"), which needs an API change and a real eval run.
- The suggestions' words ("Another day", "The weekend").
- Night mode and `expo-blur`.
