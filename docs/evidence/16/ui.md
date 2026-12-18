# UI evidence for #16

Branch `feat/16-scheduling-assistant` at `38460ff`, Chrome on macOS, 390 × 844, run on 2026-12-18 (UTC). The Expo web app ran on port 8081 against the API on port 8000, after `migrate:fresh --seed`, with the assistant's switch on in a local `.env`.

No model key is set, so every message to the assistant gets 503 `assistant_unavailable` from the real API. That is the "Not available" state below. To show the states that need a draft, a draft was made on the server with the tools' own classes (`list_move_options`, then `draft_move`, as the model calls them) and the chat was opened again. Everything after that, confirm, "Not this", the 409s and the handoff, went through the app and the real API. A reply written by a real model is **unverified**: it waits for the owner's key and OK.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 2. The card: now, new, the pro and "Nothing has changed yet"; confirm moves the visit | pass: "Move to Monday" moved Thursday, December 24 to Monday, December 28, the stitch and "Done. Dana is coming Monday, December 28." showed, and the visit screen showed the new date | ![](ui/2-change-ready.jpg) ![](ui/2-confirmed.jpg) ![](ui/2-visit-after.jpg) |
| 3. "Not this" | pass: "You turned this change down. Monday, December 28 stays." | ![](ui/3-before-not-this.jpg) ![](ui/3-discarded.jpg) |
| 3. The visit changed after the draft | pass: the visit was moved to December 31 with the buttons' endpoint, then "Move to Wednesday" answered 409 `visit_changed`: "This visit changed after I wrote that, so the change no longer applies. Tell me again which day works." | ![](ui/3-no-longer-valid.jpg) |
| 3. The day was taken after the draft | pass: Dana's December 29 was filled on the server, then "Move to Tuesday" answered 409 `option_unavailable`: "Tuesday, December 29 was just taken, so nothing changed. Thursday, December 31 still stands. Which other day works?" | ![](ui/3-day-taken.jpg) |
| 4. With Dana's proposal open, a draft for one of its dates accepts it | pass: "Move to Saturday" on the December 23 visit; on the server the visit is on December 26 and the proposal is `accepted` | ![](ui/4-proposal-draft.jpg) ![](ui/4-proposal-confirmed.jpg) ![](ui/4-visit-after.jpg) |
| 5. The model fails: "Pick a date yourself" and "Ask for a person" | pass: the customer's bubble stays, then "I can’t answer right now. Nothing has changed, and you can do this without me." With a proposal open, "Pick a date yourself" goes to the visit, where Dana's dates are | ![](ui/5-not-available.jpg) ![](ui/5-pick-yourself-proposal.jpg) |
| 5. Handed to a person | pass: the sheet says the person sees "your chat with the assistant"; after asking, the chat shows "A person will read this chat. You won’t have to repeat it." | ![](ui/5-ask-person-sheet.jpg) ![](ui/5-handed-off.jpg) |
| 6. The assistant off for the customer | pass: with Morgan's `scheduling-assistant` flag off, the visit has no "Write to the assistant" and keeps "Change the date" and "Ask for a person"; the chat has no composer, and the draft made before can still be confirmed | ![](ui/6-visit-link.jpg) ![](ui/6-switched-off-visit.jpg) ![](ui/6-switched-off-chat.jpg) |

The global switch was turned off over curl in `api.md`. In the browser the customer's flag was used instead, which lists the same actions.

## States of the assistant screen

| State | Result | How it was reached | Evidence |
| --- | --- | --- | --- |
| Loading | pass: still blocks, no spinner | API stopped, chat opened (the read retries) | ![](ui/state-loading.jpg) |
| Empty | pass: "Which day works better for you?" with the composer's example | A visit with no messages | ![](ui/state-empty.jpg) |
| Working | browser: **unverified**, the reply failed too fast to capture. Jest: "while it works, shows the message and still blocks, sends no key, and takes no second message" | | |
| Error | pass: "We couldn’t load your chat. Nothing about your visit has changed." with "Try again" | API stopped, chat opened | ![](ui/state-error.jpg) |
| Offline | pass: the offline note, the card's buttons and Send disabled | The browser's `offline` event, as #15's evidence does | ![](ui/state-offline.jpg) |
| Rate limited | pass: "Too many messages for now, so that one wasn’t sent. Nothing has changed. Try again in 58 seconds." The text stays in the composer | Ten messages over curl in the same minute, then one in the app | ![](ui/state-rate-limited.jpg) |

## Seen while checking

- After a 409 `option_unavailable`, the draft stays pending by design (plan step 10), so opening the chat again shows the same card for the taken day. Tapping it again answers the same 409. Not changed here.

Reduced motion: Jest "with reduced motion, the card only fades in, and the confirmed stitch is drawn while the new date fades in" passes. Browser: **unverified**.

GIF of a draft confirmed: recorded in Chrome, not exported yet (an export is a download and waits for the owner's OK).

## A Quillmoor build, after merging #14

Run on 2026-12-18 in the desktop app's browser at 390×844. Claude in Chrome was not connected. Setup:
- `EXPO_PUBLIC_BRAND=quillmoor` on web, against a freshly seeded API with this branch and PR #37 merged locally;
- the switch on, and the flag turned on for Rowan, Quillmoor's customer, with Pennant;
- the draft made with the assistant's own tools (`list_move_options`, then `draft_move`), since no model key is used.

| Step | Result |
| --- | --- |
| Sign in as Rowan, open the December 24 visit, tap "Write to the assistant" | The chat shows the draft card: Avery, Quillmoor's pro, on Monday, December 28 (`ui/23-quillmoor-draft.jpg`). Pass |
| Tap "Move to Monday" | "Done. Avery is coming Monday, December 28." The header now says Monday, December 28 (`ui/24-quillmoor-confirmed.jpg`). Pass |
| Events in the database | `Change Draft Created`, `Visit Moved`, `Change Draft Confirmed`, all with brand `quillmoor`. The draft is `confirmed`. Pass |

The colors and fonts are Quillmoor's, from its `brand.json`.
