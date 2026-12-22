# How the work is done with agents

One ticket goes from issue to pull request through [`dev-workflow`](../.claude/skills/dev-workflow/SKILL.md), which runs the other skills in order and logs the real start and end time of each step:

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

**Skills** ([`.claude/skills/`](../.claude/skills/)), each with its inputs, outputs and stop conditions:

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

**Human gates.** Only I approve a plan before code is written, enter data on outside sites or create keys and accounts, and merge a pull request ([`CLAUDE.md`](../CLAUDE.md)).

**Guardrails in config, not in the prompt.** [`.claude/settings.json`](../.claude/settings.json) denies merging, force-pushing, pushing to `main` and reading `.env` files, and asks before any push. The [guard hook](../.claude/hooks/guard.py) reads every shell command the way a shell does, so a merge inside `bash -c`, a here-document or after a `cd` is still blocked, and it blocks what it cannot parse. Its cases are tests ([`guard_test.py`](../.claude/hooks/guard_test.py)), and it was [seen blocking in a real session](agent-log.md#2026-12-17-guards-that-were-not-on-and-then-seen-blocking).

**Quality gate.** [`scripts/gate.sh`](../scripts/gate.sh) runs every check: Pint, Larastan level 6 and Pest for the API; Prettier, ESLint, TypeScript and Jest for the app; the guard tests, a scan for private files and keys, the design page build, and the skill evals. When a check fails, it runs the same check on the base commit and blocks only on failures this branch adds. CI runs the same checks, with the API tests on SQLite and PostgreSQL.

**Skill evals.** The skills are code, so they have tests ([`evals/`](../evals/README.md)): checkers for the plan and the review comment, a selftest where good fixtures must pass and bad ones must fail, and a headless run of `analyze-ticket` on a fixed, fictional ticket.

**A check is not trusted until it has been seen failing.** The gate was [seen red](agent-log.md#2026-12-17-the-gate-seen-red) on a new failure in each check, each new test in #12 was seen failing first ([API](evidence/12/tests-seen-failing-api.md), [app](evidence/12/tests-seen-failing-mobile.md)), and the evals' selftest fails if a checker stops catching a bad fixture.
