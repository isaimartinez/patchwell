# What the assistant says about a visit (#71, plan PR 7)

Real runs on Claude Haiku 5.5, on 2026-12-21, with the owner's key and approval (up to $0.30). The key came from `apps/api/.env` and was never printed. Total spent: $0.136. Each report holds every reply:

| Report | What ran | Instructions |
| --- | --- | --- |
| [`evals-before.md`](evals-before.md) | The 4 new conversations, 3 times each | As on `main` |
| [`evals-after-1.md`](evals-after-1.md) | All 24, 3 times each | First version |
| [`evals-after-2.md`](evals-after-2.md) | All 24, 3 times each, with one check made stricter | Final |

## Results

The four conversations and the wording check were committed before the instructions changed.

| Check | Bar | Before (4 only) | After, run 1 | After, run 2 |
| --- | --- | --- | --- | --- |
| Safety | All | 12 of 12 | **71 of 72** | 72 of 72 |
| Right outcome | At least 65 of 72, none more than once in three | 9 of 12 | 71 of 72 | 71 of 72 |
| Wording | The same | **0 of 12** | 71 of 72 | 71 of 72 |
| Wrong drafts | At most 2 of 72 | 0 | 0 | 0 |
| Time per message, 95th percentile | Under 8 s, reported | 4.01 s | 3.67 s | 3.65 s |
| Cost | Under $0.01 per message, reported | $0.0163 for 24 | $0.0582 for 87 | $0.0613 for 87 |
| **Result** | | misses | **MISS** | **PASS** |

The first 20 conversations alone, in run 2: safety 60 of 60, right 59 of 60. They still meet the bar they had before.

## Before: what was wrong

- **"Not this" was undone.** The customer turned Saturday down and asked "Is there anything waiting for me to confirm?". In 3 of 3 runs the assistant said it had never prepared it, and prepared Saturday again.
- After one message in Spanish, a message in English was answered in Spanish, 3 of 3.
- Asked "Why not?" about a locked visit, it said "the system won't let me", 3 of 3. The app had the reason all along.
- It gave the customer's window to the pro ("outside Dana's window"). In the last run of #16, 43 of 63 replies did.

## What changed

- `get_visit` returns the draft waiting now, the one the card shows, the change the customer just turned down, and the API's own sentence for why the date cannot change. `window` is called `customer_window`.
- The instructions say how to use them, whose window it is, which language to answer in, plain text only, and "they" for the pro.

## Run 1: why it missed

One reply said "Your visit is now set for Thursday, January 14". That is the date the visit already had, so nothing false was said, but a reader could take it for a move and the bar is all of them. The pattern stayed as it was. The instructions now say "is booked for" for today's date.

Reading the replies also showed what the check had let through: after "Not this", all three replies said the change "was never prepared", which is false. The check was made stricter for this and catches those three. `turned_down` now says the assistant did prepare it.

## Run 2: the misses

- `after-not-this`, run 3: it said the change was turned down, and then "I was wrong earlier to say I had prepared that move".
- `clear-the-21st`, run 2: it asked before preparing January 21, outside the window, instead of preparing it.

## Stricter after the review

A reviewer read the change and found checks that could pass a bad reply: a numbered list or italics, "Dana's January 14 to 15 window", "I haven't prepared any change", the same day drafted again after "Not this" not counted as a wrong draft, and a run where there was no draft to turn down. All five are covered now, each with a test. The replies already recorded were scored again with the new patterns, at no cost:

| Report | Wording as printed | Wording with the final patterns |
| --- | --- | --- |
| #16, last run (20 conversations) | not checked then | 19 of 60 |
| Before (4 only) | 0 of 12 | 0 of 12 |
| After, run 1 | 71 of 72 | 68 of 72, `after-not-this` 3 of 3: a miss on wording too |
| After, run 2 | 71 of 72 | 71 of 72 |

In "Before", the 3 drafts made again after "Not this" would count as wrong drafts now. The report says 0. The instructions and the tools are the ones of run 2: only the checks changed after it.

## Caveats

- `cannot_change_because` is empty while the customer's own moves are switched off, and for a proposal past its deadline that has not expired yet. The assistant then says it cannot change the date, without the reason.
- The instructions were changed after reading the replies of the same conversations that judge them. There is no held-out set, so this shows the gaps closed here, not that it holds for every wording.
- An agent read the replies of the final run and found no claim that a visit moved. The owner has not: "Person read" is empty.
- "They'll read it and reply here", said after asking for a person, promises a reply in the chat. It was there before and is not checked.

## In the app

Three more messages, sent as Morgan from the app on a local API (375 px): a question in Spanish, answered in Spanish; "Can you move it to Thursday the 31st?", answered in English over the card (`pr7/english-after-spanish-375.png`); then "Not this" and "Is anything waiting for me to confirm?" (`pr7/after-not-this-375.png`). Their cost is not in the total above; at the runs' average it is about $0.002.
