# The list says what happened to each visit (#71)

On 2026-12-22 the owner tested the live demo and did not like that every visit read "Confirmed", even the ones that had just moved. The owner approved two changes the same day.

1. **A moved visit says from where.** Its row reads "Moved from Mon 28", on both sides, in place of "Confirmed". The words come from the API (`last_move.from_label`). A visit nobody touched still reads "Confirmed". One that waits for an answer, looks for a pro or is over keeps its own words. The visit's own screen keeps "Confirmed".
2. **A visit that looks for another pro.** Each brand's first customer now has one, in four days, from the seed. The customer asked for another pro yesterday. It stays that way until someone runs `patchwell:assign-pro`. It is not on the first pro's list and holds none of their days.

The mark stays the green check, because a moved visit is confirmed on its new date.

## Checked in the browser

On 2026-12-22, in the desktop app's browser, on `/both`, on a local seeded API.

| What | Result |
| --- | --- |
| Morgan's list has Saturday 26, "Pro not assigned yet", "Looking for a pro". Dana's list does not have it (`pr14/00-seeded.jpg`) | Pass |
| Dana moves Monday 28 to Tuesday 29: both lists say "Moved from Mon 28" | Pass |
| Morgan picks Wednesday 30 for Sunday 27: both lists say "Moved from Sun 27" (`pr14/02-moved.jpg`) | Pass |
| The new visit's own screen says the date stays booked, and why the date cannot change yet | Pass |
| `patchwell:assign-pro` gives it to Kai: Morgan's list says "With Kai", "Confirmed", with the notice "Kai took your visit" | Pass |
| `patchwell:check-booked` before and after that | Pass, 56 days match |
| The label on one line at 390, 375 and 360 px wide | Pass |

At first "Moved from Mon 28" broke into two lines at 390 px (`pr14/01-two-lines.jpg`). The label may now run under the row's arrow. At 320 px it takes two lines, and breaks before the day.

Unverified: Quillmoor in the browser (the seed test covers both brands), a screen reader, iOS and Android.

A row's name for a screen reader is the service and the date, as before. It does not read the tag, "Confirmed" or "Moved from".

## Seen failing

The changed API and app tests failed before the change. Then each of six rules was broken on its own, and each failed at least one test. A seventh, a moved visit with a sentence about its date, failed none, so a test was added and seen failing.

## Review

One separate reviewer, for correctness only. Three low findings.

- Fixed: no test said that the new visit writes no analytics events, so the metric's numbers stay the same.
- Left: the screen reader's name for a row, above. It was so before.
- Left: a seed run by hand between 11 pm and midnight in Mexico City dates the "declined" after midnight. The nightly reset runs at 3 am.
