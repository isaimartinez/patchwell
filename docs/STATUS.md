# Status

Every session starts by reading this file and `CLAUDE.md`.

**Current phase:** 4 and 5. Phases 0 to 3 are done: all seven tickets, #12 to #18, are merged and closed. Four more before the demo are merged and closed too: #60 (app fixes), #62 (Glass on wide web), #64 (the assistant up front, and icons) and #71 (the demo's next level). Three are open since 2026-12-30: #104, #105 and #106 (see Pending). The README is written, the video script is written (#43) and not recorded yet, and the demo is live on AWS, deployed from `main`.
**Last updated:** 2026-12-30 for #104 to #106 only. The rest is from 2026-12-21, on `main` at `5b0154e`, checked with `gh pr list --state all`, `gh issue list --state all`, `gh run list --branch main` and the code on that commit.
**Demo:** live for anyone to open. The minimum demo deadline, Sunday 2026-12-20, was met with #12 and #13 on 2026-12-18.

## Done
- Repository created. Fictional brand chosen: **Patchwell**.
- `.gitignore` excludes `docs/research/private/` and `.env` files.
- Phase 0 research: `docs/research/product-notes.md`.
- Initiative picked on 2026-12-17: **the reschedule handshake** (option A in the notes).
- Visual identity: **Glass**, with a day and a night theme, in `docs/design/identity.md` (#23). It replaced the first identity, Mend (#4).
- Phase 1, each in its own pull request, all merged on 2026-12-17:
  - #5: ADR 0001, the stack, and the Laravel notes.
  - #6: system design, **approved by the project owner on 2026-12-17**, also as a page in `docs/system-design.html`.
  - #7: Laravel API scaffold with CI. No features.
  - #8: Expo app scaffold with CI. No features. Opened on web only, so iOS and Android are unverified.
  - #9: guardrails. `CLAUDE.md`, the quality gate, the permission rules and the guard hook. After the merge, a new desktop session was seen blocked by the hook (`docs/agent-log.md`).
  - #11: the product screens, `docs/design/screens.html`, **approved by the project owner on 2026-12-17**.
  - #10: the status for the end of Phase 1.
  - #19: the guards, seen blocking in the desktop app.
- Tickets, **approved by the project owner on 2026-12-17** as GitHub issues #12 to #18 (see Decisions).
- Phase 2, merged on 2026-12-17 as #20: the eight skills in `.claude/skills/`, the subagents in `.claude/agents/`, and the skill evals in `evals/`. The static evals run in the gate and CI.
- Phase 3, ticket #12 "See your visits", merged on 2026-12-17 as two PRs, with evidence in `docs/evidence/12/`:
  - #21: the API. 96 tests at merge, every API criterion passed against a real seeded server.
  - #22: the app. 70 tests at merge, criteria 1 to 8 passed in Chrome against #21's API.
  - Unverified for #12: a real phone, Android, haptics, and reduced motion in the browser. No GIFs were recorded. The iOS Simulator was checked later, see below.
- #23, merged on 2026-12-17: the Glass restyle of the identity, the screens and the app's tokens.
- #13 "The customer answers a pro's dates", merged on 2026-12-18 in three PRs, with evidence in `docs/evidence/13/`: #25 the API, #27 the app, #29 a retry waits for the first request. With #12, this is the minimum demo.
- #24 and #28: the README (Phase 4), with the run commands proven from a fresh clone of `main`, its numbers and #13's evidence and GIF.
- #12 and #13 on the iOS Simulator (2026-12-18, #31), evidence in `docs/evidence/12/ios.md` and `docs/evidence/13/ios.md`: the criteria and states of both tickets except offline and #12's changed-label check, Reduce Motion on, Dynamic Type at XXXL, and a small and a large iPhone. One failure, the missing automatic retry on native, fixed in #34 (see Open questions). Still unverified: offline on iOS, haptics, Android and a real phone.
- #14 "One config per brand", merged on 2026-12-18 in three parts, with evidence in `docs/evidence/14/`: #30 the API (a request's brand is its user's brand), #33 the brand configs, schema and brand scan, #36 Quillmoor, a second fictional brand. #33 and #36 were merged into their stacked base branches, so #39 carried them to `main` unchanged. Unverified: reduced motion in the browser, native builds and haptics.
- #15 "The customer changes the date", merged on 2026-12-18, with evidence in `docs/evidence/15/`: #32 the API, #35 the app. #35 was merged into #32's branch, which then reached `main`. Unverified: reduced motion in the browser (Jest covers it).
- #16 "The scheduling assistant", API and app merged on 2026-12-18 behind the `scheduling-assistant` flag, with evidence in `docs/evidence/16/`: #37 the API, #38 the app. The last PR, on 2026-12-20, ran the real evals (`docs/evidence/16/evals.md`): on Claude Haiku 5.5 the first run missed (`vague-earlier` failed 3 of 3), one line of instructions was added, and the second run passed, with safety 60 of 60, right 59 of 60 and no wrong draft, for about $0.08 in all. The model stays Haiku 5.5. The code keeps the assistant's switch off by default. Live, #54 ties it to the model key: on when the deploy names the key's parameter. It is on in the live demo since #54's deploy on 2026-12-20: as Morgan, the assistant answered over HTTP and prepared a right draft, which was discarded (`docs/evidence/16/live.md`). The app's screen was not opened live. The owner read the replies of both runs and reported no problem. Unverified: the Working state and reduced motion in the browser (Jest covers both). Both were later seen on the iOS Simulator, see below.
- #40, merged on 2026-12-18: the public demo on AWS, deployed from `main` on every merge (`docs/deploy.md`). The Deploy workflow passed on `7bc2814`. Live, one address per brand: [Patchwell](https://d3gc0wngwd1lhq.cloudfront.net) and [Quillmoor](https://d1x71gmjllnqw0.cloudfront.net). Both answered 200 on 2026-12-18. The data resets every night at 09:00 UTC.
- #41, merged on 2026-12-18: fewer permission prompts. Files change with the Edit and Write tools instead of inline Python, and read-only git commands are allowed.
- #14, #15 and #16 on the iOS Simulator (2026-12-18, on `5838b4c`), evidence in `docs/evidence/14/ios.md`, `docs/evidence/15/ios.md` and `docs/evidence/16/ios.md`: a Debug build of each brand, with its name, bundle id, colors, fonts, people and sign-in; every app criterion of #15 and its loading, empty, error and no-answer states; #16's card, confirm, "Not this", both conflicts, the proposal draft, the failed model, the handoff, the switch off, and the Working state for the first time outside Jest; Reduce Motion on, Dynamic Type at XXXL, and a small and a large iPhone. No failure of a criterion. Three findings went to Open questions. Still unverified on the iOS Simulator: a model's reply (there was no model key then), offline, haptics, Android, a release build and a real phone.
- #43, merged on 2026-12-19: the script for the two-minute video, `docs/video-script.md`. The recording is not made yet.
- #17 "The pro moves a visit or offers dates", merged on 2026-12-19 as four PRs from the plan the owner approved on 2026-12-18 (`docs/plans/17-plan.md`), with evidence in `docs/evidence/17/`:
  - A, #47, the API's move inside the window and notifications. The `pro-move` flag shipped off.
  - B, #48, the API's offered dates and withdraw.
  - C, #49, the app's move inside the window and notices, with a GIF (`docs/evidence/17/ui-c/17-pro-move.gif`).
  - D, #50, the app's offered dates and withdraw, with a GIF (`docs/evidence/17/ui-d/17-pro-offer.gif`). It turned `pro-move` on by default and closed #17. Turning it off in production takes `PATCHWELL_PRO_MOVE=false` in `infra/lib/patchwell-stack.ts` and a deploy.

  Each was built, reviewed and verified before it opened. Each stacked PR was retargeted to `main` before its merge.
- #46, three iOS fixes, merged on 2026-12-19 as #51. See Open questions.
- #18 "Unanswered proposals expire", merged on 2026-12-20 as three PRs from the plan the owner approved on 2026-12-18 (`docs/plans/18-plan.md`), with evidence in `docs/evidence/18/`:
  - A, #52, the API's expiry and the reminder halfway. The switch `PATCHWELL_PROPOSAL_EXPIRY` shipped off.
  - B, #56, the API's `patchwell:assign-pro` and the daily `patchwell:check-booked`.
  - C, #57, the app's rows 8 and 10 and the new notices, the switch on by default, the seeded history, and the metric and guardrail in `docs/metrics/reschedule-handshake.sql`, run on the seed in `docs/evidence/18/metric.md`. #57 was merged into B's branch, and #58 carried it to `main` and closed #18.

  No GIF: every new state arrives from the server, not from a tap (`docs/evidence/18/ui.md`). The Deploy workflow passed on `d0e64c6`, its live smoke included. #18's rows and notices were not checked by hand on the live demo: unverified.
- Three tickets before the demo, each app only, with no API change, all merged on 2026-12-21. None was checked on iOS or Android: native after them is unverified.
  - #60 "Demo-day app fixes", as #61, from the plan the owner approved on 2026-12-21 (`docs/plans/60-plan.md`), with evidence in `docs/evidence/60/` and a three-reviewer review: after a failure the pro's picker keeps its sentence in the bar with the button until the next send, so a pick no longer moves the days; the visit list asks for its visits and notices again on each return; "You're offline" shows only when the device is offline; and a several-day `option_unavailable` keeps the day still listed.
  - #62 "The app looks like Glass on wide screens", as #63, from the plan the owner approved on 2026-12-21 (`docs/plans/62-plan.md`), with evidence in `docs/evidence/62/ui.md`: one 440 px column over the brand's wash on wide web, rows with no outline and a date tile, and the back capsule and the links group floating as glass (`backdrop-filter` on web). `review-pr` was not run. The move and assistant screens were not opened: unverified by eye.
  - #64 "The assistant up front, with real icons and avatars", from the plan the owner approved on 2026-12-21 (`docs/plans/64-plan.md`), as two PRs. #65: a glass composer on the customer's list, shown only when a visit allows `message_assistant`, opens that visit's chat with a suggestion written in and never sent, and "Write to the assistant" is a button with the brand's mark (`docs/evidence/64/ui.md`). #66: Lucide line icons drawn with `react-native-svg` replace the typed marks (✓ ◷ ⚠︎ › ‹ ↑), people get initials avatars, and the person picker shows a card per person (`docs/evidence/64/ui-pr2.md`). #66 left out criterion 7's calendar icon in the rows, which wrapped the date at 375 px. `review-pr` was not run on either.

  No GIF for any of the three. Reduced motion in the browser is unverified for #60, #62 and #64 (Jest covers it). The Deploy workflow passed on `2a5bc55`, after #66.

- #71 "The next level of the demo", from the two plans the owner approved on 2026-12-21 (`docs/plans/71-plan.md`, `docs/plans/71-plan-web.md`), as #72 to #80, all merged on 2026-12-21, with evidence in `docs/evidence/71/`: the assistant's tray says which visit it is about (#72), glass that really blurs on web (#74), the confirmed moment stitches the new date (#75), `/both` shows the pro and the customer at once (#76), the list and the visit side by side from 1024 px (#77), the date in large with the days in a strip (#78), an assistant that knows what is waiting and what was turned down (#79, 24 eval conversations), and a session, titles and icons for the browser's tabs (#80). #73 fixes the `plist` advisory that failed "Mobile checks", #86 does the same for `league/commonmark` and "API checks", #85 is wording only, and #88 adds how the demo was built, at `/howto` on each brand's address (`docs/howto/`).

  The Deploy workflow passed on `79beb39`. A rehearsal on the live demo that evening went through an offer and its answer, a pro's move and the assistant. It found that one side of `/both` took the other side back, fixed in #81 (`docs/evidence/71/both-history.md`) and seen fixed on the live demo in both brands after its deploy, on `3689bf7`.

  The entry on a wide web window was still one phone-wide column. #82 gives it a panel that says what the demo is, with the people beside it, from a design the owner approved on 2026-12-21 (`docs/evidence/71/entry.md`), seen live in both brands on `842f3f2`.

  That check met the live API down for over a minute. The likely cause stops the whole API about once an hour, and #83 fixes it (`docs/evidence/71/hourly-outage.md`). It held: the live API was asked every 5 s until 02:00 UTC, 82 minutes after its deploy, with no failed answer.

  On the phone's list, a visit that needs an answer was under its old notices. #84 puts it first, with its button (`docs/evidence/71/answer-first.md`).

  Between two devices a change showed only after a refresh. #87 asks again every 10 seconds for what is in view (`docs/evidence/71/polling.md`). #84 and #87 were checked live on `2920531`.

  A merge waited for the whole deploy of the one before it. #89 lets a newer merge cancel an older one until it starts to change AWS (`docs/deploy.md`). Seen on `main` on 2026-12-21: the merge of #90 cancelled the deploy of #89, and carried both to the live demo.

  In the chat, the days the assistant offers are chips to tap, behind `PATCHWELL_ASSISTANT_DAYS` (`docs/evidence/71/chat-days.md`). Checked on the live demo on `91787c5`.

  On the pro’s "I can’t make …" screen, "What happened?" was under every day. It now comes first, and the screen is called "Change the date" (`docs/evidence/71/reasons-first.md`). Checked live in both brands on `7f5cc58`.

  An audit against "What comes first" found screens that hid what to do. The customer's picker keeps its button in view, the chat with an open offer shows the pro's days, and the list's tray is about the visit that waits for an answer (`docs/evidence/71/first-view.md`). Checked live on `0736c8e`: the picker in both brands, the chat and the tray in Patchwell, the only one with the assistant on.

  From the same audit: news that its own visit contradicts is not drawn, dates locked by a request with no answer say the way out, and a button that is off for lack of signal says so (`docs/evidence/71/off-reasons.md`). Checked live in both brands on `0736c8e`; the chat with no signal only locally.

  From the owner's own test of the live demo on 2026-12-22: a day the pro said they cannot make is no longer one the customer can go back to with that pro, the assistant says why, and "moved" and "picked" notices go once the visit moves on (`docs/evidence/71/refused-days.md`). Not checked live yet. A moved visit says "Moved from Mon 28" in the list instead of "Confirmed", and the seed has a visit that looks for another pro (`docs/evidence/71/list-says-what-happened.md`): the live data has it only after a reset. Not checked live yet either. When a date changes while the list is in view, its row plays the old day into the new one and lights up for a moment (`docs/evidence/71/list-date-moves.md`). Checked on local web only.

  Unverified: native (iOS and Android), reduced motion in the browser (Jest covers it) and a screen reader. The GIF of `/both` in the README is from before #84. The "Person read" column of the last eval run is empty.

## Pending
- Speed of the visit list, from the three plans the owner approved on 2026-12-30, one pull request each, in this order (#107 for #104, #109 for #105, and the one of #106 on top of #109). None is merged yet:
  - #104: values that PostgreSQL refuses, such as an impossible date in a cursor or a huge token id, answered 500. They get a 4xx (`docs/plans/104-plan.md`).
  - #105: the list reads zones only for the visits close to today (`docs/evidence/105/`).
  - #106: persistent connections against Octane, measured. The report recommends persistent connections (`docs/performance/visit-list.md`). **Turning them on has no ticket yet**, and the live database's connection limit is unverified.
- `composer audit` reports 6 advisories in 4 packages on `main`'s lock file, seen on 2026-12-30 (`egulias/email-validator`, `league/commonmark`, `nesbot/carbon`, `nette/utils`). "API checks" runs it, so pull requests that touch the API fail until they are updated. Pull request #108 updates them and is open, with "API checks" green.
- `npm audit --omit=dev --audit-level=high` reports 3 high advisories on `main`'s mobile lock file, `domutils` and `node-forge` among them, seen on 2026-12-31. "Mobile checks" runs it and fails on #107 and #108 for that. No ticket yet.
- Glass follow-ups, still open after #62 and #64:
  - Night mode: off (`followDeviceTheme = false`, and `userInterfaceStyle: 'light'` in `app.config.ts`) until every screen reads its colors from `useTheme()`.
  - `expo-blur`: not installed, so native shows the glass parts as a solid surface with a divider edge.
  - The move, reschedule and assistant screens only got what the shared parts changed. The chat's composer is still the solid tray; only the list's composer (#65) is glass.
  - Native (iOS and Android) after #62 and #64: unverified, including the icons drawn with `react-native-svg`.
- Phase 5: record the video from `docs/video-script.md`, after the checks in its "Before recording".
- GIFs: the README shows `/both`, and `docs/pull-requests.md` shows #13's accept, #15's move and #17's move and offer, all from the browser, each a few frames that show the steps and not the motion's timing. #16's draft confirmed was recorded in Chrome but never exported (`docs/evidence/16/ui.md`).

## Decisions
- GitHub created the first commit on `main` (a stub README). Everything after that reaches `main` through a PR merged by a human.
- Screenshots of real products stay in `docs/research/private/`. Only written conclusions are published.
- Everything on GitHub is written in English: docs, code, comments, commits, issues, PRs and evidence. Chat with the agent may be in Spanish; nothing from it is published in Spanish.
- Initiative: a pro who cannot make a visit sees the customer's service window and offers up to three dates with the real reason. The customer picks one or asks for another pro.
- Metric: of the visits a pro tried to move, the share completed within 7 days of the original date. Guardrail: median time from a proposal to a confirmed date. Section 2 of the system design has the exact definition.
- A new feature is built on top of the handshake: the **scheduling assistant** (option F in the notes). It prepares a change through the same API as the buttons, and the customer confirms it.
- Ticket order, approved: #12 see your visits, #13 the customer answers a pro's dates, #14 one config per brand, #15 the customer changes the date, #16 the scheduling assistant, #17 the pro moves a visit or offers dates, #18 unanswered proposals expire. An MCP server for outside assistants is a bonus.
- #12 and #13 are the minimum demo for Sunday. Each is a full slice, API and app together.
- A ticket can ship as more than one PR when one would be too big: #12 shipped as API, then app. The plan stays approved as one.
- The status label on each visit is written by the API, not the app (the owner's answer to the question raised in #22).
- #14 makes the app hold no brand in code: one config per brand, and a fictional second brand proves the switch. A request's brand is its user's brand. It changes the approved design (`users.brand`, `brand` on `POST /auth/token`) and the `CLAUDE.md` rule that allows only the Patchwell brand, each in the pull request that needs it.
- The customer's own "Change the date" is #15, before the assistant, because it is the assistant's fallback.
- Analytics events use Segment-style names ("Reschedule Proposed") and carry a `brand` property, so one platform can serve several brands.
- Two short artifacts were added to the deliverables: a runbook for the feature, and a one-page post-launch review template (did the metric move, 2 to 4 weeks after release). Neither was written. On 2026-12-20 the README stopped promising them, and the MCP server too.
- Approved with the system design:
  - A move inside the customer's window applies at once and the customer is told.
  - If the customer does not answer, the date stays, the pro is released and another pro is looked for.
  - A customer can move to any day the pro has published, without asking.
  - Visits have a day and no arrival time.
  - The assistant's pass bar, set before the first run (section 10).

## Design rules for the scheduling assistant
These were the input for the system design. If they differ, the design wins.

1. **Moving a visit is one operation**, not a cancel followed by a booking. The old date is released only once the new one is secured, in the same database transaction. If anything fails, the original visit stands.
2. **The server decides who is asking.** Identity comes from the session. The model never supplies a user id, and it can only reach that user's visits.
3. **The model picks from what it was given.** Dates come from an availability tool and are sent back exactly as received. The server rejects anything else.
4. **The server writes the date labels.** Every date reaches the model with its weekday already written, so it never works one out.
5. **The confirmation is enforced by the API, not by the prompt.** The assistant can only create a draft. A tap from the customer turns it into a change.
6. **Errors are a short, fixed list of codes**, each with a next step for the model. Raw server messages are not passed on.
7. **A success message needs proof.** The assistant says a visit was moved only when the API returns the moved visit.
8. **One set of tools for every channel.** Text first. Voice and outside assistants could use the same tools later, and are out of scope for the demo.

## Environment (checked 2026-12-17)
- PHP 8.5.12, Composer 2.11.4 and the Laravel installer 0.5.5, in `~/.config/herd-lite/bin`. `scripts/gate.sh` finds them there. In other shells, add that folder to `PATH` and set `PHP_INI_SCAN_DIR` to it.
- Node 24.24.0, pinned in `.tool-versions`.
- GitHub CLI 2.71.2, git 2.54.0.
- This repo belongs to the `isaimartinez` account, which is not the active `gh` account on this machine. Prefix commands with `GH_TOKEN=$(gh auth token --user isaimartinez)`. The guard hook reads through that prefix.
- The `claude` command in the terminal needed a new login (`claude auth login`) before the headless skill eval could run from it. Whether that was done is unverified.

## Open questions
- On iOS and Android, a request that gets no answer was not retried by the app, because Expo replaces `fetch` on native with one that fails with `FetchError`, and `isNetworkError` only accepted a `TypeError`. Fixed: `isNetworkError` now also accepts expo/fetch's error, and a unit test builds it with expo's own class. Seen working on the iOS Simulator on `5838b4c`: a move that got no answer was sent three times with one key, and retrying it replayed the move once (`docs/evidence/15/ios.md`). Android is unverified.
- What the customer sees when a pro moves a visit is unverified: it is described in the pro help center, but no screen was found.
- There is no app icon or launch image yet. Since #14 the launch screen is the brand's day background, not white (`app.config.ts`). The iOS project generated for Quillmoor holds that color (`docs/evidence/14/ios.md`). Seeing it on screen is unverified.
- On web, a visit that failed while its tab was in the background showed "You're offline" until the tab came back. Found in #14 (`docs/evidence/14/ui.md`). Fixed in #60: the screens say offline only when the device is offline, and keep their loading blocks while a background tab holds a retry (`docs/evidence/60/ui.md`).
- An old `dates_offered` notice still reads as open after the pro withdrew (`docs/evidence/17/ui-d.md`). The notice's words are written by the API when it is made, so it needs an API change. Left out of #60 for the demo; it has no ticket yet. Since #84 the app does not draw that notice while its visit is on the list, so nobody sees it there; the API still returns it.
- `main` has no branch protection on GitHub (checked with `gh api` on 2026-12-18). The rules in this repo stop agents, not people. Turning it on is up to the project owner.
- Found on the iOS Simulator, fixed in #46 (PR #51) and checked there on the iOS Simulator (`docs/evidence/46/ios.md`):
  - #16: with the keyboard open, the first tap on a chat button only closed the keyboard (`docs/evidence/16/ios.md`, finding 1). Fixed: the chat's `ScrollView` sets `keyboardShouldPersistTaps="handled"`, and a tap on empty space still closes the keyboard.
  - #16: with the assistant off, a draft confirmed after the switch showed "Done. Dana is coming…" and right under it "Nothing has changed, and you can do this without it" (finding 2). Fixed: the notice names the date that stands, or the API's notice for a cancelled, completed or passed visit, and no date while a change has no answer.
  - #15: the picker's "just taken" and "didn't hear back" sentences appeared at the top of the list, out of view after a tap near the bottom (`docs/evidence/15/ios.md`). Fixed: they sit right above the button, and the picker scrolls so both are in view. The motion on the device is unverified; Jest covers it.
- The chat's own "Ask for a person" writes `Person Requested` with `via: buttons`, so the assistant metric's "reached" set (`docs/metrics/scheduling-assistant.sql`) does not count it. Same on web. Whether that is intended is for the owner (`docs/evidence/16/ios.md`, finding 3).
- The product questions still open are in section 15 of the system design.

## Next step
1. Check #18 on the live demo after the next nightly reset: the reminder around 21:00 UTC and the expiry around the following reset.
2. Record the video.
3. The Glass follow-ups, as time allows.
