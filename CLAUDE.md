# Patchwell

A demo lawn care marketplace: a Laravel API and an Expo app, built with agents. Start every session by reading this file and `docs/STATUS.md`.

| Where | What |
| --- | --- |
| `docs/system-design.md` | The rules, states, API contract and flows. The source of truth for behavior |
| `docs/design/identity.md` | Colors, type, motion and voice, and what a screen shows first |
| `docs/code-system.md` | Where each kind of file goes, and which way imports go. Read it before adding a file |
| `docs/laravel-notes.md` | Laravel's ideas next to TypeScript, Express and Jest |
| `docs/agent-log.md` | What the agents got wrong |
| `apps/api`, `apps/mobile` | The two apps. Each README has its commands |

## Only a human does these

1. Approves the plan of a ticket before any code is written.
2. Enters data on sites outside this project, and creates keys and accounts.
3. Merges pull requests.

Agents never merge, force-push or push to `main`. `.claude/settings.json` and `.claude/hooks/guard.sh` block it. If a command is blocked, stop and say so. Do not look for another way to run it. The desktop app reads both from the main checkout, so a change to them starts to apply once it is merged and pulled there.

## Everyone

- Everything in the repository and on GitHub is in English.
- Never invent a result. Write "unverified" for anything that was not checked.
- A check is not trusted until it has been seen failing.
- Never commit `.env` files or `docs/research/private/`. Never publish names or terms from the private research.
- The product uses fictional brands only: Patchwell and the brands in `apps/mobile/brands/`. No names, logos, colors, copy or screenshots of real companies in `apps/`. Code holds no brand: names, colors, fonts and brand strings come from a brand's folder, and `scripts/brand-scan.mjs` checks it (#14). A font's license file keeps its upstream copyright lines word for word, even when they name a real project or company: the license requires them.
- One ticket per pull request, ideally under 400 changed lines without lockfiles and generated code.
- When something goes wrong, add it to `docs/agent-log.md`. If a rule should change, add a line to Lessons below.
- Change files with the Edit and Write tools, never with an inline script (`python3 - <<EOF`, `python3 -c`, `node -e`). Read JSON with `jq`. Each inline script asks the owner for permission; the tools do not.

## API rules

- Controllers are thin: they authorize, call one Action and return an API Resource.
- Validation goes in Form Requests. Business rules go in Actions.
- Two people can act on the same visit at once. Use the conditional updates and unique indexes in the design. `lockForUpdate()` does nothing on SQLite.
- Every POST that changes a visit, proposal or draft takes an idempotency key. Assistant messages take none (design, section 7).
- Anything user-facing and risky sits behind a feature flag.
- Read settings with `config()`. `env()` is only for files in `config/`.
- Pint with its default Laravel preset, Larastan level 6. Do not silence an error with an ignore comment or a baseline.

## Mobile rules

- No business rules in the app. The API says what is allowed and why something is not.
- Strict TypeScript, ESLint and Prettier. No `any`.
- Values come from `src/theme`. Do not type a color, a size or a duration in a component.
- Every screen has its loading, empty, error and offline states.
- The first view of a screen, with nothing scrolled, shows what the person has to do and its button. The five rules are in "What comes first" in `docs/design/identity.md`.

### Motion

- Use Reanimated directly, on the UI thread. No Moti (see ADR 0001).
- Cover what `docs/design/identity.md` lists: press, enter and exit, pick, status, error, loading and the confirmed moment. Loading is still blocks, not spinners.
- Durations are 150 to 300 ms and come from `motion.ts`.
- With "reduce motion" on (`useReducedMotion()`), use the fades in `reducedFade`.
- Motion works on web too. It never blocks a tap or delays content.
- Haptics on iOS and Android for picking a date, a confirmed change and a failure.

## Analytics

Every user-facing feature writes to `analytics_events` in the same transaction as the change. The pull request lists its events. The SQL of the initiative's metric goes in its last ticket (design, section 12).

## Definition of done

- [ ] Every acceptance criterion of the ticket passes
- [ ] Each use case has a test, and each new test was seen failing
- [ ] Motion follows the rules above, with reduced motion checked
- [ ] `scripts/gate.sh` is green
- [ ] The API and the UI were exercised for real, with the evidence in `docs/evidence/`
- [ ] The pull request template is complete

## Commands

```bash
scripts/gate.sh          # every check but the web build. `scripts/gate.sh api` runs one part
scripts/scan-private.sh  # private files and keys, plus terms if .git/info/private-terms exists
```

- The gate blocks on failures that the base branch does not have. A partial run ends its GATE line with "(only: ...)".
- In the agent's shell `set -e` does nothing at the top level. A check that must block runs as its own script and ends with an exit code.
- Use the repository owner's GitHub account for one command at a time: `GH_TOKEN=$(gh auth token --user isaimartinez) gh ...`. Do not switch accounts. If it is not available, wait and say so.

## Lessons

- Versions come from the framework that pins them, not from each package's latest release.
- Run printed code exactly as printed before saying it ran.
- Run the linter on the whole folder. `expo lint` skips the config files.
- When you break something on purpose to see a check fail, confirm that the file changed first.
- Write "closes", "fixes" or "resolves" before an issue number only in the pull request that ends the ticket. GitHub closes the issue on any of them, in any sentence. Elsewhere write "the last PR ends the ticket".
- A test that forces an exception catches only that exception's own class. A broader catch can swallow the test's own failures.
- When an API PR ships before its app, any new value the app switches on (a notice code, an action, a reason) stays behind the flag until the app that knows it ships.
