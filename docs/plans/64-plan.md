# Plan for #64: The assistant up front, with real icons and avatars

Status: approved by the owner in chat on 2026-12-21

## Summary
Two mobile-only PRs, each able to ship alone, with no API change. PR 1 puts a floating glass composer on the customer's visit list. It opens the assistant of the first visit that allows `message_assistant`, with a suggestion already written in. The visit screen gets a real "Write to the assistant" button, and the chat gets a brand monogram avatar and the same suggestions. PR 2 adds `react-native-svg` and Lucide icons to the rows, tags, chevrons and back, initials avatars for people, and a card per person on the picker.

## Unknowns
- **Which visit the list's composer is about.** The assistant answers for one visit only. Assumption: the first visit, in the API's order (next date first), whose `allowed_actions` include `message_assistant`. The tray says which one in a quiet line, from the API's label ("About Tuesday, December 22"), so the customer knows.
- **Sent or prefilled.** Assumption: prefilled. A suggestion opens the chat with the text in the composer, and the customer taps Send. A message takes no idempotency key (design, section 7), so a send on opening could go twice when the screen mounts again.
- **The suggestions.** Assumption: "Move it to another day" and "The weekend works better". They read right both on the list, under the visit's date, and in the chat, under "Which day works better for you?". The brief's "I can't make Saturday" names a day the visit may not be on.
- **The icon on "Write to the assistant" in PR 1.** No SVG until PR 2. Assumption: the same brand monogram as the chat's avatar, built from Views. It becomes the button's icon, so PR 1 needs no package.
- **Quillmoor.** Only Patchwell's Morgan has the assistant's flag (design, section 13). So on Quillmoor the composer does not show, which is right. For screenshots, the local API runs with `PATCHWELL_SCHEDULING_ASSISTANT` on, and the evidence says so.

## Risks
- **The tray covers the last row.** Guard: the list's bottom padding equals the tray's height, and a test checks the last row can scroll clear.
- **Glass in the content layer.** The tray holds only controls (identity.md allows the message composer). Rows stay solid.
- **Lucide or SVG breaking Jest or web.** `lucide-react-native` 1.94 lists `react-native-svg` ^15 as a peer, and Expo pins 15.16. If Jest needs a transform, it goes in `jest.config`, and an icon test proves the icon renders. If web fails, PR 2 stops and only PR 1 ships.
- **Time.** PR 1 comes first and stands alone. PR 2 ships only if it is green and verified before the freeze. Otherwise it waits.
- **Labels that tests and the evidence find by.** "Continue as Morgan, customer", the row labels and "Write to the assistant" keep their accessible names.

## Steps
1. **Mobile, PR 1: a `Monogram` component.** A brand patch with one letter: the wordmark's first letter, `primary` fill, `onPrimary` letter, the stitch on brands whose wordmark style is `patch`. Sizes come from tokens. Files: `apps/mobile/src/components/monogram.tsx`, `apps/mobile/src/theme/tokens.ts`. Tests first: `apps/mobile/src/__tests__/assistant-entry-test.tsx`. Criteria: 5.
2. **Mobile, PR 1: the list's composer.** `AssistantTray` in glass (`useGlass`, radius `tray`). It holds the quiet line with the visit's date, a field-like button reading "Tell me what you need…", and two suggestion chips. It floats at the bottom of the customer's list, inside the web column, only when a row allows `message_assistant`. A tap opens `/visits/[id]/assistant` with `ask` set to the suggestion. It enters with `Enter`, and with reduced motion it uses the fade. Files: `apps/mobile/src/components/assistant-tray.tsx`, `apps/mobile/src/app/visits/index.tsx`. Tests first: `apps/mobile/src/__tests__/assistant-entry-test.tsx`. Criteria: 1, 2, 3.
3. **Mobile, PR 1: the chat.** Read `ask` once into the composer. Draw the monogram beside the assistant's bubbles. Under the greeting, show the two suggestions as chips that fill the composer. Files: `apps/mobile/src/app/visits/[id]/assistant.tsx`, `apps/mobile/src/components/chat-bubble.tsx`. Tests first: `apps/mobile/src/__tests__/assistant-test.tsx`. Criteria: 3, 5.
4. **Mobile, PR 1: the visit screen's button.** "Write to the assistant" becomes a secondary `Button` with the monogram as its icon, above the links group. Files: `apps/mobile/src/app/visits/[id]/index.tsx`, `apps/mobile/src/components/action-button.tsx`. Tests first: `apps/mobile/src/__tests__/visit-screen-test.tsx`. Criteria: 4.
5. **Mobile, PR 2: SVG and icons.** `npx expo install react-native-svg`, plus `lucide-react-native` at an exact version. One `Icon` component maps a fixed set of names (calendar, check, clock, alert, chevron right and left, message) to Lucide, with size and color from tokens. Files: `apps/mobile/package.json`, `apps/mobile/src/components/icon.tsx`. Tests first: `apps/mobile/src/__tests__/icon-test.tsx`. Criteria: 6.
6. **Mobile, PR 2: icons in place.** A calendar before the row's date line. Tag icons by tone in place of ✓ ◷ ⚠︎, with the words kept. Chevrons in rows and links, a chevron in the back capsule, and the message icon on the tray and the button. Files: `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/components/screen-state.tsx`, `apps/mobile/src/components/top-bar.tsx`, `apps/mobile/src/components/glass.tsx`. Tests first: `apps/mobile/src/__tests__/visit-list-test.tsx`. Criteria: 7.
7. **Mobile, PR 2: avatars and the picker.** `Monogram` takes initials for people. The picker draws a card per person: avatar, name, role, and one line for the role ("Books visits and changes their dates", "Does the visits, and moves them when needed"). The accessible label stays "Continue as Morgan, customer". The pro's avatar sits in the visit facts. Files: `apps/mobile/src/app/index.tsx`, `apps/mobile/src/components/visit-facts.tsx`. Tests first: `apps/mobile/src/__tests__/sign-in-test.tsx`. Criteria: 8, 9.
8. **Both PRs: verify.** Brand scan, then before-and-after screenshots at 1440 and 375 on both brands: picker, customer list, visit and chat. Check reduced motion once, then run the gate. Files: `docs/evidence/64/ui.md`. Criteria: 10.

## Files to touch
- `apps/mobile/src/components/monogram.tsx` (new): the brand patch with a letter or initials.
- `apps/mobile/src/components/assistant-tray.tsx` (new): the list's glass composer.
- `apps/mobile/src/app/visits/index.tsx`: shows the tray, with room under the last row.
- `apps/mobile/src/app/visits/[id]/assistant.tsx`: `ask`, the avatar and the suggestions.
- `apps/mobile/src/components/chat-bubble.tsx`: the avatar beside the assistant's bubbles.
- `apps/mobile/src/app/visits/[id]/index.tsx` and `apps/mobile/src/components/action-button.tsx`: the button with an icon.
- `apps/mobile/src/theme/tokens.ts`: the monogram's and the icons' sizes.
- `apps/mobile/package.json` (PR 2): `react-native-svg`, `lucide-react-native`.
- `apps/mobile/src/components/icon.tsx` (new, PR 2): the icon set.
- `apps/mobile/src/components/visit-row.tsx`, `apps/mobile/src/components/screen-state.tsx`, `apps/mobile/src/components/top-bar.tsx`, `apps/mobile/src/components/glass.tsx`, `apps/mobile/src/components/visit-facts.tsx`, `apps/mobile/src/app/index.tsx` (PR 2): icons, avatars, the picker.
- `docs/evidence/64/ui.md` (new): screenshots and results.

## Tests to write
- `apps/mobile/src/__tests__/assistant-entry-test.tsx`: the tray shows for a customer when a row allows `message_assistant`, and not otherwise (pro, none allowed). It names the first such visit's date, and opens that visit's chat with the suggestion. The list keeps room for it (criteria 1, 2, 3).
- `apps/mobile/src/__tests__/assistant-test.tsx`: `ask` fills the composer and sends nothing. The avatar sits beside the assistant's messages only. The greeting's suggestions fill the composer (criteria 3, 5).
- `apps/mobile/src/__tests__/visit-screen-test.tsx`: "Write to the assistant" is a button with the monogram icon, and is hidden without `message_assistant` (criterion 4).
- `apps/mobile/src/__tests__/icon-test.tsx`: an icon renders with its token size and theme color (criterion 6).
- `apps/mobile/src/__tests__/visit-list-test.tsx`: tags draw an icon and keep their words, and the row's date has a calendar (criterion 7).
- `apps/mobile/src/__tests__/sign-in-test.tsx`: a card per person with avatar initials, role and line, and the same accessible label (criteria 8, 9).
- `apps/mobile/src/__tests__/theme-test.ts`: the monogram's colors come from the brand palette (criterion 10).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 2, 8 | `apps/mobile/src/__tests__/assistant-entry-test.tsx` |
| 2 | 2 | `apps/mobile/src/__tests__/assistant-entry-test.tsx` |
| 3 | 2, 3 | `apps/mobile/src/__tests__/assistant-entry-test.tsx`, `apps/mobile/src/__tests__/assistant-test.tsx` |
| 4 | 4 | `apps/mobile/src/__tests__/visit-screen-test.tsx` |
| 5 | 1, 3 | `apps/mobile/src/__tests__/assistant-test.tsx` |
| 6 | 5 | `apps/mobile/src/__tests__/icon-test.tsx` |
| 7 | 6 | `apps/mobile/src/__tests__/visit-list-test.tsx` |
| 8 | 7 | `apps/mobile/src/__tests__/sign-in-test.tsx` |
| 9 | 7 | `apps/mobile/src/__tests__/sign-in-test.tsx` |
| 10 | 1, 7, 8 | `apps/mobile/src/__tests__/theme-test.ts`, `scripts/brand-scan.mjs` |

## Analytics events
- None. Nothing here changes a visit, and a message to the assistant writes no event (design, section 12). The assistant's own events (draft confirmed, person requested) are unchanged.

## Out of scope
- An assistant that is not about one visit: it needs an API change.
- Sending a suggestion without the customer's tap.
- Night mode, `expo-blur`, and a phone frame around the web column.
- Icons beyond the listed set. No grass or leaf marks, and no green.
