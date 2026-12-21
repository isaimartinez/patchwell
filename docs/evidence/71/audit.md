An audit of the demo as a design and product lead would review it, and a ranked list of changes in three areas: assets, UI and the in-app assistant. The demo is shown on Tuesday 2026-12-22, and every merge to `main` deploys the live demo, so the list separates what is small and safe enough for tonight from what should wait until after the call.

## How it was checked

- `main` at `2a5bc55`, run locally: the API on a freshly seeded SQLite database (seeded 2026-12-21 14:10 CST), the Expo app on web, Chrome on macOS. The live demo was not used, so its state is untouched.
- **The assistant was switched on locally** (`PATCHWELL_SCHEDULING_ASSISTANT=true`, the `api-assistant` launch config) with the owner's model key, on Claude Haiku 5.5. Four messages were sent to the model. One more, sent before the key was in place, got the app's "I can't answer right now" state (`11-chat-no-model-375.png`).
- 375 px: the app in a 375 × 812 frame, since Chrome does not shrink its window below 500 px. 1440 px: a 1440 × 900 frame.
- People: Morgan (customer) and Dana and Kai (pros) on Patchwell, and Rowan on Quillmoor. Covered: the person picker, both visit lists, the visit screen, the pro's move, the customer's change of date, the proposal answered, the assistant from the list's tray, a draft, "Not this", a second draft and confirm.
- Compared against `docs/design/identity.md` (including its motion list) and `docs/design/screens.html`.
- Screenshots are in `docs/evidence/71/audit/` on branch `docs/71-audit`, which is not pushed yet. They are named next to each finding.

## What already works

- The brand swap is clean: Quillmoor's colors, fonts, plain wordmark and people all come through (`31-quillmoor-list-375.png`, `32-quillmoor-confirmed-375.png`).
- The date chips on the proposal and picker screens are strong: big tight numerals, mono weekdays and a clear picked state (`05-proposal-picked-375.png`, `14-pro-move-375.png`).
- The draft card in chat matches the "Change ready" screen of `screens.html`: NOW and NEW tiles with "to" between them, no stitch, and "Nothing has changed yet" (`42-chat-draft-375.png`).
- The model's replies follow the rules: it prepares a day outside the window without asking first, and it never said a visit moved before the confirm.

## Findings

### Demo risks (the first minute of the demo)

1. **The list's assistant tray asks about a visit that cannot move.** The tray picks the first visit that allows `message_assistant` (#64, criterion 3). With the seed, that is always tomorrow's visit, and its `change_date` is blocked with `past_cutoff`. So the first tap on "Another day" opens "Which day works better for you?" about Tuesday, December 22, and the model answers "I can't move this visit here, so I can't offer you another day." It also does not say why. On demo day this is the same: the seed's first visit is always the next day. (`02-customer-list-375.png`, `08-visit-closed-375.png`, `09-chat-first-375.png`, `40-chat-tray-visit-cannot-move-375.png`)
2. **The glass tray does not blur on web.** The tray's `backdrop-filter` is set (blur 24, saturate 170%), but the `Enter` wrapper that brings it in leaves `transform: matrix(1, 0, 0, 1, 0, 0)` on its parent, and Chrome then blurs nothing. The rows show sharp through the tray, and "About Tuesday, December 22" runs into the row text under it. Clearing that transform in the page brings the blur back. The back capsule and the links group on the visit screen have no such parent and blur. It was seen at 375 and 1440 px, inside and outside the frame. The #64 screenshots show the tray blurred, so when this started is unknown. On the live demo: unverified. (`02-customer-list-375.png`, `21-customer-list-1440.png`, `22-tray-no-blur-zoom.png`, `23-tray-blur-with-transform-cleared.png`)
3. **The assistant made a false statement after "Not this".** Morgan asked for Saturday, the model prepared it, and Morgan tapped "Not this". Morgan then asked for Monday. The model prepared Monday correctly, but added: "I also need to correct my last message: I hadn't actually prepared a move to Saturday, December 26 earlier. That was my mistake." It had. The cause is in `apps/api/app/Actions/AnswerMessage.php`: the history sent to the model holds only the text of earlier messages. It holds no tool results, and nothing about a draft the customer turned down. So the model sees its own "I've prepared the move", cannot find the draft, and invents an apology. No eval conversation covers a message after "Not this". (`43-chat-not-this-375.png`, `44-chat-false-correction-375.png`)

### UI that reads as plain, generic or unfinished

4. **The confirmed moment is smaller than the approved design.** `screens.html` ("Moved, customer") has a small "WAS THU 14" tile, two dots, and a large "NOW SAT 16" tile with big numerals. identity.md asks for `dateHero` (76/72) for the new date, and a stitch of 8 px dashes with 6 px gaps, 3 px thick, between two 8 px dots. The app shows two equal boxes holding sentence labels ("Saturday, December 26") and a thin dotted line. In chat, the same component squeezes "December 27" onto three lines. This is the product's signature moment, and it is the least designed screen. (`07-confirmed-375.png`, `45-chat-confirmed-375.png`, `50-design-moved-screens-html.png`)
5. **The customer's list does not say what needs them.** The visit "Waiting for you" is second in a list of identical "Lawn mowing / With Dana" rows. Past visits are mixed into the same list with no heading. Past status tags repeat the date and wrap to three lines ("Completed on Friday, December 11"). "This visit was cancelled" has no icon, against identity.md's "status is never color alone". (`02-customer-list-375.png`, `03-customer-list-past-375.png`)
6. **The pro's list is the customer's list with another name.** There is no summary of the week and no sign of what changed. Riley's three seeded visits on Wednesday, December 30 show as three identical rows. Kai, with nothing coming up, sees one past visit and two thirds of a blank screen, with no "nothing coming up" line. (`12-pro-list-375.png`, `15-kai-no-upcoming-375.png`)
7. **The proposal screen stacks seven things.** Two of them are disabled grey slabs ("Pick a date first", "Change the date") and a line explains the second. The picked chip uses a text mark (✓). The design groups "Write to the assistant" and "Ask for a person" in one glass links group with icons; the app has a bordered button and a separate row. (`04-proposal-375.png`, `06-proposal-actions-375.png`)
8. **The customer's date picker is a wall of chips.** Ten or more identical chips, with no grouping by week and no sign of which days fall in the window. (`25-reschedule-1440.png`)
9. **At 1440 px the app is a narrow column between empty margins.** The wash is faint and the column's edge is hard. On a laptop in a call this is how the app will be seen. (`20-picker-1440.png`, `24-visit-1440.png`, `26-chat-first-1440.png`)

### The assistant's chat

10. **The first moment is generic.** One bubble, "Which day works better for you?", and two fixed chips ("Another day", "The weekend") fill the top quarter; the rest is empty. Nothing shows the visit or the days Dana has open. "The weekend" is offered even when the visit is already on a Sunday, and the model then has to explain that. (`09-chat-first-375.png`, `26-chat-first-1440.png`, `41-chat-weekend-reply-375.png`)
11. **Working is two grey bars for several seconds.** Locally the first three answered messages took 1.6, 3.1 and 3.7 s (the browser's resource timings; the fourth was not timed). The evals measured a 95th percentile of 5.98 s (`docs/evidence/16/evals.md`). Nothing says what is happening. The reply arrives in one piece; the API has no stream or step events, so the app cannot honestly say "checking Dana's days" today. (`10-chat-working-375.png`)
12. **Dates in replies are prose only.** "The other weekend options are Saturday, December 26 and Sunday, January 3": the customer has to type one back. The reply has `reply`, `draft` and `handed_off`, and no list of the days the model was shown (`AssistantReplyResource`), so tappable dates need an API change. (`41-chat-weekend-reply-375.png`)
13. **Words the customer does not use.** "Inside Dana's window" comes from the tools. The reply and the card repeat "Nothing has changed yet". After "Not this", the chat shows a quiet line and no next step. (`42-chat-draft-375.png`, `43-chat-not-this-375.png`)

### Assets

14. **No app icon, splash art or web favicon.** `app.config.ts` has no `icon`. The splash is the brand's background color only. On web, `/favicon.ico` returns the app's HTML. Already listed in `docs/STATUS.md`, Open questions.
15. **No illustration anywhere.** Empty and confirmed states are text only. Any illustration must be built from tokens so both brands work, with no grass or leaf marks and no lawn green.

## Ranked changes

WOW gain is for someone watching the demo. Effort: S is a few hours, M is a day, L is several days. Risk is the risk to the live demo if it merges.

| # | Change | Finding | WOW gain | Effort | Risk to live demo | API change | Bucket |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | The tray asks about the first visit whose actions include both `message_assistant` and `change_date`, else the first with `message_assistant` as today. The app reads the API's actions and adds no rule. Changes #64 criterion 3. | 1 | High: the demo's first tap stops being a dead end | S | Low: one line of selection plus a test | No | **Tonight** |
| 2 | The tray blurs again: `Enter` leaves no transform once it has arrived, or the tray is not wrapped in it. Check the chat composer the same way. | 2 | Medium-high: the first screen stops looking broken | S | Low | No | **Tonight** |
| 3 | The confirmed moment as designed: a small WAS tile and a large NOW tile with mono labels and big day numbers (`tileOf`, as the list's date tile already does), and the stitch at its specified dashes, thickness and end dots. One component, `MovedStitch`, so the visit screen, the chat and the pro's visit all get it. Reduced motion keeps its fade. | 4 | High: the signature moment of the product | S-M | Low-medium: one shared component, with tests | No | **Tonight** |
| 4 | The assistant knows what happened to its drafts: the history sent to the model says when the customer turned a draft down or confirmed it, plus a new eval conversation for a message after "Not this", run on the real model (about $0.04). | 3 | High for trust: removes a false statement | M | Medium: it changes the model's input on the live demo | Yes | After the call. Until then, do not show "Not this" followed by a new request live |
| 5 | Tappable dates in replies: the reply lists the days the run showed the model (label and id), and the app shows them as chips that send that day as the customer's message. | 12 | High: the agent feels like a product, not a chat box | M | Medium | Yes | After the call |
| 6 | A first chat moment built from the visit: its date tile, and Dana's next open days as chips from the move-options call the picker already makes, in place of the two fixed suggestions. | 10 | Medium-high | M | Low-medium | No | After the call |
| 7 | An honest working step: the API streams its steps (`get_visit`, `list_move_options`) so the app can say "Checking Dana's open days…" only when it is true. | 11 | Medium-high | L | Medium | Yes | After the call |
| 8 | The customer's list: the visit that needs an answer lifted to the top as the asking card (`cardAsk`), Upcoming and Past headings, past rows quieter, the cancelled tag with an icon. | 5 | Medium | M | Low | No (shorter past labels would be an API change) | After the call |
| 9 | A pro summary at the top of the pro's list ("This week: 5 visits"), and a "Nothing coming up" line for a pro with no upcoming visits. | 6 | Medium | S-M | Low | No | After the call |
| 10 | App icon, splash and web favicon from each brand's patch, in the brand folder, checked by the schema and the brand scan. | 14 | Medium (the browser tab and the phone's home screen) | M | Low-medium: build config, native unverified | No | After the call |
| 11 | Flat SVG illustrations for empty and confirmed states, drawn from tokens so both brands work. | 15 | Medium | M-L | Low, but needs a design review | No | After the call |
| 12 | Wide web: frame the column (rounded edges and a shadow over the wash) so 1440 px reads as a designed view. | 9 | Medium | S | Low | No | After the call |
| 13 | The proposal screen as `screens.html`: no disabled slabs, one links group with icons, the picked check as an icon. | 7 | Low-medium | S-M | Low | No | After the call |
| 14 | The customer's picker grouped by week, with the window's days marked. | 8 | Low-medium | M | Low | No | After the call |
| 15 | The seed: Riley's three visits on one day read as a bug on Dana's list. | 6 | Low | S | Low, but the metric's seeded history reads them | Seed only | After the call |

## Recommendation

Tonight: 1, 2 and 3, each its own pull request, mobile only, no API change, each under 400 lines and verified on both brands at 375 and 1440 px. 1 and 2 fix what a viewer would see in the first minute. 3 is the only pure polish item, and it builds what `screens.html` already approved.

If time is short, ship 1 and 2 and leave 3. An earlier review today warned that more visual polish is a weaker signal than outcomes, and that the biggest risk is breaking the live demo the night before. Finding 3 is the one outcome-level issue, but its fix changes the model's input and needs a real eval run, so it waits. For the call, the safer path is to not show "Not this" followed by a new request.

## Not verified

- Whether the tray's missing blur also shows on the live demo, and in Safari.
- iOS and Android for every finding: this audit was web only.
- Reduced motion: not checked in this audit (nothing was changed).
- The proposal draft through the assistant was not repeated here; #16's evidence covers it.

## Acceptance criteria

For the three "tonight" changes, if the owner approves them. Mobile only, no API change, one pull request each.

PR 1, the tray asks about a visit that can move (change 1):

1. On the customer's list, the tray is about the first visit, in the API's order, whose `allowed_actions` include both `message_assistant` and `change_date`. With none, it is about the first that allows `message_assistant`, as today. With none of either, there is no tray, and a pro never sees it.
2. Tapping the tray or a suggestion opens that visit's chat, and a suggestion arrives written in, not sent, as #64 had it.

PR 2, the glass blurs (change 2):

3. Once an `Enter` has arrived, it leaves no transform on its view, so glass inside it blurs on web. Its rise, drop and fade, and the reduced-motion fade, are unchanged.
4. On web, every glass part blurs what scrolls beneath it: the list's tray, the chat's composer, the back capsule and the links group, at 375 and 1440 px on both brands.

PR 3, the confirmed moment as designed (change 3):

5. A moved visit shows a small WAS tile (mono "WAS THU" over the day number) and a large NOW tile (mono "NOW SAT" over the day number in `dateHero`), with the stitch between them: 8 px dashes with 6 px gaps, 3 px thick, between two 8 px dots, in `primary`. Its accessible label is unchanged ("Moved from … to …", the API's labels).
6. The motion is unchanged: the stitch draws in `state`, the new date fills in `quick` from 150, `confirm` in all, with the success haptic; with reduced motion the stitch is already drawn and the new date fades in with `reducedFade`. It plays only after the API returned the moved visit.
7. The same component is used on the visit screen, in the chat after a confirm, and on the pro's visit. At 375 px no day number wraps, in the chat card too.

For all three:

8. Every value comes from `src/theme` and the brand folders, `scripts/brand-scan.mjs` passes, both brands are checked at 375 and 1440 px, and `scripts/gate.sh` is green.
