# The first view shows what to do (#71)

An audit of every screen against "What comes first" in `docs/design/identity.md` found places that break its rules. The owner approved six fixes on 2026-12-21, in two pull requests. This is the first: what a customer meets on the main path.

1. **"Pick a new date" (rule 1).** The only button was under every day: with 12 days it started at 1,085 px on a phone 844 px tall. It is now in a bar under the scroll, with the sentence for a failure. It is the pro's bar (#60), now shared by both (`bottom-bar.tsx`).
2. **The chat with an open offer (rule 2).** It asked "Which day works better for you?" with "Another day" and "The weekend", while the API takes only the days the pro offered. It now says why the pro asks and shows those days to tap. A tap sends the day as a message, and the draft card still confirms it.
3. **The tray on the list (rule 1).** It was about the first visit that can move, not the one waiting for an answer. Now the waiting one comes first. It has no suggestions then: neither could be answered.
4. **An old sentence in the chat (rule 5).** "Nothing has changed", from a message that failed, stayed under "Done" after a change was confirmed.

## Checked in the browser

On 2026-12-21, in the desktop app's browser, on a local seeded API with the real model. The assistant is only for Patchwell's Morgan in the demo's data, so Quillmoor's Rowan got it by hand in the local database.

| What | Result |
| --- | --- |
| `/both`: the tray is about Saturday 26, the visit that waits (`pr11/01-tray-about-the-offer.jpg`) | Pass |
| The chat opens with the two days offered (`pr11/02-chat-offer-days.jpg`) | Pass |
| A tap: the day "Picked", the other locked (`pr11/03-day-picked.jpg`). Then the draft card, "Move to Monday" and "Done", and the pro's side shows it | Pass |
| "Not this": the visit did not move, and the days come back after it (`pr11/09-days-back.jpg`) | Pass |
| The picker with 12 days on `/both`: the button in view with nothing scrolled (`pr11/04-picker-both.jpg`) | Pass |
| 390 x 844, at the end of the scroll: a server failure, then another day picked. The days stay at the same pixel, and the button is in view (`pr11/05-picker-failure-390.jpg`). Sent again, it moves | Pass |
| 1440 px (`pr11/06-picker-wide.jpg`) | Pass |
| Quillmoor, the chat and the picker (`pr11/07-quillmoor-chat.jpg`, `pr11/08-quillmoor-picker.jpg`) | Pass |

The server failure was made in the browser, by answering that one request with a 500.

Only in Jest: no answer, a day that filled up, offline, the assistant not available, an offer that opens or closes while the chat is open, words brought from the list, and an earlier chat.

Unverified: a screen reader, reduced motion in the browser, iOS and Android.

The three questions of "What comes first", with nothing scrolled:

| Screen | What to do here | In view, with its button | Required and out of sight |
| --- | --- | --- | --- |
| The pro's "Change the date" (#96, 375 x 667) | Say what happened, then pick a day | Yes | More days, and the note for "Other". The button names the first one missing |
| The customer's "Pick a new date" (390 x 844) | Pick a day | Yes | More days. The button says "Pick a date first" |
| The chat with an open offer (`/both`) | Pick one of the days offered | Yes | Nothing |

## Seen failing

The new tests failed before the change. Then sixteen rules were broken one at a time, and each failed a test. Two had none at first: one got its test (the days are asked once), and the other, clearing the sentence on send, did nothing, so it was removed.

## Review

One separate reviewer, for correctness only. Five findings, none that could lose or double a change, all fixed:

- After "Not this", the pro's days did not come back, and the customer had to write one.
- An offer that arrived after a reply was not shown, and the days from before it could still be tapped.
- A suggestion already in the composer was hidden when an offer arrived.
- The failure kept in the bar could name a date that no longer stands, on both date screens.
- One test did not check the order its name claims.

**Left, from before this change:** if a move gets no answer and the open days then come back empty, the customer's picker says there are none and has no button to send it again.
