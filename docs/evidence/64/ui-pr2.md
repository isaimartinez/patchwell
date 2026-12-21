# UI evidence for #64, PR 2: icons and avatars

Branch `feat/64-icons`, stacked on `feat/64-assistant-up-front` (PR 1), on Monday 2026-12-21. The API ran locally with the assistant's switch on (the `api-assistant` launch config), on the database seeded for PR 1. Nothing was sent or moved in it.

**How the widths were taken.** This time in the desktop app's own browser pane, with its viewport set to 375 × 760 and 1440 × 900. The pane is 768 px tall, so the phone shots are 760 tall, which shows the list's whole tray. The 1440 shots come back scaled to 1280 × 800, as JPEG. "Before" is PR 1's "after" (`after/`, taken in Chrome at 375 × 812) and, for the picker, #62's "after".

## Criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| 6. `react-native-svg` at the version Expo pins, and Lucide icons | pass on web; native unverified | `npx expo install` chose react-native-svg 15.16.0. `lucide-react-native` 1.94.0, exact, ISC license. `icon-test.tsx`. Jest loads Lucide's CommonJS build through `moduleNameMapper`, because its ES build does not load in Jest |
| 7. Icons in the rows, the tags, for the assistant, chevrons and back | pass, but the rows have no calendar (below) | Tags: check, clock and alert, with their words kept. Chevrons in rows, links, the picker cards and the back capsule. The message icon in the tray's field, and an arrow on Send. `visit-list-test.tsx`, `visit-screen-test.tsx`, `assistant-entry-test.tsx`, `assistant-test.tsx` |
| 8. Initials avatars in brand colors | pass | The brand's `primary` on `primarySoft`, on the picker and beside the pro in a visit's facts (the customer, on the pro's visit). `icon-test.tsx`, `visit-screen-test.tsx` |
| 9. A card per person on the picker: avatar, name, role, and what the role does | pass | Shots below. `sign-in-test.tsx`. The buttons' labels stay "Continue as Morgan, customer" |
| 10. Identity rules, both brands | pass | Line icons only: no grass or leaf. No new color: the icons take the tone's or the theme's color. `scripts/brand-scan.mjs` passes in the gate. Both brands were looked at, at both widths. The mark's test runs once per brand folder |

**The calendar in the rows was left out.** With it, the date line ("Saturday, December 26") wrapped to two lines at 375, so every row grew by a line. The row's date tile already shows the day, so the icon added nothing. `calendar` is not in the icon set.

## Patchwell

| Screen | Before 375 | After 375 | After 1440 |
| --- | --- | --- | --- |
| Picker | ![](../62/after/patchwell-375-picker.png) | ![](pr2/patchwell-375-picker.jpg) | ![](pr2/patchwell-1440-picker.jpg) |
| Customer list | ![](after/patchwell-375-customer-list.png) | ![](pr2/patchwell-375-customer-list.png) | ![](pr2/patchwell-1440-customer-list.jpg) |
| Visit, Tuesday | ![](after/patchwell-375-visit.png) | ![](pr2/patchwell-375-visit.png) | ![](pr2/patchwell-1440-visit.jpg) |
| Chat, from "The weekend" | ![](after/patchwell-375-chat-from-suggestion.png) | ![](pr2/patchwell-375-chat.png) | ![](pr2/patchwell-1440-chat.jpg) |

Before at 1440: `after/patchwell-1440-*.png` and `../62/after/patchwell-1440-picker.png`.

## Quillmoor

| Screen | Before 375 | After 375 | After 1440 |
| --- | --- | --- | --- |
| Picker | ![](../62/after/quillmoor-375-picker.png) | ![](pr2/quillmoor-375-picker.jpg) | ![](pr2/quillmoor-1440-picker.jpg) |
| Customer list | ![](after/quillmoor-375-customer-list.png) | ![](pr2/quillmoor-375-customer-list.jpg) | ![](pr2/quillmoor-1440-customer-list.jpg) |
| Visit, Tuesday | ![](../62/after/quillmoor-375-visit.png) | ![](pr2/quillmoor-375-visit.jpg) | ![](pr2/quillmoor-1440-visit.jpg) |

Rowan has no assistant, so Quillmoor has no tray and no chat.

## What changed during verification

- **The calendar**, as above.
- **The pro's initials in the facts** were first 44 px, which made that line taller than the others. They are now the mark's 32 px; the picker keeps 44.
- **Send** was a typed "↑". It is now Lucide's arrow, as the other typed marks went. Not in the plan; its test was seen failing first.

## Tests

- **Seen failing on PR 1's code:** the picker cards, the tag and chevron icons, the pro's initials and the back chevron, the tray's message icon. `icon-test.tsx` failed to load, as its component did not exist. The Send icon test failed before its icon was drawn.
- `scripts/gate.sh`: GATE GREEN, mobile tests 510.

Reduced motion: PR 2 adds no motion. The picker cards press with `PressableScale`, which already drops the scale with reduced motion.

## Not verified

- iOS and Android: react-native-svg on native, and the icons' size and color there.
- Night: it stays off.
- The picker's offline and failed states with cards: covered by the existing tests, not looked at in the browser.
