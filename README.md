# Patchwell

A demo lawn care marketplace: a Laravel API and an Expo app (iOS, Android and web), built with coding agents under rules a human sets and enforces.

**Try it online**, with nothing to install: [Patchwell](https://d3gc0wngwd1lhq.cloudfront.net) and [Quillmoor](https://d1x71gmjllnqw0.cloudfront.net), the same app under two fictional brands. Pick a sample person on the first screen: Morgan (customer), Dana or Kai (pros) on Patchwell; Rowan (customer), Avery or Jules (pros) on Quillmoor. Their emails are `<name>@<brand>.test` and need no password. The data resets every night at 09:00 UTC, so feel free to move things around. How it is hosted: [docs/deploy.md](docs/deploy.md).

## 1. What this is, and why

Patchwell is a fictional brand. The product is a demo, built in a stack I had never used: Laravel for the API and Expo for the app ([ADR 0001](docs/adr/0001-stack-and-structure.md), and the [Laravel notes](docs/laravel-notes.md) I wrote as a Node developer). The point is the way it is built: agents research, design, plan, code, test and review, and I approve each plan and merge each pull request. Every step leaves evidence in the repository, and every mistake the agents made is in [the agent log](docs/agent-log.md).

## 2. The initiative: the reschedule handshake

**Problem.** On the marketplace studied in the [product notes](docs/research/product-notes.md), a pro who cannot make a visit picks a new date alone, without seeing which days the customer accepted, and the customer is told afterwards. In a hand-coded sample of 110 low-star reviews, 59 describe a pro who did not show up, cancelled or kept rescheduling, and 28 of those mention rescheduling.

**The change.** The pro sees the customer's service window and offers up to three dates with the real reason. The customer picks one, or asks for another pro. A scheduling assistant comes later, on top of the same API: it can only prepare a change, and the customer confirms it with a tap.

**Metric.** Of the visits a pro tried to move, the share completed within 7 days of the original date. **Guardrail:** the median time from a proposal to a confirmed date. Exact definitions are in [section 2 of the system design](docs/system-design.md#2-context-and-goal).

**Shipped so far**

| Ticket | What | Status |
| --- | --- | --- |
| [#12](https://github.com/isaimartinez/patchwell/issues/12) | See your visits, as a customer or a pro | Merged: [#21](https://github.com/isaimartinez/patchwell/pull/21) API, [#22](https://github.com/isaimartinez/patchwell/pull/22) app |
| [#13](https://github.com/isaimartinez/patchwell/issues/13) | The customer answers a pro's dates: pick one of the offered days, or ask for another pro | Merged: [#25](https://github.com/isaimartinez/patchwell/pull/25) API, [#27](https://github.com/isaimartinez/patchwell/pull/27) app, [#29](https://github.com/isaimartinez/patchwell/pull/29) a retry waits for the first request |

The [system design](docs/system-design.md) has the rules, states, API contract and flows ([also as a page](docs/system-design.html)). Its architecture:

```mermaid
flowchart TB
    subgraph client["Expo app: iOS, Android, web"]
        C[Customer area]
        P[Pro area]
    end
    subgraph api["Laravel API"]
        H[Controllers, Form Requests, policies]
        A[Actions: propose, accept, decline, withdraw, expire, move]
        T[Assistant agent and tools]
    end
    DB[(Database)]
    W[Queue worker]
    S[Scheduler: every minute]
    LLM[Claude API]
    N[Push, SMS, email]:::mock
    D[Pro matching]:::mock
    X[Segment and warehouse]:::out
    O[Sentry and Datadog]:::out
    M[Payments, maps]:::out

    C --> H
    P --> H
    H --> A
    H --> T
    T -->|same Actions, drafts only| A
    T --> LLM
    A --> DB
    S -->|expire proposals| A
    A -->|after commit| W
    W --> N
    W --> D
    DB -.-> X
    api -.-> O
    api -.-> M

    classDef mock stroke-dasharray: 5 5
    classDef out stroke-dasharray: 2 4,opacity:0.6
```

Dashed boxes are simulated or not built. Below, the customer accepts one of the pro's dates in the web app, recorded in #27's verification. It has 8 frames, so it shows the steps and not the motion's real timing. The stitch also ran on the iOS Simulator, with Reduce Motion off and on ([iOS evidence](docs/evidence/13/ios.md)). Android, a real phone, haptics, and the browser with "Reduce motion" on are unverified.

<img src="docs/evidence/13/ui/13-accept.gif" alt="The customer picks one of the pro's dates and the visit moves" width="260">

## 3. How the work is done with agents

One ticket goes from issue to pull request through [`dev-workflow`](.claude/skills/dev-workflow/SKILL.md), which runs the other skills in order and logs the real start and end time of each step:

```mermaid
flowchart TB
    subgraph plan["Plan"]
        direction LR
        I[GitHub issue] --> AN[analyze-ticket] --> OK{{Owner approves the plan}}
    end
    subgraph build["Build and check"]
        direction LR
        IM[implement<br/>tests first] --> VA[verify-api<br/>real HTTP calls] --> VU[verify-ui<br/>walk it in Chrome] --> RV[review-pr<br/>3 reviewers]
    end
    subgraph ship["Ship"]
        direction LR
        G[scripts/gate.sh] --> CM[commit] --> PU[push<br/>PR and evidence] --> MG{{Owner merges}}
    end
    plan --> build --> ship

    classDef human fill:#f6e7b0,stroke:#8a6d00,color:#2b2100
    class OK,MG human
```

**Skills** ([`.claude/skills/`](.claude/skills/)), each with its inputs, outputs and stop conditions:

| Skill | What it does |
| --- | --- |
| `analyze-ticket` | Explores the code read-only and posts a plan with files, tests, risks and unknowns. Stops for approval |
| `implement` | Splits the plan between the `api-implementer` and `mobile-implementer` subagents, tests first, until the gate is green |
| `verify-api` | Seeds a fresh database and runs every acceptance criterion as a real HTTP call |
| `verify-ui` | Walks every criterion and the loading, empty, error and offline states in the browser, with screenshots |
| `review-pr` | Three read-only reviewers (correctness, architecture, integration), then drops every finding that does not hold against the code |
| `commit` | Conventional Commits, refusing secrets, `.env` files and private research |
| `push` | Opens the PR with the template filled and posts the evidence and review as comments. Never merges |
| `dev-workflow` | Runs all of the above in order, resumable from any step |

**Human gates.** Only I approve a plan before code is written, enter data on outside sites or create keys and accounts, and merge a pull request ([`CLAUDE.md`](CLAUDE.md)).

**Guardrails in config, not in the prompt.** [`.claude/settings.json`](.claude/settings.json) denies merging, force-pushing, pushing to `main` and reading `.env` files, and asks before any push. The [guard hook](.claude/hooks/guard.py) reads every shell command the way a shell does, so a merge inside `bash -c`, a here-document or after a `cd` is still blocked, and it blocks what it cannot parse. Its cases are tests ([`guard_test.py`](.claude/hooks/guard_test.py)), and it was [seen blocking in a real session](docs/agent-log.md#2026-12-17-guards-that-were-not-on-and-then-seen-blocking).

**Quality gate.** [`scripts/gate.sh`](scripts/gate.sh) runs every check: Pint, Larastan level 6 and Pest for the API; Prettier, ESLint, TypeScript and Jest for the app; the guard tests, a scan for private files and keys, the design page build, and the skill evals. When a check fails, it runs the same check on the base commit and blocks only on failures this branch adds. CI runs the same checks, with the API tests on SQLite and PostgreSQL.

**Skill evals.** The skills are code, so they have tests ([`evals/`](evals/README.md)): checkers for the plan and the review comment, a selftest where good fixtures must pass and bad ones must fail, and a headless run of `analyze-ticket` on a fixed, fictional ticket.

**A check is not trusted until it has been seen failing.** The gate was [seen red](docs/agent-log.md#2026-12-17-the-gate-seen-red) on a new failure in each check, each new test in #12 was seen failing first ([API](docs/evidence/12/tests-seen-failing-api.md), [app](docs/evidence/12/tests-seen-failing-mobile.md)), and the evals' selftest fails if a checker stops catching a bad fixture.

## 4. Evidence

| PR | What | Verification | Review |
| --- | --- | --- | --- |
| [#21](https://github.com/isaimartinez/patchwell/pull/21) | #12, API | [Every criterion as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/21#issuecomment-7824541498) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/21#issuecomment-7824542004) |
| [#22](https://github.com/isaimartinez/patchwell/pull/22) | #12, app | [Every criterion and UI state in the browser](https://github.com/isaimartinez/patchwell/pull/22#issuecomment-7824787419) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/22#issuecomment-7824787872) |
| [#25](https://github.com/isaimartinez/patchwell/pull/25) | #13, API | [Every criterion as real HTTP calls, races on PostgreSQL](https://github.com/isaimartinez/patchwell/pull/25#issuecomment-7825746287) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/25#issuecomment-7825746870) |
| [#27](https://github.com/isaimartinez/patchwell/pull/27) | #13, app | [Every criterion and UI state in the browser](https://github.com/isaimartinez/patchwell/pull/27#issuecomment-7825912377) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/27#issuecomment-7825912838) |
| [#29](https://github.com/isaimartinez/patchwell/pull/29) | #13, criterion 6 | [A retry waits for the first request, on PostgreSQL](https://github.com/isaimartinez/patchwell/pull/29#issuecomment-7826965291) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/29#issuecomment-7826965913) |

The files behind them are in [`docs/evidence/12/`](docs/evidence/12/) and [`docs/evidence/13/`](docs/evidence/13/): requests and responses, screenshots, tests seen failing, and the timeline.

## 5. What the agents got wrong

The top three of the [agent log](docs/agent-log.md):

1. **A design that let two people win the same race.** The first system design said conflicts were covered. A customer moving a visit and a pro offering dates at the same moment could both succeed. Four reviewing agents found it, and it was reproduced on PostgreSQL, because SQLite hides it. Now every change goes through the visit's version number, and race tests run on PostgreSQL in CI.
2. **A pre-push check that could not stop the push.** A scan for private terms relied on `set -e`, which does nothing in the agent's shell. It reported matches (false positives, it turned out) and the push went ahead. Since then, a check that must block runs as its own script with an exit code, and is seen failing before it is trusted.
3. **"Next date first" built as "oldest date first".** In #12 the API sorted visits by date, past ones included, and a test asserted that order, so the test agreed with the bug. The real API call in `verify-api` showed it and all three reviewers flagged it. Tests of an order are now written from the criterion's words, not from what the code returns.

## 6. Numbers

On `main` at `2040639` (2026-12-18), with #12 and #13 merged. Nothing here is estimated: [`scripts/numbers.py`](scripts/numbers.py) computes each one, and running it again gives the current values.

| | |
| --- | --- |
| Time on tickets #12 and #13, from `docs/evidence/*/timeline*.md` | 2.5 h of agent steps, summed. Wall clock: 0.8 h for #12 and 1.0 h for #13, since the API and the app were built in parallel. The owner's plan approvals took about a minute in all |
| Pull requests merged | 21 (#1 to #29) |
| Tests | API: 177 passing and 5 skipped on SQLite, all of them race tests in `tests/Race`, which run on PostgreSQL in CI. App: 162 passing |
| Commits co-authored by Claude | 84 of 85 non-merge commits (99%). The other one is GitHub's initial commit |

The timelines cover the tickets only, from #12 on. Research and design before that were not timed.

## 7. Run it locally

You need git, PHP 8.5 with Composer, and Node 24 ([`.tool-versions`](.tool-versions)).

```bash
git clone https://github.com/isaimartinez/patchwell.git
cd patchwell
composer --working-dir=apps/api run setup
php apps/api/artisan db:seed --force
npm --prefix apps/mobile ci
composer --working-dir=apps/api run dev
```

The API is now on http://localhost:8000. In a second terminal, from the same folder:

```bash
npm --prefix apps/mobile run web
```

Open http://localhost:8081 and continue as Morgan (customer) or Dana (pro). The seed counts dates from today, so the list always has upcoming and past visits. `scripts/gate.sh` runs every check, and each app's README has its own commands ([API](apps/api/README.md), [app](apps/mobile/README.md)).

Checked on 2026-12-17 from a fresh clone of `main` on macOS, with PHP from Laravel's installer (Herd Lite) on the `PATH`: both servers started and both people saw their visits in the browser. On 2026-12-18 the app also ran on the iOS Simulator, as a Debug build made with `npx expo prebuild --platform ios` and CocoaPods, against the same API ([#12](docs/evidence/12/ios.md), [#13](docs/evidence/13/ios.md)). **Not checked:** Linux and Windows, Android, a real phone, and PostgreSQL locally.

## 8. What comes next, and what was cut

**Next**, in the approved order: [#14](https://github.com/isaimartinez/patchwell/issues/14) one config per brand, [#15](https://github.com/isaimartinez/patchwell/issues/15) the customer changes the date, [#16](https://github.com/isaimartinez/patchwell/issues/16) the scheduling assistant, [#17](https://github.com/isaimartinez/patchwell/issues/17) the pro moves a visit or offers dates, [#18](https://github.com/isaimartinez/patchwell/issues/18) unanswered proposals expire. The last ticket carries the metric's SQL. After that: an MCP server so outside assistants can use the same tools, a runbook, and a post-launch review template.

**Cut on purpose** ([section 2 of the design](docs/system-design.md#2-context-and-goal)):

- Arrival times. Visits have a day, as they do today.
- Pros setting their own available days. They are seeded.
- Fees, pro scoring, cancelling or skipping a visit, and changing a plan's frequency.
- Real notifications and real pro matching. Both are simulated.
- Segment, a warehouse, Sentry, Datadog, payments and maps. They appear in the diagram to place the feature in a real system, and are not built.
- Voice and outside assistants. The assistant's tools are designed so they could use them later.
- Real sign-in. The demo signs in as a seeded person by email.
