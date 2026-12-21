# The large date and the strip of days (#71, plan PR 6)

Checked on 2026-12-21 in Chrome, locally, against the seeded API. Both brands. The page ran in an iframe of the width under test, so the window size is the app's, not the screen's. Criteria 15 and 16 of [`audit-2.md`](audit-2.md).

| What | Brand and width | Result | Shot |
| --- | --- | --- | --- |
| A visit opens with its date in large on the panel | Quillmoor 1440 | Pass | `pr6/quillmoor-1440-visit.png` |
| A pro's offer: panel, reason, strip with Booked, Open and Picked | Patchwell 1440 | Pass | `pr6/patchwell-1440-offer.png` |
| Customer's picker, two weeks, the window marked, months named | Patchwell 1440 and 1024 | Pass | `pr6/patchwell-1440-picker.png`, `pr6/patchwell-1024-picker.png` |
| The same on the other brand | Quillmoor 1440 | Pass | `pr6/quillmoor-1440-picker.png` |
| After a move, the stitch on the panel | Both, 1440 | Pass | `pr6/patchwell-1440-moved.png`, `pr6/quillmoor-1440-moved.png` |
| The pro sees which day the customer picked | Patchwell 1440 | Pass | `pr6/patchwell-1440-pro-picked.png` |
| The pro's two strips, each naming the days of the other | Patchwell 1440 | Pass | `pr6/patchwell-1440-pro-days.png` |
| The pro's strip with no days inside the window | Quillmoor 1440 | Pass | `pr6/quillmoor-1440-pro-days.png` |
| Smaller number under 1280 px, no sideways scroll | Quillmoor 1024 | Pass | `pr6/quillmoor-1024.png` |
| A phone keeps the plain head and the large chips | Quillmoor and Patchwell 375 | Pass | `pr6/quillmoor-375.png`, `pr6/patchwell-375-picker.png` |
| `/both` keeps two phones | Patchwell 1440 | Pass | `pr6/patchwell-1440-both.png` |
| Keys, pressed for real: Space picked December 31, the right arrow picked January 1 | Patchwell 1440 | Pass | `pr6/patchwell-1440-keyboard.png` |

The Quillmoor shots of the pickers were taken before the months were added over the days. The code is the same for both brands.

## Seen failing

Each rule was broken on purpose and its test failed: an unlisted day with a word, the panel on a phone, Space ignored, arrows landing on a day that is off, "Taken" missing in the other strip, the month missing, the window marked for one day, picking without a radio, an option on the booked day hidden, and the panel's text under 4.5 to 1. The first of these did not fail at first: the test did not look at hidden elements. It was fixed and seen failing.

## Found in review and fixed

- React Native Web answers only Enter on a radio. Space and the arrows did nothing, on the strip and on the old chips. Both answer now.
- The strip crossed into January without saying so.
- A pro who can only move inside the window did not see it marked.
- A day that filled up said "Above" in the other strip.

## Left as it is

- Narrowing the window past 1024 px right after a move plays the stitch again.

## Not checked

- Reduced motion in the browser. Its paths are covered by `motion-test.tsx`.
- A real screen reader, iOS, Android and the dark theme by eye. The contrast of the panel is tested for both themes.
