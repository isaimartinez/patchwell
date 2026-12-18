# Status

Every session starts by reading this file and `CLAUDE.md`.

**Current phase:** 3, building the tickets. Phases 0 to 2 are done. #12 is merged, #13 is in progress, and the README (Phase 4) is drafted.
**Last updated:** 2026-12-17
**Minimum demo deadline:** Sunday 2026-12-20, 23:59 (Mexico City)

## Done
- Repository created. Fictional brand chosen: **Patchwell**.
- `.gitignore` excludes `docs/research/private/` and `.env` files.
- Phase 0 research: `docs/research/product-notes.md`.
- Initiative picked on 2026-12-17: **the reschedule handshake** (option A in the notes).
- Visual identity: **Glass**, with a day and a night theme, in `docs/design/identity.md` (#23). It replaced the first identity, Mend (#4).
- Phase 1, each in its own pull request, all merged on 2026-12-17:
  - #5: ADR 0001, the stack, and Laravel notes for a Node developer.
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
- #12 and #13 on the iOS Simulator (2026-12-18), evidence in `docs/evidence/12/ios.md` and `docs/evidence/13/ios.md`: the criteria and states of both tickets except offline and #12's changed-label check, Reduce Motion on, Dynamic Type at XXXL, and a small and a large iPhone. One failure, the missing automatic retry on native, fixed in #34 (see Open questions). Still unverified: offline on iOS, haptics, Android and a real phone.

## In progress
- #13 "The customer answers a pro's dates", in three PRs. Part 1, the API, is open as #25 and waits for the owner.
- #15 "The customer changes the date", in two PRs, both open and waiting for the owner: #32, the API (the `customer-move` flag ships off), then the app, which turns the flag on. Evidence in `docs/evidence/15/`. Unverified: a phone or simulator, and reduced motion in the browser.
- #24, open: the README (Phase 4), with the run commands proven from a fresh clone of `main`. Its numbers, GIFs and #13's evidence are marked pending. `scripts/numbers.py` computes the numbers once #13 is merged.

## Pending
- Phase 3: finish #13, then #14 to #18 in the approved order, if there is time after the minimum demo.
- Phase 4: fill in the README's numbers, GIFs and #13's evidence once #13 is merged.
- Phase 5: video script.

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
- Two short artifacts are added to the deliverables: a runbook for the feature, and a one-page post-launch review template (did the metric move, 2 to 4 weeks after release).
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
- On iOS and Android, a request that gets no answer was not retried by the app, because Expo replaces `fetch` on native with one that fails with `FetchError`, and `isNetworkError` only accepted a `TypeError`. Fixed: `isNetworkError` now also accepts expo/fetch's error, and a unit test builds it with expo's own class. Seeing three requests with one key on the iOS Simulator again is unverified (method in PR #31, `docs/evidence/12/ios.md`).
- The assistant needs a model API key, created and paid for by the project owner and kept in `.env`. Tests and CI use a fake model, so they need no key. Evals use the real one.
- What the customer sees when a pro moves a visit is unverified: it is described in the pro help center, but no screen was found.
- There is no app icon or launch image yet. Until there is, the iOS launch screen is white.
- `main` has no branch protection on GitHub. The rules in this repo stop agents, not people. Turning it on is up to the project owner.
- The product questions still open are in section 15 of the system design.

## Next step
1. The owner reviews and merges #24 (README) and #25 (#13, API).
2. The #13 session opens the remaining parts of #13 and their evidence.
3. Once #13 is merged, run `scripts/numbers.py`, fill in the README's numbers and #13's evidence, and add the GIFs.
