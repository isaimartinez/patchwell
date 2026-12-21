# Plan for #62: The app looks like Glass on wide screens

Status: waiting for approval

## Summary
On web, the root layout puts the whole app in one centered column, 440 px wide (the widest current phone), over the brand's page wash. The shared components the demo screens use get the Glass look from `docs/design/screens.html`: rows and cards without an outline, a date tile with a mono weekday and a large day number, a glass back capsule and links group, and Glass buttons and tags. Look only: no API change, no new rule, and no change in what any screen does.

## Unknowns
- The row's date tile needs a weekday and a day number, and the visit's `scheduled_date` has only `date` (ISO) and `label`, with no `parts` like the proposal options. Assumption: the tile formats the API's ISO date on the device (`Intl`, UTC, English), for display only, and the full label stays the row's accessible name. Adding `parts` to the API is out of scope.
- The wash has fixed values for Patchwell in screens.html and none for other brands. Assumption: the wash is made in `src/theme/tokens.ts` from each brand's own palette (`primarySoft` and `stitchOnPrimary` at low opacity), so Quillmoor gets its own. Web only: identity.md says the native wash is not decided.
- The tags' icons are SVG in the design, and the app has no SVG package. Assumption: tags keep their text marks and take the design's shape and spacing.

## Risks
- A wide-screen column could break the bottom sheets or the sticky picker bar. They are drawn inside the screen, not in a portal, so they stay in the column. Checked on screen at 1440 px.
- Shared components (Button, Tag, TopBar) change on every screen, not only the demo ones. The move, reschedule and assistant screens get one look at 375 px before the PR.
- `backdrop-filter` and `backgroundImage` are passed through by React Native Web as CSS. They are set only when `Platform.OS === 'web'`, so native is unchanged. Checked in the browser, not assumed.
- A merge deploys to the live demo the day before it is shown. Every screen in the evidence is compared before and after, and anything that looks worse is said before the PR is opened.

## Steps
1. **Mobile: the web column.** `src/app/_layout.tsx` wraps the stack, on web only, in a full-window view with `background` and the wash, and a centered column of `layout.column` (440) with the `card` shadow. New tokens `layout` and `wash` in `src/theme/tokens.ts`, and `wash` in `themeFor()`. Tests first: `src/__tests__/theme-test.ts` (the wash is made from the brand's palette), `src/__tests__/foundation-test.tsx` (the column on web, none on native). Criteria: 1, 7.
2. **Mobile: the visit row.** `src/components/visit-row.tsx`: no border, `surface` with the `card` shadow, a date tile (mono weekday, day number in `dateCard`-like tight type at tile size, mono month), then the service, the other person and the tag, and the chevron. Tests first: `src/__tests__/visit-list-test.tsx` (no border on a row; the tile shows the weekday and the day). Criteria: 2, 3.
3. **Mobile: glass.** New `src/components/glass.tsx`: the glass fill, edge, shadow and `backdrop-filter` on web, and a solid `surface` with a `divider` edge on native. `src/components/top-bar.tsx`: the back link becomes the 48 px capsule, radius 18. The visit screen's link buttons (`src/app/visits/[id]/index.tsx` Actions) sit in one glass links group, rows 56 tall with a `divider` between them. The visit screen's top bar stays at the top while content scrolls (`stickyHeaderIndices`), with the fade from `background`. Tests first: `src/__tests__/visit-screen-test.tsx` (the links sit in the glass group, and still do what they did). Criteria: 4.
4. **Mobile: dates, tags, buttons and cards.** The visit screen's date in `display`, broken after the weekday. `src/components/screen-state.tsx`: tag padding and radius from the design, the notice card and empty card with the `card` shadow. `src/components/action-button.tsx`: the secondary button on `surface` with a 1.5 px `border` edge and a light shadow; the main one with the design's lift. `src/components/visit-facts.tsx`: a `divider` between facts and the `card` shadow. `src/components/notice-list.tsx` checked against the design. Tests: the existing ones stay green. Criteria: 3, 5.
5. **Mobile: the picker.** `src/app/index.tsx`: the patch centered with `3xl` above, the title and the people under it, in the column. Test: `src/__tests__/sign-in-test.tsx` stays green. Criteria: 6.
6. **Verify.** `scripts/brand-scan.mjs`, `scripts/gate.sh`, then `verify-ui` on a freshly seeded local API: before (on `main`) and after, at 1440 and 375, on Patchwell and Quillmoor, of the picker, the customer list, the pro list and one visit screen, plus reduced motion once. Evidence in `docs/evidence/62/`. Criteria: 7, 8.

## Files to touch
- `apps/mobile/src/app/_layout.tsx`: the web column and wash.
- `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/theme/use-theme.ts`: `layout`, `wash`, glass web values.
- `apps/mobile/src/components/glass.tsx` (new): the floating layer.
- `apps/mobile/src/components/top-bar.tsx`: the back capsule.
- `apps/mobile/src/components/visit-row.tsx`: no outline, the date tile.
- `apps/mobile/src/components/screen-state.tsx`, `action-button.tsx`, `visit-facts.tsx`, `notice-list.tsx`: Glass shapes.
- `apps/mobile/src/app/visits/[id]/index.tsx`: the links group, the sticky bar, the date.
- `apps/mobile/src/app/index.tsx`: the picker.
- `docs/evidence/62/` (new): screenshots and `ui.md`.
- `docs/STATUS.md`, `docs/agent-log.md`: the Glass follow-ups done and left.

## Tests to write
- `apps/mobile/src/__tests__/visit-list-test.tsx`: a row has no border, and its tile shows the weekday and the day (criteria 2, 3).
- `apps/mobile/src/__tests__/visit-screen-test.tsx`: the links sit in the glass group and still open the chat and the sheet (criterion 4).
- `apps/mobile/src/__tests__/theme-test.ts`: the wash is made from the brand's palette, for both brands (criteria 1, 7).
- `apps/mobile/src/__tests__/foundation-test.tsx`: the column wraps the app on web only (criterion 1).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 6 | `apps/mobile/src/__tests__/foundation-test.tsx`, `apps/mobile/src/__tests__/theme-test.ts` |
| 2 | 2 | `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 3 | 2, 4 | `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 4 | 3 | `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 5 | 4 | `apps/mobile/src/__tests__/visit-screen-test.tsx` (existing, stays green), screenshots |
| 6 | 5 | `apps/mobile/src/__tests__/sign-in-test.tsx` (existing, stays green), screenshots |
| 7 | 1, 6 | `apps/mobile/src/__tests__/theme-test.ts`, `scripts/brand-scan.mjs` |
| 8 | 6 | `docs/evidence/62/ui.md` |

## Analytics events
- None. Nothing a person does changes.

## Out of scope
- Night mode: it stays off.
- `expo-blur` on iOS: native keeps a solid surface where web shows glass.
- SVG icons in the tags.
- The move, reschedule and assistant screens, beyond what the shared components change.
- A `parts` field on the visit's date in the API, and any other API change.
