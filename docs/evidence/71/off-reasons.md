# Old news, locked dates and no signal (#71)

The second half of the audit against "What comes first" in `docs/design/identity.md`. The first is in `first-view.md`. The owner approved both on 2026-12-21.

1. **News that stopped being true (rule 5).** "Dana can make it after all. Saturday, December 26 stands." stayed on the list under a newer offer for the same visit. The approved fix was to hide news about a visit that waits for an answer. In the browser that was not enough: once the customer picked Monday 28, the card came back and still said that Saturday stands (`pr12/01-before-false-notice.jpg`). So that notice is now drawn only while the API says the same on the visit itself. After a refresh that failed, news newer than the visits on screen is drawn as it came.
2. **Dates locked with no way out in sight (rule 4).** "Ask for another pro" got no answer and its sheet was closed: the dates were off, and the button under them said "Pick a date first". The button is now gone, and a note says what happened and what to tap.
3. **No signal (rule 4).** The main buttons of both date pickers, of the offer and of the draft card were off and said "Move to …" as if they worked. They now say "This needs signal to send." under them, and the chat says "Writing needs signal." The note at the top of the screen was already there, but it can be out of view.

## Checked in the browser

On 2026-12-21, in the desktop app's browser, on `/both`, on a local seeded API.

| What | Result |
| --- | --- |
| Dana withdraws an offer and offers again: only the visit that waits is on Morgan's list | Pass |
| Morgan picks Monday 28: the old notice does not come back (`pr12/02-notice-gone.jpg`) | Pass |
| "Ask for another pro" with no answer: the note, and no date button (`pr12/03-dates-locked.jpg`). Sent again, it goes through | Pass |
| No signal, both pickers (`pr12/04-offline-pickers.jpg`) and the chat | Pass |
| Quillmoor: the pro's picker with no signal, and the locked dates (`pr12/05-quillmoor.jpg`) | Pass |
| Quillmoor, after the review's fixes: the notice shows while the date stands, goes with the new offer, and does not come back after the pick (`pr12/06-quillmoor-notice-gone.jpg`) | Pass |

The missing answer was made in the browser, by failing that one request. No signal was made with the browser's own "offline" event. The local queue was run by hand, because the preview has no worker.

Only in Jest: the draft card with no signal, "Write something else" with no signal, and a list that could not refresh.

Unverified: a screen reader, iOS and Android.

## Seen failing

The new tests failed before the change. Then the rules were broken one at a time, and each failed a test.

## Review

One separate reviewer, for correctness only. Six findings. Five are fixed:

- After a refresh that failed, true news was hidden for the first minute.
- "Try again" from an older failed pick stayed over the note about the locked dates.
- On a cold open, "Dana can make it after all" could show and then go.
- Two of those notices for one visit could name different dates. Only the last is drawn.
- "This needs signal" showed under a button that was already sending, or locked for another reason.

**Accepted:** if `pro-move` is turned off after a pro keeps a date, the visit stops saying so, and the list does too.
