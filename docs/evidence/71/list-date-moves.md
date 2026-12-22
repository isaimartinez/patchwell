# The list plays a date that moved (#71)

On 2026-12-22 the owner found the demo correct but plain. One reason was in the code: when one person picked a day, the other person's list changed at once, but with no motion, so the best moment of the demo was easy to miss. The owner approved one change the same day.

**The old day becomes the new one, on the other person's list.** The old day rises and fades out, the new one rises into its place, and the tile and the row light up for 1.4 seconds. The timings are those of the stitch on the visit's own screen, so both phones play together (`pr15/moved.gif`).

- It plays for any date that changes while the list is in view, whoever changed it. The app compares the day it showed with the day the API sends. It knows no rule about moves.
- A change that lands while another screen covers the list, or with the app in the background, is drawn plainly, with its "Moved from…".
- The row takes its place in the order of the list at once, as before. Rows do not slide.
- `litFor` is a rest between two fades. Each movement stays between 150 and 300 ms.

## Checked in the browser

On 2026-12-22, in headless Chrome, on a local seeded API, with the opacity of each part read on every frame.

| What | Result |
| --- | --- |
| `/both`: Morgan picks Tuesday 29 for Sunday 27. Dana's row starts on "Sun 27" (`pr15/00-changing.jpg`), ends on "Tue 29", lit (`pr15/01-lit.jpg`), and is a plain row about 2 seconds later | Pass |
| The same with reduced motion on: the old day is never drawn, and the new day and the light only fade | Pass |
| The same on Quillmoor, with Avery and Rowan (`pr15/02-quillmoor.jpg`) | Pass |
| A wide window with the visit open beside the list: the row plays once in 22 seconds, across two polls (`pr15/03-wide.jpg`) | Pass |
| Errors in the console on `/both` | None |

Unverified: iOS and Android, Safari and Firefox, a screen reader. A row's name for a screen reader is the service and the date, as before, and it reads the new date.

## Seen failing

The list tests that expect a move to play failed before the list was connected. Then the code was broken in 13 ways on a copy of the app, one at a time, and each failed at least one test.

## Review

Three separate reviewers (state, motion, project rules), and a second reading that tried to refute each finding.

- Fixed: a change that came under an open visit played on the way back. The row already showed the new day, so it would jump back to the old one, or play while the visit was still sliding away. Now only what lands in view plays.
- Fixed: a change that came in a background tab played there, unseen. Now it is drawn plainly.
- Fixed by the first one: "Moved from…" did not fade in when the move had waited.
- Fixed: no test failed if the days stopped rising. Now one does.
- Left: on a phone, a visit that moves and gets an offer of other dates in the same answer is drawn as the "Needs your answer" card, which does not play the move. It shows the right date.
