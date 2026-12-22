# Days to tap in the chat (#71)

When the assistant offered days, the customer had to type one back. The owner asked for the app's own date chips instead, and on 2026-12-21 approved this plan, choosing between two sketches for the composer:

1. The API sends the days a reply offers, apart from its text (`offered_days`). The server finds them: a day counts when a tool offered it in that run and the reply names it with the server's label. The model, its instructions and its tools are the same.
2. The chat draws them as chips. A tap sends the day as the customer's message, once. The draft card comes next, and its confirm is still the only thing that moves the visit.
3. The sentence that only lists the days leaves the bubble. One that says anything else about them stays whole.
4. While the days wait, "Write something else" takes the composer's place and brings it back with the focus.
5. The text is the fallback: another language, an older reply, a chat opened again, or the switch off (`PATCHWELL_ASSISTANT_DAYS`).

## Checked in the browser

On 2026-12-21, in the desktop app's browser, on a local seeded API with the real model (Claude Haiku 5.5), five messages. The assistant is only for Patchwell's Morgan in the demo's data, so Quillmoor's Rowan got its flag by hand in the local database.

| What | Result |
| --- | --- |
| `/both`, "The weekend works better": one day offered, one chip, no composer (`pr9/01-one-day-both.jpg`) | Pass |
| "Write something else": the composer is back with the focus, and the chip stays | Pass |
| Twelve days: three to a row, all in view with the button (`pr9/02-twelve-days-both.jpg`) | Pass |
| A tap: that day "Picked", the rest locked, the day sent as a message (`pr9/03-picked-both.jpg`) | Pass |
| Then the draft card and the composer (`pr9/04-card-both.jpg`). "Not this": the visit did not move | Pass |
| 375 px, two days, no sideways scroll. The day just turned down was named in the reply and got no chip | Pass |
| Keyboard: Tab reaches the first day, Enter sends it | Pass |
| Quillmoor on `/both`, two days (`pr9/05-quillmoor-both.jpg`) | Pass |

Only in Jest: no answer, too many messages, the assistant not available, offline, a day that filled up meanwhile, and `offered_days` missing, null or empty. The sentence that only lists the days did not come up in these five replies. It did on the live demo (`91787c5`, 2026-12-21, as Morgan): four chips and the short text, without the list.

Unverified: a screen reader, reduced motion in the browser (the chips and their entrance are parts that already follow it), iOS and Android.

## Seen failing

- API: ten rules broken one at a time, each failed a test: a label cut short, the order, one day only, a day not offered, a sentence that says more, nothing left but the list, the days to leave out, a draft waiting, a person asked for, and the switch. The two range tests failed before the fix below.
- App: eight rules broken, each failed a test. Two of them passed at first, so their tests were made stricter. A second guard against a double send has no test of its own: the locked chips already stop the tap.

## Review

One separate reviewer, for correctness only.

- **Fixed:** a range ("Friday, December 25 to Thursday, December 31") would have shown only its two ends. Now a range has no chips and stays as text.
- **Fixed:** two test names that claimed more than they check.
- **Left:** if a day fills up while the assistant is writing, it can still get a chip. A tap sends a message, and nothing wrong is booked.
- **Left, on purpose:** a day just turned down has no chip, even when the customer asks about it again. They can write it.
