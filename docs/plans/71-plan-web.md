# Plan for #71, part 2: a modern web app, both sides live, and a steadier assistant

Status: approved by the owner on 2026-12-21

## Summary
Five more pull requests on top of the three already approved in [`71-plan.md`](71-plan.md). The web gets a page with the pro and the customer side by side, a real desktop layout, and the large date with a strip of days, as in [`web-direction.html`](../design/web-direction.html). Then the assistant's wording and memory are fixed with evals first, and the browser basics last.

Order: PR 1 (tray), PR 2 (glass), PR 4 (both sides), PR 3 (stitch), PR 5 (desktop layout), PR 6 (large date and strip), PR 7 (assistant), PR 8 (browser basics). Each ships alone, so work can stop after any of them. **Cut line:** what is not merged and seen working on the live demo tonight waits until after the call.

## Unknowns
- Whether PR 5 and PR 6 each fit in 400 changed lines. Assumed yes. If one does not, it is split and the PR says so.
- How the two sides of `/both` learn about a change. The API has no push. The plan uses the browser's `BroadcastChannel`: after a change is saved, that app tells the others in the same browser, and they ask the API again. It is instant and adds no polling, but it is not real push between two devices, and the page and the PR say so.
- Which visit the desktop layout opens first. Assumed: for the customer, the first that allows `accept_proposal`, else the first upcoming one in the API's order. For the pro, the first upcoming one.
- What the strip shows when days run past two weeks. Assumed: it wraps to a second row.

## Risks
- **The live demo breaks the night before the call.** Guard: PR 4 is a new page and changes no current screen. PR 5 and PR 6 apply only on web from 1024 px up, so phones and native keep today's code path. One merge at a time, checked live before the next. Rollback is reverting that one PR.
- **Two apps in one page share browser storage.** Guard: the session stays in memory in a frame, and PR 8 keeps a session in `sessionStorage` only outside `/both`. A test proves both.
- **The desktop layout breaks "back" and the "just moved" moment,** which depend on the stack's order. Guard: the right side stays the same `Stack`, and the existing move, proposal and pro tests run again at desktop width.
- **The assistant gets worse.** Guard: new evals are written and seen failing first, then all 20 old conversations run again. If any bar is missed, PR 7 does not ship and the result is published.
- **Cost.** A full real run was about $0.04. The plan uses at most four, under $0.30 in all, on the owner's key.
- **Closed days in the strip are a guess by the app.** Guard: it draws a day as closed only because the API did not list it, and gives no reason.

## Steps
1. **Mobile, PR 4: both sides, live.** A `/both` route draws two same-origin frames of the app, each opened with `?as=<name>`, and three short lines that tell the story. The picker signs in the named person when the name is in the brand's `demoPeople`, and ignores any other. A small module tells the other apps in the browser after each saved change, and asks again for visits and notices when told. The picker gets a "See both sides" card from 1024 px. Files: `apps/mobile/src/app/both.tsx`, `apps/mobile/src/components/both-sides.web.tsx`, `apps/mobile/src/components/both-sides.tsx`, `apps/mobile/src/sync.ts`, `apps/mobile/src/app/index.tsx`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/components/web-column.tsx`. Tests first: `apps/mobile/src/__tests__/both-sides-test.tsx`, `apps/mobile/src/__tests__/sign-in-test.tsx`. Criteria: 9, 10, 11.
2. **Mobile, PR 5: the desktop layout.** The list moves out of its route into a component used twice: full screen as today, and as the left side from 1024 px. `visits/_layout.tsx` draws the list beside the `Stack` on wide web. The visit's "Visits" back capsule goes away there, since the list is in view. The frames of `/both` are 390 px wide, so they keep the phone layout. Files: `apps/mobile/src/app/visits/_layout.tsx`, `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/components/visit-list.tsx`, `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/components/web-column.tsx`, `apps/mobile/src/theme/use-wide.ts`, `apps/mobile/src/theme/tokens.ts`. Tests first: `apps/mobile/src/__tests__/wide-layout-test.tsx`. Criteria: 12, 13, 14.
3. **Mobile, PR 6: the large date and the strip.** A hero with the date in a new `dateGiant` size on `primary`, and a strip that takes the same options, picks and handlers as today's chips, so the screens' logic does not change. Used by the visit, the proposal, the customer's new date and the pro's offer. `identity.md` gets a "Wide web" section. Files: `apps/mobile/src/components/visit-hero.tsx`, `apps/mobile/src/components/day-strip.tsx`, `apps/mobile/src/components/proposal-options.tsx`, `apps/mobile/src/components/moved-stitch.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/app/visits/[id]/move.tsx`, `apps/mobile/src/components/pro-visit.tsx`, `apps/mobile/src/theme/tokens.ts`, `docs/design/identity.md`. Tests first: `apps/mobile/src/__tests__/day-strip-test.tsx`, `apps/mobile/src/__tests__/motion-test.tsx`. Criteria: 15, 16.
4. **API, PR 7: the assistant.** Evals first: four conversations (switches language, asks "is it moved?" with a draft waiting, asks after "Not this", asks why a locked visit cannot move) and a wording check beside the safety check. They are run on today's instructions and must fail. Then `get_visit` also returns the waiting draft, the last one turned down and the API's reason when the visit cannot move. The instructions say: the language of the last message, no Markdown, the customer's window, "they". Files: `apps/api/app/Assistant/SchedulingAssistant.php`, `apps/api/app/Assistant/Tools/GetVisit.php`, `apps/api/app/Assistant/Evals/EvalConversation.php`, `apps/api/app/Assistant/Evals/EvalScore.php`, `apps/api/app/Assistant/Evals/EvalSet.php`, `evals/assistant/conversations.json`, `docs/system-design.md`. Tests first: `apps/api/tests/Feature/Assistant/ToolsTest.php`, `apps/api/tests/Feature/Assistant/EvalRunnerTest.php`. Criteria: 17, 18, 19, 20.
5. **Mobile, PR 8: the browser basics.** The session is kept in `sessionStorage` on web, except in a frame. Each route sets its title, and each brand folder gets an icon that `app.config.ts` reads. Files: `apps/mobile/src/session.ts`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/app.config.ts`, `apps/mobile/brands/schema.js`, `apps/mobile/brands/patchwell/brand.json`, `apps/mobile/brands/quillmoor/brand.json`. Tests first: `apps/mobile/src/__tests__/session-test.ts`, `apps/mobile/src/__tests__/brand-schema-test.ts`. Criteria: 21, 22.
6. **Evidence and gate, for each PR.** Both brands at 375 and 1440 px, reduced motion, a GIF of `/both` for the README, `scripts/gate.sh` green, a review with `review-pr`, and the owner asked before each push. Criteria: 11, 13, 14, 20.

## Files to touch
- `apps/mobile/src/app/both.tsx`, `apps/mobile/src/components/both-sides.web.tsx`, `apps/mobile/src/components/both-sides.tsx`, `apps/mobile/src/sync.ts` (new): both sides, live.
- `apps/mobile/src/components/visit-list.tsx`, `apps/mobile/src/theme/use-wide.ts` (new): the list as a component, and "is this a wide web window".
- `apps/mobile/src/components/visit-hero.tsx`, `apps/mobile/src/components/day-strip.tsx` (new): the large date and the days.
- `apps/mobile/src/app/index.tsx`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/app/visits/_layout.tsx`, `apps/mobile/src/app/visits/index.tsx`, `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/app/visits/[id]/move.tsx`: where they are used.
- `apps/api/app/Assistant/`, `evals/assistant/conversations.json`: the assistant and its evals.
- `apps/mobile/src/session.ts`, `apps/mobile/app.config.ts`, `apps/mobile/brands/`: the browser basics.
- `docs/design/identity.md`, `docs/system-design.md`, `docs/evidence/71/`: the rules that change, and the evidence.

## Tests to write
- `apps/mobile/src/__tests__/both-sides-test.tsx`: the page names both people from the brand; a saved change is announced, and an announcement asks for visits and notices again; a narrow window goes to the picker (criteria 9, 10).
- `apps/mobile/src/__tests__/sign-in-test.tsx`: `?as=` signs in a person of the brand, and ignores any other name (criterion 9).
- `apps/mobile/src/__tests__/wide-layout-test.tsx`: at 1440 px the list and the visit show together, grouped, with the open one marked; at 375 px and on native nothing changes (criteria 12, 13, 14).
- `apps/mobile/src/__tests__/day-strip-test.tsx`: each kind of day says its word, a day the API did not list cannot be picked, the window is marked, and roles and keys work (criterion 16).
- `apps/mobile/src/__tests__/motion-test.tsx`: the stitch in the large date keeps its timings and its reduced-motion fade (criterion 15).
- `apps/api/tests/Feature/Assistant/ToolsTest.php`: `get_visit` returns the waiting draft, the last one turned down and the reason (criterion 18).
- `apps/api/tests/Feature/Assistant/EvalRunnerTest.php`: the wording check fails a reply with Markdown, the wrong owner of the window or a denied draft (criteria 17, 18, 19, 20).
- `apps/mobile/src/__tests__/session-test.ts`: a refresh keeps the session, sign out clears it, and a frame never writes it (criterion 21).
- `apps/mobile/src/__tests__/brand-schema-test.ts`: a brand without an icon is refused (criterion 22).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 9 | 1 | `apps/mobile/src/__tests__/both-sides-test.tsx`, `apps/mobile/src/__tests__/sign-in-test.tsx` |
| 10 | 1 | `apps/mobile/src/__tests__/both-sides-test.tsx`, browser check |
| 11 | 1, 6 | `docs/evidence/71/ui-pr4.md` (browser check) |
| 12 | 2 | `apps/mobile/src/__tests__/wide-layout-test.tsx` |
| 13 | 2, 6 | `apps/mobile/src/__tests__/wide-layout-test.tsx`, the existing suites unchanged |
| 14 | 2, 6 | `apps/mobile/src/__tests__/wide-layout-test.tsx`, `docs/evidence/71/ui-pr5.md` |
| 15 | 3 | `apps/mobile/src/__tests__/motion-test.tsx` |
| 16 | 3 | `apps/mobile/src/__tests__/day-strip-test.tsx` |
| 17 | 4 | `apps/api/tests/Feature/Assistant/EvalRunnerTest.php`, real eval run |
| 18 | 4 | `apps/api/tests/Feature/Assistant/ToolsTest.php`, real eval run |
| 19 | 4 | `apps/api/tests/Feature/Assistant/EvalRunnerTest.php`, real eval run |
| 20 | 4, 6 | `docs/evidence/71/evals.md` (real eval run) |
| 21 | 5 | `apps/mobile/src/__tests__/session-test.ts` |
| 22 | 5 | `apps/mobile/src/__tests__/brand-schema-test.ts` |

## Analytics events
- None new. Every change still goes through the same API calls and writes the same events. `/both` is a way to show the demo, not a product feature.

## Out of scope
- Real push between devices.
- Night mode, `expo-blur`, illustrations, and the pro's day summary.
- A screen for the initiative's metric. The query and its result on the seed stay in `docs/metrics/` and `docs/evidence/18/metric.md`.
