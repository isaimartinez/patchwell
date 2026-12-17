# Status

Every session starts by reading this file (and `CLAUDE.md`, once Phase 1 creates it).

**Current phase:** 0 is done. Next is Phase 1, in a new session.
**Minimum demo deadline:** Sunday 2026-12-20, 23:59 (Mexico City)

## Done
- Repository created. Fictional brand chosen: **Patchwell**.
- `.gitignore` excludes `docs/research/private/` and `.env` files.
- Phase 0 research: `docs/research/product-notes.md`.
- Initiative picked on 2026-12-17: **the reschedule handshake** (option A in the notes).

## Pending
- Phase 1: environment, scaffold, system design, guardrails, quality gate, tickets.
- Phase 2: skills, subagents, skill evals.
- Phase 3: build the initiative, ticket by ticket.
- Phase 4: README.
- Phase 5: video script.

## Decisions
- GitHub created the first commit on `main` (a stub README). Everything after that reaches `main` through a PR merged by a human.
- Screenshots of real products stay in `docs/research/private/`. Only written conclusions are published.
- Everything on GitHub is written in English: docs, code, comments, commits, issues, PRs and evidence. Chat with the agent may be in Spanish; nothing from it is published in Spanish.
- Initiative: a pro who cannot make a visit sees the customer's service window and offers up to three dates with the real reason. The customer picks one or asks for another pro.
- Metric: share of moved visits completed within 7 days of the original date. Guardrail: median time from proposal to confirmed date.
- A new feature is built on top of the handshake: the **scheduling assistant** (option F in the notes). It prepares a change through the same API as the buttons, and the customer confirms it.
- Proposed ticket order, to be approved in Phase 1: (1) API for proposals, (2) customer picks a date, (3) scheduling assistant with evals, (4) pro proposes dates, (5) unanswered proposals expire. An MCP server for outside assistants is a bonus.
- Tickets 1 and 2 are the minimum demo for Sunday. Ticket 3 is the next priority, ahead of 4 and 5, because it is the new feature to show.
- Analytics events use Segment-style names ("Reschedule Proposed") and carry a `brand` property, so one platform can serve several brands.
- Two short artifacts are added to the deliverables: a runbook for the feature, and a one-page post-launch review template (did the metric move, 2 to 4 weeks after release).

## Environment (checked 2026-12-17)
- PHP and Composer: not installed. Needs approval before installing (Phase 1, step 0).
- Node: 23.11.0, 24.24.0 and 25.2.1 are available through asdf, but none is selected, so `node` fails until a `.tool-versions` file is added.
- GitHub CLI 2.71.2, git 2.54.0.
- This repo belongs to the `isaimartinez` account, which is not the active `gh` account on this machine. Prefix commands with `GH_TOKEN=$(gh auth token --user isaimartinez)`.

## Open questions
- The assistant needs a model API key, created and paid for by the project owner and kept in `.env`. Tests and CI use a fake model, so they need no key. Evals use the real one.
- The pass bar for the assistant's evals. To set in the system design, before the first run.
- What the customer sees when a pro moves a visit is unverified: it is described in the pro help center, but no screen was found.
- Reschedule handshake: what happens if the customer does not answer, and whether moves inside their window need approval. To settle in the system design.
- How to select the right `gh` account automatically without weakening the Phase 1 deny rules: a `GH_TOKEN=...` prefix may stop a `gh pr merge*` pattern from matching. The hook must cover that case and be tested against it.

## Next step
- Start Phase 1 in a new session. Read the brief first: `docs/research/private/brief.md` (local only, never published). Begin with step 0, the environment check, and stop before installing anything.
