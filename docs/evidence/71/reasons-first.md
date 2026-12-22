# What happened comes first (#71)

On the pro's screen after "I can't make …", the reasons were under every day, though the visit cannot move without one. The owner approved this plan on 2026-12-21:

1. "What happened?" goes above both groups of days. The note stays last.
2. The title is "Change the date", in the tab too: "When can you come?" no longer fits over "What happened?".
3. The button asks in the same order: a reason, then a date, then a note.
4. If the API turns the reason down, its words go in the bar with the button. Under the reasons they would push the days down, and back up under the next tap (#60).

The rules, the API and the freedom to pick a day first are the same.

## Checked in the browser

On 2026-12-21, in the desktop app's browser, on a local seeded API.

| What | Result |
| --- | --- |
| `/both`, nothing scrolled: the six reasons and the first day in view (`pr10/01-reasons-first-both.jpg`) | Pass |
| A reason, then one day, then two: "Pick a date first", "Offer Friday, January 1", "Offer 2 dates". Sent, and Morgan's side shows it | Pass |
| 375 x 667: the six reasons and the first two days in view, no sideways scroll (`pr10/02-phone-375.jpg`) | Pass |
| 1440 px: the reasons in one line, with the days and the note in view (`pr10/03-wide.jpg`) | Pass |
| Quillmoor on `/both` (`pr10/04-quillmoor-both.jpg`) | Pass |
| Keyboard: Tab goes through the reasons first, and Enter picks one | Pass |
| Keyboard: Space picks a reason | Fail, and not from this change: the chip's component was not touched |

Only in Jest: a failure after sending, a day that filled up, offline, no days with room, and the reason's error.

Unverified: a screen reader, reduced motion in the browser, iOS and Android.

## Seen failing

Each rule was broken by itself, and each failed only its own test: the reasons under the days, the date asked first, and the reason's error out of the bar.
