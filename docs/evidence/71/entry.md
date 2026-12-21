# The entry on a wide web window (#71)

The owner looked at the live demo on a very wide window on 2026-12-21 and said the way in was still plain: a phone-wide column in the middle of an empty page. They approved the design and its plan from a drawing in both brands that evening.

## What changed

From 1024 px up, on web only:

- A panel in the brand's color says what the demo is, with the brand's own people, over a date that moves.
- "See both sides at once" is the first button. It was the last one.
- The people keep their cards and their words, beside the panel.
- The two parts fill the window, and the type grows with it.

The dates are a drawing: the next Saturday after today and the Monday after it. They are no one's visit, and screen readers skip them because the line above says the same in words.

## Checked

On 2026-12-21, on a local API with a freshly seeded database. "Fits" means the page does not scroll.

| What | Result |
| --- | --- |
| 2327 x 1172, both brands, in Chrome | Fits: `entry/patchwell-2327.jpg`, `entry/quillmoor-2327.jpg` |
| 1440 x 789, both brands | Fits: `entry/patchwell-1440.jpg` |
| 1440 x 900 and 1024 x 700, Patchwell | Fits |
| 1024 x 768, Quillmoor | Fits: `entry/quillmoor-1024.jpg` |
| 1280 x 640, Patchwell | Scrolls 38 px. Both dates and every button show without scrolling |
| 1023 px, Patchwell, and 375 px, both brands | The one column, as before |
| The button, both brands | Opens `/both`, and both sides sign in |
| Tab, then Enter, Patchwell | The button takes the focus first, with a visible ring, and opens `/both` |
| The browser's Back from `/both`, Patchwell | The entry again |
| A person's card, Patchwell | Signs in and opens the visits. Signing out comes back to the entry |
| Offline, Patchwell, with the browser's event sent by hand | A note, and every button off: `entry/patchwell-offline.jpg` |
| The stitch, measured per frame after "Demo" on `/both` | The line is drawn about 200 ms after it starts, and the new date is filled by about 300 |

The sizes other than 2327 were set in the desktop app's browser, which is also Chromium.

## Found and fixed on the way

- The screen painted its own background, so the page's wash did not show behind the people. Every test passed. There is a test for it now.
- The day numbers sat to the right of the middle of their tiles, because the space between letters is negative.
- At 1440 x 789, a common laptop window, the page scrolled 21 px.
- A review by a separate agent found that the line would stop short of the new date on a window about 3,800 px wide, and that `identity.md` allowed the stitch only after a real move. The dashes now follow the window's width, checked at 3840, and `identity.md` names the entry as the one exception.

## Seen failing

The tests were written first. Then each of these was taken out on its own, and its test failed: the clear background, the full width, the width limit, turning the button off offline, the Saturday that is today, hiding the drawing from screen readers, the height limit on the type, the wordmark's color on the panel, and the longer line.

## Not checked

- Safari and Firefox.
- Reduced motion in the browser. Jest covers the stitch's fade.
- A screen reader.
- iOS and Android. A test checks that they do not get the panel.
