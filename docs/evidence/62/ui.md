# UI evidence for #62

Branch `feat/62-glass` at `0dff31e` (the next commit only swaps `Intl` for a fixed weekday list in the tile, with the same output and the list tests passing), Chrome on macOS, run on Monday 2026-12-21. The API ran locally on a database seeded with `php artisan migrate:fresh --seed` that morning. "Before" is `main` at `30fbebb`, taken on this branch before any app change. Patchwell was served with `npm run web`, Quillmoor with `EXPO_PUBLIC_BRAND=quillmoor` (the `web-quillmoor` launch config).

**How the widths were taken.** Chrome's window could not be resized here: it stayed about 2300 CSS px wide, and Chrome will not go under 500. So each shot is the app in an iframe of exactly 1440 × 900 or 375 × 812 on the app's own origin (`localhost:8081`), and the iframe was resized between shots. Inside the iframe the app sees that width, as a window of that size would. The 375 shots cut at 812 px tall.

## Criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. On wide web, one centered column over the brand's wash; narrow web and native as before | pass on web. Native: unverified on a device; Jest shows no column on native | 1440 shots below. `foundation-test.tsx`: "the web column (#62)" |
| 2. A visit row has no outline, a solid card with the `card` shadow | pass | List shots below. `visit-list-test.tsx`: "draws a row as a solid card with no outline, and its date as a tile (#62)" |
| 3. The row's date as a tile (mono weekday, large tight day); the visit screen's date large and tight | pass | List and visit shots below. The visit screen's date breaks after the weekday, never before the day number |
| 4. Only the back capsule and the links group float as glass, `backdrop-filter` on web | pass on web. Native shows the solid fallback: unverified on a device | Visit shots below, and the visit scrolled under the capsule: ![](after/patchwell-375-visit-scrolled.png) `visit-screen-test.tsx`: "floats the links as one pane of glass…" and "keeps "Ask for a person" as the main button…" |
| 5. Tags, the notice card and buttons in the Glass shapes | pass | Every after shot. The notice card was not on screen in this seed: unverified by eye; its code is unchanged except the shared tag spacing |
| 6. The picker: patch centered with room above, then the title and the people | pass | Picker shots below. Quillmoor's plain wordmark was already centered |
| 7. Values from tokens and the brand folders; brand scan; both brands seen | pass | `node scripts/brand-scan.mjs`: "96 values of 2 brands, none in apps/mobile/src…". `theme-test.ts`: "the light wash (#62)", "the dark wash (#62)" |
| 8. Before and after, 1440 and 375, both brands, four screens | pass | Below: 16 before, 16 after |

## Patchwell

| Screen | Before 1440 | After 1440 | Before 375 | After 375 |
| --- | --- | --- | --- | --- |
| Picker | ![](before/patchwell-1440-picker.png) | ![](after/patchwell-1440-picker.png) | ![](before/patchwell-375-picker.png) | ![](after/patchwell-375-picker.png) |
| Customer list (Morgan) | ![](before/patchwell-1440-customer-list.png) | ![](after/patchwell-1440-customer-list.png) | ![](before/patchwell-375-customer-list.png) | ![](after/patchwell-375-customer-list.png) |
| Pro list (Dana) | ![](before/patchwell-1440-pro-list.png) | ![](after/patchwell-1440-pro-list.png) | ![](before/patchwell-375-pro-list.png) | ![](after/patchwell-375-pro-list.png) |
| Visit, Tuesday | ![](before/patchwell-1440-visit.png) | ![](after/patchwell-1440-visit.png) | ![](before/patchwell-375-visit.png) | ![](after/patchwell-375-visit.png) |

## Quillmoor

| Screen | Before 1440 | After 1440 | Before 375 | After 375 |
| --- | --- | --- | --- | --- |
| Picker | ![](before/quillmoor-1440-picker.png) | ![](after/quillmoor-1440-picker.png) | ![](before/quillmoor-375-picker.png) | ![](after/quillmoor-375-picker.png) |
| Customer list (Rowan) | ![](before/quillmoor-1440-customer-list.png) | ![](after/quillmoor-1440-customer-list.png) | ![](before/quillmoor-375-customer-list.png) | ![](after/quillmoor-375-customer-list.png) |
| Pro list (Avery) | ![](before/quillmoor-1440-pro-list.png) | ![](after/quillmoor-1440-pro-list.png) | ![](before/quillmoor-375-pro-list.png) | ![](after/quillmoor-375-pro-list.png) |
| Visit, Tuesday | ![](before/quillmoor-1440-visit.png) | ![](after/quillmoor-1440-visit.png) | ![](before/quillmoor-375-visit.png) | ![](after/quillmoor-375-visit.png) |

The 1440 "before" picker of Patchwell was saved at half size; the rest are at the same scale.

## Other screens the shared parts reach

Looked at once, not saved: the pro's visit and the reschedule picker at 375 (the capsule and the Glass secondary button), and the customer's proposal at 1440 with the decline sheet open. The sheet stays inside the column. It was closed with "Keep Dana's dates", so nothing was sent. The move screen and the assistant were not opened: unverified by eye.

## Tests

Ten new tests. Each was seen failing before it passed:

- Eight failed on `main`'s app code (`30fbebb`) with the new tests in place: the wash and the fade, both themes (4), the glass blur, the web column on web, the row without an outline and with its tile, and the links group.
- Two are guards that pass on `main` by design: no column on native, and "Ask for a person" kept as the main button, out of the links, when nobody came. Each was seen failing after breaking what it guards on purpose (the column drawn on native; the main button put in the links), then the code was restored with `git checkout`.

One existing helper changed: `drawn()` in `visit-list-test.tsx` now normalizes spaces, as the testing library's own text matchers do, because the row's date keeps its day number with a no-break space.

Reduced motion: this change adds no motion. The capsule and buttons press with the existing `PressableScale`, which already follows reduced motion. Jest's reduced-motion tests pass. Browser: unverified.

`scripts/gate.sh`: GATE GREEN on this branch (mobile tests 489).

## Not verified

- iOS and Android: the solid glass fallback, the boxShadow on native, the date tile and the sticky bar. The tile's weekday comes from a fixed list and `getUTCDay()`, not `Intl`, so it does not depend on the engine's date support.
- Night: it stays off.
- The live demo: it changes only when this is merged and deployed.
