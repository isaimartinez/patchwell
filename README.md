# Patchwell

A demo lawn care marketplace: a Laravel API and an Expo app (iOS, Android and web), built with coding agents under rules a human sets and enforces.

**Start here:** [both sides at once](https://d3gc0wngwd1lhq.cloudfront.net/both), on a computer. The pro and the customer are side by side, each one the real app. Open a visit as Dana, tap "I can't make…", offer dates, and Morgan is asked to choose one.

<img src="docs/evidence/71/pr4/both-sides.gif" alt="The pro's app and the customer's app side by side: an offer on one side shows on the other" width="720">

Recorded on 2026-12-21, before the visit that needs an answer moved to the top of the customer's list.

**On a phone:** [Patchwell](https://d3gc0wngwd1lhq.cloudfront.net) and [Quillmoor](https://d1x71gmjllnqw0.cloudfront.net) are the same app under two fictional brands. Pick a sample person on the first screen. There is no password, and the data resets every night at 09:00 UTC, so feel free to move things around.

## The problem

On the marketplace studied in the [product notes](docs/research/product-notes.md), a pro who can't make a visit picks a new date alone, and the customer is told afterwards. In a sample of 110 low-star reviews, read and coded by an agent, 59 describe a pro who did not show up, cancelled or kept rescheduling.

Here the pro says why and offers up to three dates, and the customer picks one or asks for another pro. The metric: of the visits a pro tried to move, the share completed within 7 days of the original date ([SQL](docs/metrics/reschedule-handshake.sql)). It has only run on seeded data, so there are no real results.

## Three technical decisions

1. **Every change goes through the visit's version number.** A customer can move a visit at the same second a pro offers dates for it. Each change says which version it read, and if the visit has changed since, nothing is saved. The race tests run on PostgreSQL in CI, because SQLite hides these races. [Two people acting at once](docs/system-design.md#two-people-acting-at-once)
2. **One tap changes a visit once.** Every tap that changes a visit carries its own key. If the signal drops and the app tries again, the API returns the first answer and changes nothing else. [Idempotency](docs/system-design.md#idempotency)
3. **The assistant prepares, the customer confirms.** It uses the same code as the buttons, but it can only prepare a change. Its instructions had to pass 24 test conversations, three times each, on the real model. The first run missed the bar and the second passed. [The assistant](docs/system-design.md#9-the-assistant), [the evals](docs/evidence/71/evals.md)

The rest is in the [system design](docs/system-design.md): rules, states, architecture and API contract.

## What the agents got wrong

The top three of the [agent log](docs/agent-log.md):

1. **A design that let two people win the same race.** The first draft said conflicts were covered. They were not. Four reviewing agents found it, and it was reproduced on PostgreSQL. That is why every visit has a version number.
2. **A check that could not stop the push.** A scan for private terms relied on `set -e`, which does nothing in the agent's shell, so the push went ahead. Now a check that must block runs as its own script, and it is seen failing before it is trusted.
3. **"Next date first" built as "oldest date first".** The test asserted the wrong order too, so it agreed with the bug. A real API call showed it. Tests are now written from the ticket's words, not from what the code returns.

## How it was built

Laravel was new to me. Agents research, plan, code, test and review. I approve each plan and merge each pull request, and a hook blocks an agent that tries to merge.

| To see | Read |
| --- | --- |
| The whole project on one page | [/howto](https://d3gc0wngwd1lhq.cloudfront.net/howto) |
| The skills, the guardrails and the quality gate | [docs/workflow.md](docs/workflow.md) |
| Every ticket and pull request, with its evidence | [docs/pull-requests.md](docs/pull-requests.md) |
| Time, tests, tokens and cost | [docs/numbers.md](docs/numbers.md) |
| Where the code goes, and why | [docs/code-system.md](docs/code-system.md) |
| The stack | [ADR 0001](docs/adr/0001-stack-and-structure.md), and [Laravel for a Node developer](docs/laravel-notes.md) |
| How it is hosted on AWS | [docs/deploy.md](docs/deploy.md) |

## Run it locally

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

Open http://localhost:8081 and continue as Morgan (customer) or Dana (pro). `scripts/gate.sh` runs every check, and each app's README has its own commands ([API](apps/api/README.md), [app](apps/mobile/README.md)).

Checked on 2026-12-17 from a fresh clone on macOS, and on the iOS Simulator on 2026-12-18. **Not checked:** Linux, Windows, Android, a real phone, and PostgreSQL locally.

## What comes next, and what was cut

**Next:** night mode, glass blur on iOS and Android, and checks on Android, a real phone, Safari and Firefox. The full list is in [docs/STATUS.md](docs/STATUS.md).

**Cut on purpose:** real sign-in, real notifications, real pro matching, payments, fees, arrival times, and pros setting their own days. The scope is in [section 2 of the design](docs/system-design.md#2-context-and-goal).
