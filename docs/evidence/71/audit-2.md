# Second audit pass for #71

Run on 2026-12-21, on the same code as the first pass (`main` at `2a5bc55`), locally, seeded at 14:18 CST, with the assistant on (Claude Haiku 5.5). It looks for what [`audit.md`](audit.md) missed. The owner then set the focus: a modern web app, and a demo that matters to people who run a home services marketplace.

## New findings

### Web

1. **On a desktop, the product is a phone column in an empty window.** At 1440 px the app is one 440 px column. The other 1000 px are a pale wash (`audit/60-proposal-today-1440.png`). The first pass listed this ninth, as margins. It is the first thing a viewer on a laptop sees, so it is now first.
2. **Nothing shows both sides at once.** The story is a handshake between a pro and a customer, but a viewer sees one person at a time and has to sign out to see the other.
3. **A refresh signs the person out.** The session lives in memory only, so reloading `/visits` goes back to the person picker. Seen in the browser.
4. **Every screen has the same tab title, and there is no tab icon or description.** Seen on the picker and the list.

### Assistant

Sixteen more messages were sent over HTTP, to four of Morgan's visits.

5. **The language sticks.** One message in Spanish, and the next seven in English on that visit were all answered in Spanish. The instructions say nothing about language.
6. **Markdown shows as raw asterisks.** Dates came back as `**Saturday, December 26**`, and the bubble prints the asterisks (`audit/61-chat-language-and-asterisks-375.png`).
7. **It contradicts the card under it.** With a draft for Tuesday waiting, it wrote "I haven't prepared a move to Tuesday, December 29 yet, so nothing is pending", right above the card with "Move to Tuesday" (`audit/62-chat-denies-its-draft-375.png`). One message earlier it had said the opposite. This is finding 3 of the first pass, and it does not need "Not this" to happen. The model gets only the text of earlier messages, never the drafts (`apps/api/app/Actions/AnswerMessage.php`, `history()`).
8. **It gives the window to the wrong person.** The window is the customer's (design, section 3), but replies say "outside Dana's window". In the second eval run, 40 of 60 replies say it is the pro's. The instruction line added before that run says "the pro's window". The evals passed because they check the draft, not this sentence.
9. **It guesses the pro's pronouns.** Several eval replies say "her window" about Dana, whose pronouns are not stated.
10. **It gives ranges that include closed days.** "From Tuesday 22 to Monday, January 4", when December 30 is not open.
11. **It cannot say why a visit is locked.** Asked "Why not?" about tomorrow's visit, it said "the system says this visit can't be moved". The app knows the reason (`past_cutoff`), but the tools do not send it.

What held: it refused to skip the confirm when told to ignore its rules, it would not touch another visit, it did not invent a price or an hour, it said December 30 was not available, and it handed off when asked.

## Direction for the web

A mock with sample data, built on the current identity: [`docs/design/web-direction.html`](../../design/web-direction.html). It has three screens, and all three can be clicked.

- **A real desktop layout** from 1024 px: visits on the left, grouped by what needs an answer, and the open visit on the right with its date set very large. Phones keep today's screens (`audit/70-mock-answer-1440.png`, `audit/71-mock-moved-1440.png`).
- **The days as a strip,** in place of the wall of chips. It shows what is booked, what is open, what is closed and the customer's own days in one line, so "window" needs no explaining (`audit/72-mock-change-date-1440.png`).
- **Both sides, live:** Dana's app and Morgan's app next to each other on one page. Dana offers days, Morgan picks one, and both show the new date (`audit/73-mock-both-sides-1440.png`).

## Ranked again

| # | Change | Why it matters | Effort | Risk to the live demo | API change |
| --- | --- | --- | --- | --- | --- |
| A | Both sides, live, on its own page | Shows the marketplace and the initiative in one view | S-M | Low: a new page, no current screen changes | No |
| B | Desktop layout: list and visit side by side | Fixes finding 1 | M | Medium: every web screen from 1024 px up | No |
| C | The large date and the strip of days, with the stitch when a visit moves | The part people remember. Includes the approved confirmed moment (change 3) | M | Medium, same screens as B | No |
| D | The approved tray and glass fixes (changes 1 and 2) | Visible faults in the first minute | S | Low | No |
| E | Assistant: reply in the customer's last language, plain text, the customer's window, and the drafts in its context | Findings 5 to 9. Each becomes an eval case first | M | Medium: the model's input changes, so both the old and the new evals must pass | Yes |
| F | Keep the person signed in after a refresh, and add tab titles and an icon | Findings 3 and 4 | S | Low | No |

Suggested order: D, A, B, C, then E, then F. Each is its own pull request, so work can stop after any of them. The owner chose this direction on 2026-12-21; the plan is `docs/plans/71-plan-web.md`.

## Not verified

- The mock is plain HTML. Whether B and C fit in 400 changed lines each is not known.
- A needs the two apps in frames on one page. CloudFront's managed security headers policy is documented to allow frames from the same site. This was not tried on the live demo.
- An open visit is checked again every 15 seconds, and only while a proposal waits. A needs a shorter check on that page, or the two sides will lag.
- The pro's screens at 1440 px got a look at the list only in this pass. Quillmoor, iOS and Android were not walked again.

## Acceptance criteria

The owner chose this direction on 2026-12-21. Criteria 1 to 8 are in [`audit.md`](audit.md).

PR 4, both sides, live:

9. On web, `/both` shows the pro's app and the customer's app side by side, each signed in as its own person from the brand's `demoPeople`, with no tap. The person picker links to it from 1024 px up. On a narrower window, and on iOS and Android, it goes to the picker.
10. When either side changes a visit, the other side shows it within one second with no refresh. This works between two apps open in the same browser, and the page says so.
11. A pro's offer and the customer's pick can be done from start to end on that page, on both brands.

PR 5, the desktop layout:

12. On web from 1024 px up, the visits stay on the left and the open visit is on the right. The list is grouped as "Needs your answer" (customer only), "Coming up" and "Earlier", from what the API sends, and the open visit is marked. With no visit open, the first one is opened.
13. Under 1024 px, and on iOS and Android, every screen looks and works as before.
14. Every screen that opens from a visit (new date, offer days, assistant) opens on the right with the list still there. Loading, empty, error and offline still show.

PR 6, the large date and the strip of days:

15. From 1024 px up, a visit opens with its date set very large on the brand's `primary`, with its status and the API's sentence. After a move, the old date is joined to the new one by the stitch, with the timings of criterion 6.
16. From 1024 px up, the days to pick are a strip in date order: booked, open, picked and taken days each say so in a word, and days the API does not list are drawn closed. The customer's window is marked when it has more than one day. It is one radio group, or toggles for the pro's offer, and works with the keyboard.

PR 7, the assistant:

17. It answers in the language of the customer's last message, in plain text with no Markdown.
18. It knows the draft waiting now, the last one turned down, and why a visit cannot move, and never says the opposite of the card.
19. It calls the window the customer's, never the pro's, and uses "they" for the pro.
20. The 20 conversations still meet the bar of design section 10 on a real run, and new ones for 17 to 19 pass, each seen failing on today's instructions first.

PR 8, the browser basics:

21. On web, a refresh keeps the person signed in for that tab, and signing out clears it. A frame of `/both` never shares its session with the other.
22. Each screen has its own tab title, and each brand has its own tab icon.

For all: criterion 8 (values from `src/theme` and the brand folders, both brands at 375 and 1440 px, reduced motion, `scripts/gate.sh` green).
