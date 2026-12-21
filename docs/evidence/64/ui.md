# UI evidence for #64, PR 1: the assistant up front

Branch `feat/64-assistant-up-front`, Chrome on macOS, on Monday 2026-12-21. The API ran locally on a database seeded with `php artisan migrate:fresh --seed` that day, with `PATCHWELL_SCHEDULING_ASSISTANT=true` (the `api-assistant` launch config). Only Patchwell's Morgan has the assistant's flag (design, section 13), so only Morgan can see it. "Before" is `main` at `bed59aa`, with its app code put back in the working tree for the shots and then restored with `git checkout HEAD -- apps/mobile/src`.

**How the widths were taken.** As in #62: the app in an iframe of exactly 1440 × 900 or 375 × 812 on its own origin, because Chrome's window could not be resized. The 375 shots cut at 812 px tall.

**The API's switch.** `composer dev` runs `artisan serve`, which drops environment variables it does not list, so the switch never reached the API. The `api-assistant` launch config runs PHP's built-in server instead, which keeps it.

## Criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. A floating glass composer on the customer's list, with a prompt and two suggestions | pass | List shots below. `assistant-entry-test.tsx`: "floats the assistant at the bottom of the customer's list…" |
| 2. Only when a visit allows `message_assistant`; never for a pro | pass | Browser: no tray for Dana, a pro, or for Quillmoor's Rowan, who has no flag. `assistant-entry-test.tsx`: "offers no assistant when no visit allows it, and never to a pro" |
| 3. Opens the first such visit's chat; a suggestion is written in, never sent | pass | Browser: "The weekend" opened `/visits/<Tuesday's visit>/assistant?ask=The+weekend+works+better`, and the composer held "The weekend works better". Nothing was sent. `assistant-entry-test.tsx` and `assistant-test.tsx` check that no POST was made |
| 4. "Write to the assistant" is a button with an icon | pass | Visit shots below. `visit-screen-test.tsx`: "makes "Write to the assistant" a button with the brand's mark…" |
| 5. The brand's mark beside the assistant's messages, and the greeting offers the suggestions | pass | Chat shots below. `assistant-test.tsx`: "draws the brand's mark beside each of the assistant's messages…" and "offers two suggestions under the greeting…" |

Criteria 6 to 10 belong to PR 2.

## Patchwell (Morgan)

| Screen | Before 1440 | After 1440 | Before 375 | After 375 |
| --- | --- | --- | --- | --- |
| Customer list | ![](before/patchwell-1440-customer-list.png) | ![](after/patchwell-1440-customer-list.png) | ![](before/patchwell-375-customer-list.png) | ![](after/patchwell-375-customer-list.png) |
| Visit, Tuesday | ![](before/patchwell-1440-visit.png) | ![](after/patchwell-1440-visit.png) | ![](before/patchwell-375-visit.png) | ![](after/patchwell-375-visit.png) |
| Chat | ![](before/patchwell-1440-chat.png) | ![](after/patchwell-1440-chat-from-suggestion.png) | ![](before/patchwell-375-chat.png) | ![](after/patchwell-375-chat-from-suggestion.png) |

The "after" chat was opened from the list's "The weekend" chip, so its composer holds the sentence. The "before" chat was opened from the visit screen's link.

## Quillmoor (Rowan)

Rowan has no assistant flag, so nothing of this PR shows, and the list is the same as #62's ([before](../62/after/quillmoor-375-customer-list.png)).

| After 1440 | After 375 |
| --- | --- |
| ![](after/quillmoor-1440-customer-list.png) | ![](after/quillmoor-375-customer-list.png) |

Quillmoor's mark is the plain filled square, with no stitch, because its wordmark style is `plain`. It is checked in Jest only: the suite passed with `EXPO_PUBLIC_BRAND=quillmoor` and `--no-cache`. By eye it is unverified, since no Quillmoor customer has the assistant.

## What changed during verification

The first tray put each suggestion on its own line, and cut off "About your visit on Tuesday, December 22" at 375, so the tray covered almost a third of a phone's screen. The chips now show short labels ("Another day", "The weekend"), while each still writes the plan's sentence ("Move it to another day", "The weekend works better"). The line now reads "About Tuesday, December 22", as the plan wrote it. Both fit on one line at 375.

## Tests

- **Seen failing on `main`'s code:** the 9 new tests, and the #62 links test, changed because the assistant left the links group.
- **The guard** "offers no assistant when no visit allows it, and never to a pro" passes on `main` by design. It was seen failing after the tray was made to show for any visit on purpose, and then the line was restored.

Reduced motion: the tray enters with `Enter`, which uses `reducedFade` with reduced motion on (the existing `motion-test.tsx`). Browser: unverified.

`scripts/gate.sh`: GATE GREEN on this branch (mobile tests 499). `scripts/brand-scan.mjs` passes inside it.

## Not verified

- iOS and Android: the tray over the list, the keyboard, and the safe area.
- Night: it stays off.
- A message actually sent from a suggestion: nothing was sent, on purpose. The chat's sending is unchanged and covered by `assistant-test.tsx`.
