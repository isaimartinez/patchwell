# ADR 0001: stack and repository structure

- **Status:** proposed, accepted when this PR is merged
- **Date:** 2026-12-17

## Context

Patchwell is a demo of a two-sided lawn care marketplace: a customer and a pro share the same visit, and the rules about moving it have to hold for both. The project has three constraints:

- It is built in a stack that is new to its owner (PHP and Laravel) with AI agents writing most of the code, so mistakes have to be caught by tools, not by familiarity.
- A minimum demo is due on 2026-12-20.
- The UI has to be checked in a browser as well as on a phone, because that is where the agents can verify it.

## Decision

**One repository, two apps.** An API change and the screen that uses it land in the same pull request.

```
apps/api      Laravel API
apps/mobile   Expo app for both roles, also runs on web
docs/         research, decisions, plans, evidence, agent log
scripts/      quality gate and helpers
.github/      CI and pull request template
.claude/      agent permissions, hooks, skills
```

| Area | Choice | Why |
| --- | --- | --- |
| Language | PHP 8.5 | In active support until 2027-12-31 and supported by Laravel 13. The current Pest needs 8.4 or later. PHP 8.3 gets security fixes only |
| API | Laravel 13 | Current major, bug fixes until Q3 2027 |
| API tests | Pest 5 | Reads like Jest, which lowers the cost of reviewing PHP |
| Static analysis | Larastan (PHPStan) level 6, Pint | Finds type errors the reviewer could miss in a new language |
| Auth | Sanctum bearer tokens | The simplest documented option for a mobile client |
| Database | SQLite locally, PostgreSQL in CI and production | No setup to run the demo. CI runs the same tests on PostgreSQL because the two lock rows differently |
| Queue and cache | Laravel's database drivers | No Redis to install. Can be swapped in configuration |
| Feature flags | Laravel Pennant | First-party, rolls out by user, has an in-memory override that works as a kill switch |
| Mobile | Expo SDK 58, React Native 0.88, TypeScript strict | Current stable SDK. Each SDK targets one React Native version |
| Navigation | expo-router, one app with a customer area and a pro area | One build to verify. Both roles see the same visit from each side |
| Server state | TanStack Query 5 | Caching, retries and polling without writing them |
| Motion | Reanimated 4, no Moti | Moti has had no release since January 2025 and has open issues with Reanimated 4 |
| Mobile tests | Jest 30, React Native Testing Library 14 | What Expo documents for SDK 58 |
| Web output | `single` | A static build with no Node server. SDK 58 defaults to `server` |
| Node | 24.24.0, pinned in `.tool-versions` | SDK 58 does not support odd releases such as 23 and 25 |

## Alternatives considered

- **Node API instead of Laravel.** Faster for the owner, and it would remove the point of the project: showing how to ship safely in an unfamiliar stack.
- **Two repositories.** Closer to how separate teams work, but every contract change would need two coordinated pull requests.
- **Two mobile apps, customer and pro.** Real marketplaces do this. It doubles the scaffold and shows nothing new.
- **Expo SDK 59 with React Native 0.89.** In beta since 2026-12-16. A beta is a poor fit for a three-day deadline.
- **PostgreSQL locally too.** It removes a difference between environments, but adds a service to install before the demo runs. CI covers the difference.
- **Homebrew for PHP.** A dry run showed it would upgrade 29 packages already installed on the machine. The [installer in the Laravel docs](https://laravel.com/docs/13.x/installation) puts the binaries in one folder and adds two lines to the shell profile.

## Consequences

- **Row locks do nothing on SQLite.** Laravel compiles `lockForUpdate()` to an empty string there. Code that must not race uses conditional updates and unique indexes, which work on both databases.
- **SQLite has to run in `IMMEDIATE` mode with a busy timeout.** In a trial on 2026-12-17, two processes updated the same 300 rows. Laravel's default settings gave 228 "database is locked" errors. `IMMEDIATE` with a 5-second timeout gave none.
- **The web build keeps its token in the browser.** Sanctum recommends cookies for a first-party web app. The web build exists to verify the UI, so the demo accepts this, and a production web app would use cookies.
- **The pro and customer areas ship in one bundle.** Access is decided by the API, never by which screens are visible.
- **Versions move quickly.** Lockfiles are committed, and CI pins PHP 8.5 and Node 24 by number.

## Sources

Read on 2026-12-17: [Laravel releases](https://laravel.com/docs/13.x/releases), [PHP supported versions](https://www.php.net/supported-versions.php), [Pest upgrade guide](https://pestphp.com/docs/upgrade-guide), [Laravel SQLite grammar](https://github.com/laravel/framework/blob/13.x/src/Illuminate/Database/Query/Grammars/SQLiteGrammar.php), [Sanctum](https://laravel.com/docs/13.x/sanctum), [Pennant](https://laravel.com/docs/13.x/pennant), [Expo SDK 58](https://expo.dev/changelog/sdk-58), [Expo SDK 59 beta](https://expo.dev/changelog/sdk-59-beta), [Reanimated compatibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/compatibility/), [Moti and Reanimated 4](https://github.com/nandorojo/moti/issues/391).
