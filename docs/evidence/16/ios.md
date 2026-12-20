# iOS evidence for #16

The same run as [`../14/ios.md`](../14/ios.md): `main` at `5838b4c`, a Debug build of each brand on the iOS Simulator (iOS 27.0), the API on a freshly seeded database behind the fault proxy. Run on 2026-12-18 between 23:04 and 23:28 UTC. No app code was changed.

**The switch.** The assistant's global switch was turned on for the API process only (`PATCHWELL_SCHEDULING_ASSISTANT=true php artisan serve --no-reload`), not in the local `.env`: this agent's permission rules do not let it read or edit `.env` files. `--no-reload` makes `artisan serve` pass the shell's variables to the server, and `GET /visits` then listed `message_assistant` for Morgan. No model key was set anywhere.

**No model key.** Every message to the assistant got 503 `assistant_unavailable` from the real API, which is the "Not available" state below. To show the states that need a draft, a draft was made on the server the way #16's web check did: the assistant's own tools, `list_move_options` then `draft_move`, run in `php artisan tinker` with the visit's customer. Everything after that went through the app and the real API. **Anything that needs a model answer is unverified, no model key**: criterion 1, a real reply, and a draft or handoff made by the model.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. The model only reads this visit and drafts from offered options | **unverified, no model key** | |
| 2. The card: now, new, the pro and "Nothing has changed yet"; confirm moves the visit | pass: "Move to Tuesday" moved Saturday, December 26 to Tuesday, December 29, with the stitch and "Done. Dana is coming Tuesday, December 29." On the server: the draft `confirmed`, `Change Draft Created`, `Visit Moved` with `via: assistant`, `Change Draft Confirmed` | ![](ios/2-change-ready.png) ![](ios/2-confirmed.png) |
| 3. "Not this" | pass: "You turned this change down. Tuesday, December 29 stays." | ![](ios/3-discarded.png) |
| 3. The visit changed after the draft | pass: the visit was moved to January 1 over curl with the buttons' endpoint while the card was open; "Move to Thursday" then showed "This visit changed after I wrote that, so the change no longer applies. Tell me again which day works." | ![](ios/3-no-longer-valid.png) |
| 3. The day was taken after the draft | pass: Dana's December 31 was filled in the database; "Move to Thursday" showed "Thursday, December 31 was just taken, so nothing changed. Friday, January 1 still stands. Which other day works?" | ![](ios/3-day-taken.png) |
| 3. A newer draft replaces an older one | **unverified** on iOS: not looked at on purpose | |
| 4. With Dana's proposal open, a draft for one of its dates accepts it | pass: "Move to Saturday" on the December 23 visit; the proposal became `accepted`, and `Reschedule Accepted` and `Visit Moved` were written with `via: assistant` | ![](ios/4-proposal-draft.png) ![](ios/4-proposal-confirmed.png) |
| 5. The model fails: "Pick a date yourself" and "Ask for a person" | pass: the customer's bubble stays, then "I can’t answer right now. Nothing has changed, and you can do this without me." "Pick a date yourself" opens the picker | ![](ios/5-not-available.png) ![](ios/5-pick-yourself.png) |
| 5. Handed to a person | pass: the sheet says the person sees "your chat with the assistant"; after asking, "A person has this visit" and "A person will read this chat. You won’t have to repeat it." One handoff in the database, and `Person Requested` with `via: buttons` (see finding 3) | ![](ios/5-ask-person-sheet.png) ![](ios/5-handed-off.png) |
| 6. The assistant off for the customer | pass: with Morgan's `scheduling-assistant` flag set to false in the database, the visit has no "Write to the assistant" and keeps "Change the date" and "Ask for a person". The chat, opened by its link `patchwell://visits/<id>/assistant`, has no composer, and a draft made before the switch was confirmed | ![](ios/6-switched-off-visit.png) ![](ios/6-switched-off-chat.png) ![](ios/6-switched-off-confirmed.png) |

## States of the assistant screen

| State | Result | How it was reached | Evidence |
| --- | --- | --- | --- |
| Loading | pass: still blocks, no spinner | The proxy held `assistant/messages` 8 s, after a new sign-in | ![](ios/state-loading.png) |
| Empty | pass: "Which day works better for you?" with the composer's example | A visit with no messages | ![](ios/state-empty.png) |
| Working | pass, seen for the first time outside Jest: the customer's bubble, still blocks for the reply, and Send disabled | The proxy held the `POST` 6 s. The bubble shows only "Can it be next": the simulator's typing tool sends keys in a burst, and the Send tap came before the last ones reached the field. The next message, typed and checked in the field before sending, arrived whole | ![](ios/state-working.png) |
| Error | pass: three reads, 0.5 s apart, each answered 500, then "We couldn’t load your chat. Nothing about your visit has changed." "Try again" loaded the chat | The proxy answered 500 to `assistant/messages`, after a new sign-in | ![](ios/state-error.png) |
| Rate limited | pass: "Too many messages for now, so that one wasn’t sent. Nothing has changed. Try again in 31 seconds." The text stays in the composer | Ten messages over curl in the same minute (all 503), then one in the app | ![](ios/state-rate-limited.png) |
| Offline | **unverified** | As in #31: the simulator shares the Mac's network | — |

## Findings

1. **With the keyboard open, the first tap on a chat button only closes the keyboard.** Seen twice on iOS: after sending a message, the first tap on the buttons under the reply only closed the keyboard, and a second tap was needed. The chat's `ScrollView` (`src/app/visits/[id]/assistant.tsx:481`) sets no `keyboardShouldPersistTaps`, and React Native's default, `never`, spends the first tap on closing the keyboard. Not fixed here.
2. **The switched-off notice contradicts the confirmed move.** With the assistant off, after confirming a draft made earlier, the chat shows "Done. Dana is coming Tuesday, December 29." and right under it "You can’t write to the assistant about this visit now. Nothing has changed, and you can do this without it." (`assistant.tsx:55`). Not fixed here. ![](ios/6-switched-off-confirmed.png)
3. **A question about the metric, not an iOS fault.** The chat's own "Ask for a person", offered when the model fails, calls the ordinary handoff endpoint, so the event is `Person Requested` with `via: buttons`. `docs/metrics/scheduling-assistant.sql` counts a visit as reached by the assistant only on `Change Draft Created` or `Person Requested` with `via: assistant`, so a customer who wrote to the assistant, got "I can’t answer right now" and asked for a person is not counted. The same happens on web. Whether that is intended is for the owner.

## Seen on the way

- After reopening the chat, the customer's earlier messages show with no reply under them: the "I can’t answer right now" replies are not kept. Whether they should be is a product question.

## Quillmoor

On the Quillmoor build, with the flag turned on for Rowan in the database (as #16's web check did) and a draft made with the tools: the card shows Avery, Quillmoor's pro, and "Move to Tuesday" moved Monday, December 28 to Tuesday, December 29. `Change Draft Created`, `Visit Moved` (`via: assistant`) and `Change Draft Confirmed` all carry brand `quillmoor`. The handoff sheet names the Quillmoor team ([`../14/ios/quillmoor-ask-person.png`](../14/ios/quillmoor-ask-person.png)). ![](ios/quillmoor-draft.png) ![](ios/quillmoor-confirmed.png)

## Motion with Reduce Motion on

The same recording as `../15/ios.md`. The card fades in with no rise, and confirming crossfades into Was and Now with the stitch already drawn and no growth: ![](ios/rm-card.png) ![](ios/rm-confirmed.png) ![](ios/16-confirm-ios-reduced-motion.gif) Opening the chat from the visit slides sideways, the navigation stack's own transition (see `../15/ios.md`). With Reduce Motion off, the card and the confirm were not recorded on iOS.

## Sizes and text

- iPhone 17e: the card fits with both buttons above the composer: ![](ios/size-small-card.png)
- iPhone 17e with Dynamic Type at XXXL (after restarting the app): the bubbles, the card's text and buttons grow, nothing is clipped: ![](ios/size-small-card-text-xxxl.png)
- iPhone 18 Pro Max: ![](ios/size-large-card.png)
- The Debug build's "Open debugger to view warnings" toast covers the composer in some screenshots; it is not in a release build.

## Not covered

- A model's reply, criterion 1, and a draft or handoff made by the model: **unverified, no model key**.
- Offline, haptics, Android, a release build and a real phone: **unverified**.
