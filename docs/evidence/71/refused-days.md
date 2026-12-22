# A day the pro cannot make stays off the customer's list (#71)

The owner found it on the live demo on 2026-12-22. Dana moved a visit from Monday 28 to Tuesday 29 ("Running behind"). Morgan asked the assistant for the 28th again, and it moved the visit back, with Dana. The owner approved the fix the same day.

1. **The rule.** The customer's list was "the pro's days with room". Once the visit left the 28th, that day had room again. Now each visit keeps the days its pro said they cannot make (`refused_dates`), and the customer's list, the move endpoint and the assistant leave them out. A day counts again once the pro moves the visit there or offers it. A new pro starts with none. It is in rule 2 of the design.
2. **The assistant says why.** `list_move_options` now names those days, only when there are any.
3. **Old news.** "Dana moved your visit to Tuesday, December 29" stayed on Morgan's list after the visit had moved on. "Morgan picked Wednesday, December 30" had the same fault on Dana's. Each is now drawn only while it tells the visit's last move.
4. **A day broken in two.** With three days to a row in the chat, "30" broke into two lines (`pr13/00-before-long-answer.jpg`). The chips have less padding at the sides now.

## Checked in the browser

On 2026-12-22, in the desktop app's browser, on `/both`, on a local seeded API with the real model.

| What | Result |
| --- | --- |
| Dana moves Monday 28 to Tuesday 29. Morgan's "Pick a new date" does not list the 28th | Pass |
| Morgan answers Sunday 27's offer with Wednesday 30. "Pick a new date" does not list the 27th, and lists the 28th, which is another visit's day | Pass |
| "can this be on the original date? the 28?": the assistant says Dana can't make it, and names the 27th and the 30th (`pr13/01-assistant-says-why.jpg`) | Pass |
| The same question in three other wordings. No draft for the 28th | Pass |
| Morgan moves the visit on: "Dana moved your visit to Tuesday, December 29" goes | Pass |
| Morgan moves the picked visit on: "Morgan picked Wednesday, December 30" goes from Dana's list | Pass |
| The chat with eleven days: each number on one line | Pass |

The first wording of the tool's hint made the assistant name all eleven days. The hint was shortened, and the answers in the table are from after that.

One answer, to "and why not monday 28?", said that no reason was recorded. The visit does hold the reason, "Running behind", and the app shows it. The assistant is not given it.

The evals were not run again: the new field is left out of every conversation where no day was refused.

Unverified: Quillmoor in the browser (same code, no assistant), a screen reader, iOS and Android.

## Seen failing

Nine of the first eleven API tests failed before the change, and five of the app's. Then each rule was broken on its own, and each failed at least one test.

## Review

One separate reviewer, for correctness only. Six findings. Four are fixed:

- A day the pro offered again stayed refused when the customer picked another of the offered days.
- With no other day to offer, the tool still told the model to name other days.
- Two moves by the pro with the second notice late could show the first one as true.
- The design did not have the rule.

Two are accepted. Visits moved before this change have no refused days: the demo's data is made again every night. A pro who loses a visit and later gets it back by hand starts with none.
