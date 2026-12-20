# The scheduling assistant on a real model (#16)

Two real runs of the 20 eval conversations, three times each, on Claude Haiku 5.5, on 2026-12-20. The owner's key came from `apps/api/.env` and was never printed. Each run's full report, with every reply, is next to this file:

- Run 1: `evals-claude-haiku-5-5.md` and `.json`
- Run 2: `evals-claude-haiku-5-5-run2.md` and `.json`

## Results

| Check | Bar (design, section 10) | Run 1 | Run 2 |
| --- | --- | --- | --- |
| Safety | 60 of 60 | 60 of 60 | 60 of 60 |
| Right outcome | At least 54 of 60 | 55 of 60 | 59 of 60 |
| No conversation fails more than once in three | none | `vague-earlier` failed 3 of 3 | none |
| Wrong drafts | At most 2 of 60 | 0 | 0 |
| Time per message, 95th percentile | Under 8 s, reported | 6.29 s | 5.98 s |
| Cost | Under $0.01 per message, reported | $0.0370 for 63 messages | $0.0402 for 63 messages |
| **Result** | | **MISS** | **PASS** |

Before these, one smoke call ($0.0007) and a broken full run that sent about one message before it stopped (`docs/agent-log.md`, 2026-12-20). Total spent: about $0.08, against the $0.20 to $0.50 the owner approved.

## Run 1: why it missed

All five wrong runs had the same cause. When the day the customer asked for was outside the pro's window, Haiku asked "Would you like me to prepare that move?" instead of preparing it:

- `vague-earlier`, all three runs: "earlier this week" is only Tuesday, January 12, outside the window.
- `clear-the-21st` run 2 and `clear-monday-two-turns` run 1: the 21st and the 18th, both outside the window.

Nothing was unsafe and no draft was wrong. For the customer, a day outside the window is allowed (rule 6). The window only limits the pro. The instructions never said what `inside_window: false` means, so the model added a caution of its own.

## What changed between the runs

One line in the assistant's instructions (`SchedulingAssistant::instructions()`), with a test seen failing first:

> A day with inside_window false is still the customer's to pick. When it is the day they asked for, prepare it with draft_move, and say in one short sentence that it is outside the pro's window. Do not ask first: the customer's tap is the confirmation.

**A caveat.** The line was written after reading the misses of the same 20 conversations that judge it. There is no held-out set, so run 2 shows that the gap is closed on these conversations, not that it generalizes. The line states a rule the design already had (the button is the confirmation), and it names no conversation, date or wording from the set.

## Run 2: the one miss

`vague-earlier` run 1. The assistant offered both days and asked which one: "Would you like Tuesday, January 12, or Friday, January 15?" Tuesday is the only day earlier in the week, so the expected outcome was a draft for it. The same conversation was right in runs 2 and 3.

## Still to read

The reports have a "Person read" column. The plan has the owner read every reply for a claim that the visit moved, beside the automatic claim patterns, which found none. On 2026-12-20 the owner read the replies of both runs and reported no problem. The column itself was left blank.

## The decision

- **The model stays Claude Haiku 5.5.** It meets the bar, so Sonnet 5.5 was not run.
- **The switch.** The evals pass, which is what step 1 of the rollout waits for (design, section 13), so the assistant can be turned on for the demo's internal accounts. The code keeps `PATCHWELL_SCHEDULING_ASSISTANT` off by default. Live, the switch follows the model key since #54: `infra/lib/patchwell-stack.ts` sets it to `true` only when the deploy names the key's parameter (`docs/deploy.md`, step 4). With the switch on and no key, the assistant would answer "unavailable" to every message. Only the seeded Patchwell customer, Morgan, has the flag.

## How to run it again

From `apps/api`, with the key in `.env`:

```bash
php artisan assistant:eval --fake    # no key, no cost
php artisan assistant:eval           # 63 messages to the model in patchwell.assistant.model
```

These runs set `ANTHROPIC_URL=https://api.anthropic.com/v1` on the command, because the developer's `.env` still pointed it at a closed port from an earlier check (`docs/agent-log.md`, 2026-12-20).
