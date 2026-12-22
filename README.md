# Patchwell

A demo lawn care marketplace: a Laravel API and an Expo app (iOS, Android and web), built with coding agents under rules a human sets and enforces.

**Try it online**, with nothing to install: [Patchwell](https://d3gc0wngwd1lhq.cloudfront.net) and [Quillmoor](https://d1x71gmjllnqw0.cloudfront.net), the same app under two fictional brands. Pick a sample person on the first screen: Morgan (customer), Dana or Kai (pros) on Patchwell; Rowan (customer), Avery or Jules (pros) on Quillmoor. Their emails are `<name>@<brand>.test` and need no password. The data resets every night at 09:00 UTC, so feel free to move things around. Each reset gives Morgan and Rowan a fresh proposal with a day to answer: around 21:00 UTC the customer gets a reminder, and if nobody answers, the proposal expires around the next reset. How it is hosted: [docs/deploy.md](docs/deploy.md).

**Start here:** [both sides at once](https://d3gc0wngwd1lhq.cloudfront.net/both), on a computer. The pro and the customer are side by side, each one the real app. Open a visit as Dana, tap "I can't make…", offer dates, and Morgan is asked to choose one.

<img src="docs/evidence/71/pr4/both-sides.gif" alt="The pro's app and the customer's app side by side: an offer on one side shows on the other" width="720">

Recorded on 2026-12-21, before the visit that needs an answer moved to the top of the customer's list.

**How it was built**, on one page: [/howto](https://d3gc0wngwd1lhq.cloudfront.net/howto), with the decisions, the versions of the design, the stack and what went wrong.

## 1. What this is, and why

Patchwell is a fictional brand. The product is a demo, with Expo for the app and Laravel, which I had never used, for the API ([ADR 0001](docs/adr/0001-stack-and-structure.md), and the [Laravel notes](docs/laravel-notes.md) for a Node developer). The point is the way it is built: agents research, design, plan, code, test and review, and I approve each plan and merge each pull request. Every step leaves evidence in the repository, and every mistake the agents made is in [the agent log](docs/agent-log.md).

## 2. The initiative: the reschedule handshake

**Problem.** On the marketplace studied in the [product notes](docs/research/product-notes.md), a pro who cannot make a visit picks a new date alone, without seeing which days the customer accepted, and the customer is told afterwards. In a sample of 110 low-star reviews, read one by one and coded by an agent, 59 describe a pro who did not show up, cancelled or kept rescheduling, and 28 of those mention rescheduling.

**The change.** The pro sees the customer's service window and offers up to three dates with the real reason. The customer picks one, or asks for another pro. A scheduling assistant sits on top of the same API, behind a flag: it can only prepare a change, and the customer confirms it with a tap.

**Metric.** Of the visits a pro tried to move, the share completed within 7 days of the original date. **Guardrail:** the median time from a proposal to a confirmed date. Exact definitions are in [section 2 of the system design](docs/system-design.md#2-context-and-goal), and both queries in [`docs/metrics/reschedule-handshake.sql`](docs/metrics/reschedule-handshake.sql), with their results on the seed in [`docs/evidence/18/metric.md`](docs/evidence/18/metric.md).

**Shipped.** All seven tickets are merged and closed, and so are four added before the demo: #60, #62, #64 and #71.

| Ticket | What | Status |
| --- | --- | --- |
| [#12](https://github.com/isaimartinez/patchwell/issues/12) | See your visits, as a customer or a pro | Merged: [#21](https://github.com/isaimartinez/patchwell/pull/21) API, [#22](https://github.com/isaimartinez/patchwell/pull/22) app |
| [#13](https://github.com/isaimartinez/patchwell/issues/13) | The customer answers a pro's dates: pick one of the offered days, or ask for another pro | Merged: [#25](https://github.com/isaimartinez/patchwell/pull/25) API, [#27](https://github.com/isaimartinez/patchwell/pull/27) app, [#29](https://github.com/isaimartinez/patchwell/pull/29) a retry waits for the first request |
| [#14](https://github.com/isaimartinez/patchwell/issues/14) | One config per brand: the app holds no brand in code, and Quillmoor, a second fictional brand, proves the switch | Merged: [#30](https://github.com/isaimartinez/patchwell/pull/30) API, [#33](https://github.com/isaimartinez/patchwell/pull/33) brand configs, [#36](https://github.com/isaimartinez/patchwell/pull/36) Quillmoor, carried to `main` by [#39](https://github.com/isaimartinez/patchwell/pull/39) |
| [#15](https://github.com/isaimartinez/patchwell/issues/15) | The customer changes the date to any day the pro has open | Merged: [#32](https://github.com/isaimartinez/patchwell/pull/32) API, [#35](https://github.com/isaimartinez/patchwell/pull/35) app |
| [#16](https://github.com/isaimartinez/patchwell/issues/16) | The scheduling assistant: the customer writes what they need, the assistant prepares the change, the customer confirms it | Merged: [#37](https://github.com/isaimartinez/patchwell/pull/37) API, [#38](https://github.com/isaimartinez/patchwell/pull/38) app, [#53](https://github.com/isaimartinez/patchwell/pull/53) the evals on Claude Haiku 5.5, which pass, [#54](https://github.com/isaimartinez/patchwell/pull/54) on in the live demo for Morgan, with its model key, [#55](https://github.com/isaimartinez/patchwell/pull/55) checked live |
| [#17](https://github.com/isaimartinez/patchwell/issues/17) | The pro moves a visit inside the customer's window, or offers up to three dates outside it, and can withdraw them | Merged: [#47](https://github.com/isaimartinez/patchwell/pull/47) and [#48](https://github.com/isaimartinez/patchwell/pull/48) API, [#49](https://github.com/isaimartinez/patchwell/pull/49) and [#50](https://github.com/isaimartinez/patchwell/pull/50) app |
| [#18](https://github.com/isaimartinez/patchwell/issues/18) | Unanswered proposals expire: a reminder halfway, the visit goes to another pro with its date kept, a daily check of booked days, and the metric's SQL | Merged: [#52](https://github.com/isaimartinez/patchwell/pull/52) expiry and reminder, [#56](https://github.com/isaimartinez/patchwell/pull/56) another pro and the daily check, [#57](https://github.com/isaimartinez/patchwell/pull/57) the app's rows, the switch on and the metric's SQL, carried to `main` by [#58](https://github.com/isaimartinez/patchwell/pull/58) |
| [#60](https://github.com/isaimartinez/patchwell/issues/60) | Demo-day fixes: the pro's picker keeps its days still after a failure, the list refreshes on each return, and "You're offline" only when the device is offline | Merged: [#61](https://github.com/isaimartinez/patchwell/pull/61) app |
| [#62](https://github.com/isaimartinez/patchwell/issues/62) | The app looks like Glass on wide screens: one centered column over the brand's wash, rows with no outline and a date tile, and glass for the back button and the links | Merged: [#63](https://github.com/isaimartinez/patchwell/pull/63) app |
| [#64](https://github.com/isaimartinez/patchwell/issues/64) | The assistant up front on the customer's list, with line icons, initials avatars and a card per person on the picker | Merged: [#65](https://github.com/isaimartinez/patchwell/pull/65) the assistant up front, [#66](https://github.com/isaimartinez/patchwell/pull/66) icons, initials and picker cards |
| [#71](https://github.com/isaimartinez/patchwell/issues/71) | The demo's next level, from an audit: both sides of a visit at once, a desktop layout, an assistant that knows what was turned down, and what needs an answer first | Merged: [#72](https://github.com/isaimartinez/patchwell/pull/72) and [#74](https://github.com/isaimartinez/patchwell/pull/74) to [#78](https://github.com/isaimartinez/patchwell/pull/78) app, [#79](https://github.com/isaimartinez/patchwell/pull/79) the assistant, [#80](https://github.com/isaimartinez/patchwell/pull/80) browser basics, [#81](https://github.com/isaimartinez/patchwell/pull/81) a fix to `/both`, [#82](https://github.com/isaimartinez/patchwell/pull/82) the entry, [#83](https://github.com/isaimartinez/patchwell/pull/83) an hourly outage, [#84](https://github.com/isaimartinez/patchwell/pull/84) what needs an answer first, [#87](https://github.com/isaimartinez/patchwell/pull/87) changes from another device in about 10 seconds, [#88](https://github.com/isaimartinez/patchwell/pull/88) the `/howto` page |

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

And the customer moving a visit to another open day (#15), built from the screenshots of its verification, so it also shows the steps and not every frame ([evidence](docs/evidence/15/ui.md)):

<img src="docs/evidence/15/ui/15-move.gif" alt="The customer picks another open day and the visit shows the old and the new date" width="260">

And the pro's side (#17): moving a visit inside the customer's window, then offering dates outside it, each built the same way from screenshots ([move](docs/evidence/17/ui-c.md), [offer](docs/evidence/17/ui-d.md)):

<img src="docs/evidence/17/ui-c/17-pro-move.gif" alt="The pro picks a day inside the customer's window and a reason, and the visit moves" width="260"> <img src="docs/evidence/17/ui-d/17-pro-offer.gif" alt="The pro offers two dates outside the window, and the customer sees them" width="260">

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
| [#30](https://github.com/isaimartinez/patchwell/pull/30) | #14, API | [The API's criteria as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/30#issuecomment-7829297162), [sign-in in the browser](https://github.com/isaimartinez/patchwell/pull/30#issuecomment-7829297567) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/30#issuecomment-7829297945) |
| [#33](https://github.com/isaimartinez/patchwell/pull/33) | #14, brand configs | [Patchwell from its config, in the browser and the build](https://github.com/isaimartinez/patchwell/pull/33#issuecomment-7829810149) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/33#issuecomment-7829810759) |
| [#36](https://github.com/isaimartinez/patchwell/pull/36) | #14, Quillmoor | [Both brands in the browser](https://github.com/isaimartinez/patchwell/pull/36#issuecomment-7841819194) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/36#issuecomment-7841819818) |
| [#32](https://github.com/isaimartinez/patchwell/pull/32) | #15, API | [The criteria as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/32#issuecomment-7829688342) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/32#issuecomment-7829688900) |
| [#35](https://github.com/isaimartinez/patchwell/pull/35) | #15, app | [The criteria and UI states in the browser](https://github.com/isaimartinez/patchwell/pull/35#issuecomment-7830119714) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/35#issuecomment-7830120222) |
| [#37](https://github.com/isaimartinez/patchwell/pull/37) | #16, API | [Real HTTP calls with no model key](https://github.com/isaimartinez/patchwell/pull/37#issuecomment-7847432053) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/37#issuecomment-7847432708) |
| [#38](https://github.com/isaimartinez/patchwell/pull/38) | #16, app | [The assistant's states in the browser](https://github.com/isaimartinez/patchwell/pull/38#issuecomment-7847433294) | The review of #16, on [#37](https://github.com/isaimartinez/patchwell/pull/37#issuecomment-7847432708) |
| [#53](https://github.com/isaimartinez/patchwell/pull/53) | #16, real evals | [Two runs of 20 conversations, three times each, on Claude Haiku 5.5: the first missed the bar, the second passed](docs/evidence/16/evals.md) | Not run: two small changes, each with a test seen failing. Unverified by a reviewer |
| [#54](https://github.com/isaimartinez/patchwell/pull/54), [#55](https://github.com/isaimartinez/patchwell/pull/55) | #16, live | [The assistant over HTTP on the live demo, as Morgan](docs/evidence/16/live.md). The app's screen was not opened live | None recorded |
| [#47](https://github.com/isaimartinez/patchwell/pull/47) | #17, API, move | [The criteria as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/47#issuecomment-7860015469) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/47#issuecomment-7860015738) |
| [#48](https://github.com/isaimartinez/patchwell/pull/48) | #17, API, offer | [The criteria as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/48#issuecomment-7860016053) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/48#issuecomment-7860016344) |
| [#49](https://github.com/isaimartinez/patchwell/pull/49) | #17, app, move | [The criteria and UI states in the browser](https://github.com/isaimartinez/patchwell/pull/49#issuecomment-7860018279) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/49#issuecomment-7860018538) |
| [#50](https://github.com/isaimartinez/patchwell/pull/50) | #17, app, offer | [The criteria and UI states in the browser](https://github.com/isaimartinez/patchwell/pull/50#issuecomment-7860018843) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/50#issuecomment-7860019143) |
| [#52](https://github.com/isaimartinez/patchwell/pull/52) | #18, API, expiry | [The criteria as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/52#issuecomment-7891462210) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/52#issuecomment-7891462539) |
| [#56](https://github.com/isaimartinez/patchwell/pull/56) | #18, API, another pro | [The criteria as real HTTP calls](https://github.com/isaimartinez/patchwell/pull/56#issuecomment-7896106255) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/56#issuecomment-7896106540) |
| [#57](https://github.com/isaimartinez/patchwell/pull/57) | #18, app and metric | [The new rows and notices in the browser](https://github.com/isaimartinez/patchwell/pull/57#issuecomment-7896630679), [the metric on the seed](https://github.com/isaimartinez/patchwell/pull/57#issuecomment-7896630977) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/57#issuecomment-7896631289) |
| [#61](https://github.com/isaimartinez/patchwell/pull/61) | #60, app fixes | [The four fixes in the browser](https://github.com/isaimartinez/patchwell/pull/61#issuecomment-7916356952) | [3 reviewers](https://github.com/isaimartinez/patchwell/pull/61#issuecomment-7916357615) |
| [#63](https://github.com/isaimartinez/patchwell/pull/63) | #62, Glass on wide web | [Before and after, both brands, at 1440 and 375 px](https://github.com/isaimartinez/patchwell/pull/63#issuecomment-7918272684) | Not run, to save time before the demo. Unverified by a reviewer |
| [#65](https://github.com/isaimartinez/patchwell/pull/65) | #64, the assistant up front | [The list's composer and the chat in the browser](https://github.com/isaimartinez/patchwell/pull/65#issuecomment-7923375406) | Not run, to save time before the demo. Unverified by a reviewer |
| [#66](https://github.com/isaimartinez/patchwell/pull/66) | #64, icons and avatars | [Both brands, at 1440 and 375 px](https://github.com/isaimartinez/patchwell/pull/66#issuecomment-7924267494) | Not run, to save time before the demo. Unverified by a reviewer |
| [#72](https://github.com/isaimartinez/patchwell/pull/72), [#74](https://github.com/isaimartinez/patchwell/pull/74), [#75](https://github.com/isaimartinez/patchwell/pull/75), [#76](https://github.com/isaimartinez/patchwell/pull/76) | #71, the tray, the glass, the confirmed moment and `/both` | Both brands, at 1440 and 375 px: [tray](docs/evidence/71/ui-pr1.md), [glass](docs/evidence/71/ui-pr2.md), [confirmed moment](docs/evidence/71/ui-pr3.md), [`/both`](docs/evidence/71/ui-pr4.md) | 3 reviewers, on the four together |
| [#77](https://github.com/isaimartinez/patchwell/pull/77), [#78](https://github.com/isaimartinez/patchwell/pull/78) | #71, the desktop layout and the strip of days | [Layout](docs/evidence/71/ui-pr5.md) and [strip](docs/evidence/71/ui-pr6.md) in the browser | 2 reviewers, then 1 |
| [#79](https://github.com/isaimartinez/patchwell/pull/79) | #71, the assistant | [24 conversations, three times each, on the real model](docs/evidence/71/evals.md): the first run missed the bar, the second passed | 1 reviewer |
| [#80](https://github.com/isaimartinez/patchwell/pull/80), [#81](https://github.com/isaimartinez/patchwell/pull/81), [#82](https://github.com/isaimartinez/patchwell/pull/82) | #71, browser basics, a fix to `/both` and the entry | [Browser basics](docs/evidence/71/ui-pr8.md), [`/both`](docs/evidence/71/both-history.md), [entry](docs/evidence/71/entry.md) | 1 reviewer each |
| [#83](https://github.com/isaimartinez/patchwell/pull/83) | #71, the hourly outage | [The live API asked every 5 seconds, past the hour](docs/evidence/71/hourly-outage.md) | None: one setting |
| [#84](https://github.com/isaimartinez/patchwell/pull/84), [#87](https://github.com/isaimartinez/patchwell/pull/87) | #71, what needs an answer first, and changes from another device | [The list](docs/evidence/71/answer-first.md), [two separate browsers](docs/evidence/71/polling.md) | 1 reviewer each |

The files behind them are in [`docs/evidence/`](docs/evidence/), a folder per ticket: requests and responses, screenshots, tests seen failing, and the timeline.

## 5. What the agents got wrong

The top three of the [agent log](docs/agent-log.md):

1. **A design that let two people win the same race.** The first system design said conflicts were covered. A customer moving a visit and a pro offering dates at the same moment could both succeed. Four reviewing agents found it, and it was reproduced on PostgreSQL, because SQLite hides it. Now every change goes through the visit's version number, and race tests run on PostgreSQL in CI.
2. **A pre-push check that could not stop the push.** A scan for private terms relied on `set -e`, which does nothing in the agent's shell. It reported matches (false positives, it turned out) and the push went ahead. Since then, a check that must block runs as its own script with an exit code, and is seen failing before it is trusted.
3. **"Next date first" built as "oldest date first".** In #12 the API sorted visits by date, past ones included, and a test asserted that order, so the test agreed with the bug. The real API call in `verify-api` showed it and all three reviewers flagged it. Tests of an order are now written from the criterion's words, not from what the code returns.

## 6. Numbers

On `main` at `5b0154e` (2026-12-21), with the seven tickets, #12 to #18, and #60, #62, #64 and #71 merged. Nothing here is estimated: [`scripts/numbers.py`](scripts/numbers.py) computes each one, and running it again gives the current values.

| | |
| --- | --- |
| Time on tickets, from `docs/evidence/*/timeline*.md` | 33.2 h summed over 93 rows of agent steps. That sum includes two long waits the script counts as steps: 571 minutes of #16, "waiting for #15", while #16 was paused, and 813 minutes of #46, "owner answer on the scroll". Without them it is about 10.1 h. It leaves out one row with no end time (#14's push of part A). Wall clock, first start to last end: 0.8 h for #12, 1.0 h for #13, 1.3 h for #14, 1.4 h for #15, 11.0 h for #16 and 14.0 h for #46, each with its wait, 4.6 h for #17 and 0.9 h for #60. The owner's plan approvals: 3.7 h over 8 rows. #18, #62, #64 and #71 have no timeline file, so their time is not counted |
| Pull requests merged | 66 merge commits on `main` (#1 to #88). GitHub lists 74 as merged. The other 8 were in a stack and reached `main` inside another pull request, so they have no merge commit of their own there: #33 through #39, #57 through #58, and #72 and #74 to #78 through #80 |
| Tests | API: 734 passing and 21 skipped on SQLite, all of them race tests in `tests/Race`, which run on PostgreSQL in CI. App: 641 passing |
| Commits co-authored by Claude | 312 of 313 non-merge commits (the script rounds it to 100%). The other one is GitHub's initial commit |

The timelines cover the tickets only, from #12 on. Research and design before that were not timed.

### What it took

At `a99f0e6`, 2026-12-21 20:10 UTC, and still growing while sessions run. [`scripts/usage.py`](scripts/usage.py) reads Claude Code's own transcripts and counts only what ran in this repository or its worktrees, from the first session on 2026-12-17 18:33 UTC, research and design included.

| | |
| --- | --- |
| Sessions and model responses | 28 sessions; 8,492 model responses, 5,084 in the main sessions and 3,408 in subagents. Claude Opus 5.5 gave all but 50 of them: 13 came from Claude Sonnet 5.5 and 37 from Claude Haiku 5.5 |
| Tokens | 1.61 billion in all: 1.56 billion read from the prompt cache, 40.6 million written to it, 7.55 million of output and 17.9 thousand of uncached input. Each response is counted once |
| At API list prices | About $722. **An estimate, not a bill**: what the same tokens would cost at Anthropic's published API prices, with cache writes at 1.25x and 2x the input price. It is not what was paid |
| Agent time | 38.7 h of active agent time: 23.8 h in the main sessions and 14.9 h in subagents, which run in parallel, so they add up to more than the clock. 16.3 h of clock time had at least one agent working. A pause longer than 5 minutes counts as idle; with a 2-minute cut (`--idle 120`) the figures are 29.9 h and 14.4 h |
| The owner's messages | 203, typed or a reply button. Briefs one session sent another are not counted |
| The assistant's model | For the real evals on Claude Haiku 5.5, about $0.08 in #16 ([`docs/evidence/16/evals.md`](docs/evidence/16/evals.md)) and $0.136 in #71 ([`docs/evidence/71/evals.md`](docs/evidence/71/evals.md)). The live demo's calls to it are not counted |

To rerun it, on the machine where the sessions ran: `python3 -I scripts/usage.py`, or with `--idle 120`.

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

**Next.** The seven tickets are done, and so are #60, #62, #64 and #71. What is still open, with no ticket yet, is in [`docs/STATUS.md`](docs/STATUS.md):

- The Glass follow-ups: night mode is off until every screen reads its colors from the theme, there is no glass blur on iOS and Android (they show a solid surface instead), and the move, reschedule and assistant screens only got what the shared parts changed.
- Checks not made yet: Android, a real phone, haptics, Safari and Firefox, #18's rows on the live demo, and the app on iOS since #62.
- The metric was run on the seed only, so its numbers are the seed's, not a real market's ([evidence](docs/evidence/18/metric.md)).

**Cut on purpose** ([section 2 of the design](docs/system-design.md#2-context-and-goal)):

- Arrival times. Visits have a day, as they do today.
- Pros setting their own available days. They are seeded.
- Fees, pro scoring, cancelling or skipping a visit, and changing a plan's frequency.
- Real notifications and real pro matching. Both are simulated.
- Segment, a warehouse, Sentry, Datadog, payments and maps. They appear in the diagram to place the feature in a real system, and are not built.
- Voice and outside assistants, so no MCP server. The assistant's tools are designed so they could use them later.
- Real sign-in. The demo signs in as a seeded person by email.
