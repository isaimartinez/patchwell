# Code system

Where each kind of file goes, and why. It is the counterpart of [`design/identity.md`](design/identity.md): that file says how the app looks, this one says how the code is organized. What the product does is in [`system-design.md`](system-design.md).

Written on 2026-12-21 from the code on `main` at `2920531`. It describes what the code does. Where it suggests something else, it says **Proposal**, at the start of the line or over the column, and nothing has been changed for it. Where no reason is given for a place, none was found in the repository.

One document covers both apps because one feature crosses both. Each app has its own map, because expo-router and Laravel each decide some of the folders.

**Paths.** App paths start at `apps/mobile/`, and API paths start at `apps/api/`. Paths that start with `apps/`, `docs/`, `scripts/`, `evals/` or `infra/` start at the root of the repository.

## 1. The rules both sides share

1. **The API decides, the app draws.** Whether something is allowed, why it is not, and the words for a date, a status or a reason come from the API. The app may choose where to put those words and in which color, but not what they say.
2. **One place per question.** What a visit allows now is answered only in `app/Visits/VisitActions.php`. How the app talks to the API is only in `src/api/client.ts`.
3. **The way in is thin.** A route or a controller turns HTTP into one call. A screen turns taps and data into components.
4. **Settings have a home.** A number that is a choice goes in a settings file, not in the code that uses it.
5. **Dependencies point one way.** What draws or answers knows about the rules. The rules do not know who is asking (section 5).
6. **A file is named after what it does.** The app uses kebab-case (`use-change.ts`). The API uses one PascalCase class per file, and an Action starts with a verb (`AcceptProposal.php`).

## 2. The app

```
apps/mobile/
  app.config.ts     build settings: name, ids, icon, plugins
  brands/           one folder per brand, and the check they all pass
  scripts/          the brand generator
  src/
    app/            screens. The path of the file is the address
    components/     what screens are made of
    visits/         behavior of a visit, with nothing to draw
    api/            the only way to the API: requests, shapes, errors, retries
    theme/          every value a component may use, and the hooks that read them
    brand/          the brand this build was made for
    testing/        helpers for tests
    __tests__/      all the tests, flat
    *.ts            services the whole app shares, one of each
```

| Folder | Goes there | Does not | Example |
| --- | --- | --- | --- |
| `src/app` | One file per address, with a default export, and `_layout.tsx` for what wraps a group. A screen reads the address, asks for data, holds its own state and picks components | Anything another file needs. expo-router makes every file here a route | `src/app/visits/[id]/move.tsx` |
| `src/components` | Anything drawn, used by a screen or by another component. Named exports. A twin such as `src/components/app-frame.web.tsx` replaces the file on web | Screens, colors, sizes, durations | `src/components/action-button.tsx` |
| `src/visits` | Hooks, small stores and plain functions about a visit, such as `stillStands(visit)`. They draw nothing | Components, and anything that is not about visits | `src/visits/use-change.ts` |
| `src/api` | One function per endpoint, the types of what it answers, the error class and the retry rules | React, the query cache, words for a person | `src/api/client.ts` |
| `src/theme` | Colors, type, spacing, sizes, motion, and the request settings. Hooks that read the theme or the window | Brand values, components | `src/theme/tokens.ts` |
| `src/brand` | Which brand the build uses | The brand's values. Those are in `brands/` | `src/brand/index.ts` |
| `brands` | One folder per brand: `brand.json`, fonts and icon. `brands/schema.js` checks them, and `brands/index.generated.ts` is written by `npm run brands`, never by hand | Code for one brand only | `brands/patchwell/brand.json` |
| `src/testing` | Fakes and helpers. Only tests import them | Tests | `src/testing/fake-api.ts` |
| `src/__tests__` | Every test, named `<subject>-test.ts` or `<subject>-test.tsx` | Helpers | `src/__tests__/move-test.tsx` |

**The files at the root of `src`.** Each is a service with one instance for the whole app, and none draws anything:

| File | Holds |
| --- | --- |
| `src/query.ts` | The query client, online or offline, and when the data is too old |
| `src/session.ts` | Who is signed in, and forgetting them |
| `src/sync.ts` | Telling the other tabs and frames of this browser that something changed |
| `src/frame.ts` | Whether the app runs inside another page |
| `src/haptics.ts` | The three vibrations |
| `src/tab-title.ts` | The name of each screen in the browser's tab |

### State

There is no store library and no React context of our own. State goes in the first of these that fits:

| Kind | Where | Example |
| --- | --- | --- |
| It is in the address | The route's params | `useLocalSearchParams` in `src/app/visits/[id]/index.tsx` |
| It came from the API | The query cache, never copied to `useState` | `useQuery` in `src/app/visits/[id]/move.tsx` |
| One screen or component needs it | `useState` or `useRef` there | The picked date in `src/app/visits/[id]/index.tsx` |
| Two screens need it, and it is not the API's | A small module with functions to read and write it | `src/visits/just-moved.ts` |
| The whole app needs it and draws from it | The same, read with `useSyncExternalStore` | `src/session.ts` |

A change goes through `useChange` in `src/visits/use-change.ts`. It keeps one idempotency key per tap, puts the visit a 409 sends in the cache, tells the other tabs and plays the haptic. A message to the assistant is the exception, because it changes no visit and takes no key.

## 3. The API

```
apps/api/
  routes/           addresses with their middleware, and the schedule
  bootstrap/app.php the order of the middleware, and errors as JSON
  config/           every setting. The only place with env()
  database/         migrations, factories, and the demo's data
  tests/            Unit, Feature, Race, Reset, and Support for helpers
  app/
    Http/           everything that knows about HTTP
    Actions/        one use case each: the rules and the transaction
    Visits/         rules and words about a visit that several Actions share
    Models/         tables, their casts and relations
    Policies/       who may do this to this row
    Features/       feature flags
    Enums/          fixed lists: states, reasons, codes
    Exceptions/     refusals, with the answer each one gives
    Notifications/  what one side is told about the other
    Analytics/      writes an event
    Assistant/      the assistant, its tools and its evals
    Console/        commands for the scheduler and for people
    Providers/      settings made once at start: strict models, rate limits
```

`Http`, `Models`, `Policies`, `Enums`, `Exceptions`, `Notifications`, `Console` and `Providers` are names Laravel uses, and [`laravel-notes.md`](laravel-notes.md) explains most of them. `Actions`, `Visits`, `Analytics` and `Assistant` are ours.

| Folder | Goes there | Does not | Example |
| --- | --- | --- | --- |
| `app/Http/Controllers` | One short method per endpoint: call one Action, return a Resource | Rules, validation, queries | `app/Http/Controllers/ProposalController.php` |
| `app/Http/Requests` | The shape of the body, and small methods that hand it over typed | Rules that depend on the state of the visit | `app/Http/Requests/AcceptProposalRequest.php` |
| `app/Http/Resources` | The shape of the answer, and in `WITH` the relations it reads | Queries, decisions | `app/Http/Resources/VisitResource.php` |
| `app/Http/Middleware` | What happens around many endpoints | What only one endpoint needs | `app/Http/Middleware/Idempotency.php` |
| `app/Actions` | One class per use case with a `handle` method. A change runs in its own transaction, writes with a condition, and saves its event in it. Over HTTP that transaction is nested in the one `Idempotency` opened | HTTP | `app/Actions/AcceptProposal.php` |
| `app/Visits` | Rules, counters, deadlines and labels that more than one Action or Resource needs | A whole use case, HTTP | `app/Visits/VisitActions.php` |
| `app/Policies` | Whose row it is, and which side may act. A stranger gets 404 | Whether the visit's state allows it: that is `VisitActions` | `app/Policies/ProposalPolicy.php` |
| `app/Features` | One Pennant class per flag, with the switch that turns it off for everyone | The rule behind the flag | `app/Features/ProMove.php` |
| `app/Exceptions` | A refusal with a stable code. `app/Http/Problem.php` has the title of each code | Errors nobody handles | `app/Exceptions/ProposalClosed.php` |
| `app/Notifications` | A stored notice. The Action sends it inside the transaction, and it joins the queue only once that commits | The notice on the visit's screen: that is `app/Visits/VisitNotice.php` | `app/Notifications/VisitNotice.php` |
| `app/Assistant` | The model's instructions, its run, its tools and the evals' code. A tool calls an Action | Direct writes to a visit | `app/Assistant/Tools/DraftMove.php` |
| `app/Console/Commands` | A command: read what is due, call an Action for each | Rules | `app/Console/Commands/ProposalDeadlines.php` |

**Tests.** `tests/Unit` needs no HTTP. `tests/Feature` calls endpoints, Actions or commands on a fresh database. `tests/Race` starts two processes and runs only on PostgreSQL. `tests/Reset` drops tables. `tests/Pest.php` gives each its database trait. The assistant's conversations are in `evals/assistant/conversations.json`.

## 4. Where does it go?

| Thing | App | API |
| --- | --- | --- |
| Screen | `src/app`, and its name in `src/tab-title.ts` | None |
| Reusable component | `src/components` | None |
| Server state | `useQuery` in the screen or component that draws it | The database, through `app/Models` |
| Screen state | `useState` in the screen | None |
| Shared state | A module in `src/visits`, or at the root of `src` if it is not about visits | The database. Nothing in memory lasts between requests |
| Session | `src/session.ts` | Sanctum tokens: `app/Actions/IssueToken.php`, `config/sanctum.php` |
| Config | `src/theme`. For the build, `app.config.ts` | `config/patchwell.php` |
| Environment values | `EXPO_PUBLIC_API_URL` in `src/api/client.ts`, and `EXPO_PUBLIC_BRAND` in `src/brand/index.ts` and `app.config.ts`. Never in a screen or a component | `env()` in `config/` only, with a line in `.env.example`. Live values are in `infra/lib/patchwell-stack.ts` |
| API request | A function of `api` in `src/api/client.ts` | `routes/api.php` and a controller |
| Request types | `src/api/types.ts`, written by hand from section 7 of the system design | `app/Http/Requests` |
| Retry and polling settings | The numbers in `src/theme/requests.ts`. The rules in `src/api/retry.ts` and `src/visits/use-polling.ts` | `transaction_attempts` and `rate_limits` in `config/patchwell.php` |
| Theme values | `src/theme/tokens.ts`, `src/theme/motion.ts` | None |
| Brand strings | `brands/patchwell/brand.json`, and the same file of every other brand | None. The API only knows a brand's id, and `database/seeders/DemoSeeder.php` has its people |
| Business rule | None. Read `allowed_actions` and `blocked_actions` | `app/Actions`, or `app/Visits` when several share it |
| Validation | Only what helps while typing, such as `maxLength`. The API still answers 422 | `app/Http/Requests` |
| Permission | None. A 404 or 403 is drawn | `app/Policies`, named in the route as `can:answer,proposal` |
| Response shape | `src/api/types.ts` | `app/Http/Resources` |
| Error code | A `switch` or an `if` on `ApiError.code`, from `src/api/errors.ts` | `app/Exceptions` and `app/Http/Problem.php` |
| Words for a person | Fixed ones next to what draws them. Dates, states and reasons come from the API | `app/Visits/DateLabels.php`, the `label()` of an enum, or the Resource |
| Background job | None. `src/visits/use-polling.ts` asks again on a timer | A command in `app/Console/Commands` with its time in `routes/console.php`, or a queued class in `app/Notifications`. There is no folder for jobs yet |
| Analytics event | None. The app sends no events | `app/Analytics/Analytics.php`, called inside the change's transaction. The metric's SQL is in `docs/metrics/` |
| Feature flag | None. What is off is not in `allowed_actions` | `app/Features`, and its switch in `config/patchwell.php` |
| Test | `src/__tests__` | `tests/Feature`, `tests/Unit` or `tests/Race` |
| Test helper | `src/testing` | `tests/Support`, and `database/factories` for rows |

### A new screen

1. Add the file in `src/app`. Its path is its address. Default export. The screen that leads to it opens it with `router.push`.
2. Name it in `src/tab-title.ts`.
3. Add its request to `src/api/client.ts` and the shape to `src/api/types.ts`.
4. Read with `useQuery`, with a key that starts with what it is: `['move-options', id]`. If a change in another tab can make it old, add its first word to `lists` in `src/sync.ts`: `['move-options']` covers that key for every visit. If it must refresh by itself, add it to `isDue` in `src/visits/use-polling.ts`.
5. Write with `useChange`.
6. Draw the four states: loading with `src/components/blocks.tsx`, empty and error with `src/components/screen-state.tsx`, offline with `src/components/offline-banner.tsx`.
7. Test it in `src/__tests__` through the router, with `fakeApi` from `src/testing/fake-api.ts`.

### A new endpoint

1. Write it in section 7 of the system design first.
2. If it stores something new: a migration in `database/migrations`, the model in `app/Models`, and its factory and demo rows.
3. Add the route in `routes/api.php`: the rate limit and `can:`. Add `Idempotency` if it changes a visit, a proposal or a draft. Add `ExpireLateProposal` if one of those is in its address, also for a read, so nobody reads a late proposal as open.
4. Add the policy method, the Form Request if there is a body, the Action, and a controller method that calls it and returns a Resource.
5. A new refusal is an exception in `app/Exceptions`, with its code in `app/Http/Problem.php`.
6. If it is a new thing a person can do to a visit, add it to `app/Enums/VisitAction.php` and decide it in `app/Visits/VisitActions.php`. The Action asks there too before it changes anything. A read needs neither.
7. If it is risky, add a flag in `app/Features` and its switch in `config/patchwell.php`, with `env()`. Off, the action is in neither list. A direct call is refused by the policy with 403, as `pro-move` does, or by the Action with 409, as `customer-move` does.
8. A change records its event in the Action, inside the transaction. The names are in section 12 of the system design. A read records none.
9. Test it in `tests/Feature`, and in `tests/Race` if two people can do it at once.

### A new setting

| The setting is | It goes in |
| --- | --- |
| How something looks or moves, for every brand | `src/theme/tokens.ts` or `src/theme/motion.ts`, after `docs/design/identity.md` |
| Different for each brand | Every `brand.json`, its type in `brands/schema.d.ts`, and its check in `brands/schema.js`, so a brand without it fails. Then `npm run brands`. Read it as `brand.config`, from `src/brand/index.ts` |
| How often or how many times the app asks | `src/theme/requests.ts` |
| A number in a rule | `config/patchwell.php` |
| Different in each environment, on the API | The same file with `env()`, plus `.env.example`, `phpunit.xml` if tests must pin it, and `infra/lib/patchwell-stack.ts` if live differs |
| Different in each build, on the app | An `EXPO_PUBLIC_` variable, read in one module of `src` that exports it, and in `app.config.ts` only if the build needs it |
| A rule of the API that the app has to show | Sent by the API. `meta.offer` in `app/Http/Controllers/MoveController.php` does this for how many dates one offer holds. Two older limits are copied instead (finding 12): do not copy more |

## 5. Which way imports go

### The app

| From | May import | Never |
| --- | --- | --- |
| `src/app` | Everything below | Another screen, `src/testing` |
| `src/components` | Other components, `src/visits`, the root files, `src/api`, `src/theme`, `src/brand` | `src/app`, `src/testing` |
| `src/visits` | The root files, `src/api`, `src/theme` | `src/app`, `src/components` |
| Root files | `src/api`, `src/theme`, `src/brand`. `src/session.ts` also imports `src/visits/just-moved.ts`, to forget it at sign-out | `src/app`, `src/components` |
| `src/api` | `src/session.ts` for the token, `src/brand`, `src/theme/requests.ts` | `src/app`, `src/components`, `src/visits` |
| `src/theme` | `src/brand` | Everything else in `src` |
| `src/brand` | `brands/` | Everything else in `src` |

Every row holds today, read from the imports of each file outside `src/__tests__`. `src/api` and the root files import each other as folders, but no file imports in a circle: ESLint's rule against import cycles, run once by hand, found none, and it did report a circle made on purpose.

### The API

| From | May use | Never |
| --- | --- | --- |
| `app/Http/Controllers` | Requests, Actions, Resources, Models, Enums | Another controller |
| `app/Http/Requests` | Models, Enums, and the page cursors in `app/Visits` and `app/Notifications` | Actions |
| `app/Http/Resources` | `app/Visits`, Models, Enums, and the result it draws, such as `app/Assistant/Conversation.php` | Running an Action |
| `app/Console/Commands` | Actions to change, Models to read | Controllers |
| `app/Assistant/Tools` | Actions, `app/Visits`, Models | Writing to a visit |
| `app/Actions` | `app/Visits`, Models, Enums, Exceptions, Analytics, Notifications, `app/Assistant` | Controllers, Form Requests, middleware, the HTTP request or response |
| `app/Visits` | Models, Enums, Features, Exceptions | `app/Http`, `app/Actions` |
| `app/Notifications` | `app/Visits`, Models, Enums | `app/Http`, `app/Actions` |
| `app/Policies` | Models, Enums, Features | `app/Http`, `app/Actions` |
| `app/Models` | Enums, and the policy each one names | Everything else |

An Action does not know about HTTP, so the button, the assistant and the scheduler can call the same one. Two imports go the wrong way today: Actions read `WITH` from a Resource (finding 1), and a Resource reads a sentence from a tool (finding 2). Flags are asked in `app/Visits/VisitActions.php` and in the policies, not in an Action. Exceptions import `app/Http` on purpose: each one writes its own answer.

### What a tool checks

| Rule | Checked by |
| --- | --- |
| No `any` in the app | ESLint, `apps/mobile/eslint.config.js` |
| No test left with `.only` in the app | ESLint |
| `env()` is not used in `app/` | Pest, `tests/Unit/ArchTest.php` |
| No debugging or unsafe PHP functions | Pest's `php` and `security` presets, same file |
| No brand name, color or font in the code | `scripts/brand-scan.mjs` |
| Every brand has every key, and passes the contrast table | `scripts/brands.mjs --check`, run in `apps/mobile` |
| Every import in section 5 | **Nothing.** Only words |
| A size, a color or a duration typed in a component | **Nothing**, except a brand's own colors |
| `src/api/types.ts` matches the Resources | **Nothing.** The `reviewer-integration` agent reads both |
| Rules only in Actions and `app/Visits` | **Nothing.** The `reviewer-architecture` agent reads the diff |

**Proposal**: two of these become checks, with no new package.

- ESLint's `no-restricted-imports`: only tests import `src/app` or `src/testing`. Tried on 2026-12-21 from the command line: it reported test files only, so no file outside the tests breaks it.
- Pest in `tests/Unit/ArchTest.php`: `app/Actions` uses no controller, Form Request or middleware. The imports already agree. The check itself has not been run.

## 6. One feature, from the tap to the database and back

The customer picks one of the dates the pro offered.

**Out**

1. `src/app/visits/[id]/index.tsx` draws the proposal, because the API listed `accept_proposal` in `allowed_actions`.
2. `src/components/day-strip.tsx` draws the days. A tap calls `onPick`. The screen keeps the picked id in `useState`, and `src/haptics.ts` vibrates.
3. The "Move to …" button calls `accept.send`. `src/visits/use-change.ts` makes one idempotency key for this tap and keeps it until an answer comes.
4. `api.acceptProposal` in `src/api/client.ts` sends `POST /proposals/{id}/accept`, with the token from `src/session.ts`. With no answer, `src/api/retry.ts` allows two more tries with the same key.

**In the API**

5. `routes/api.php` matches the address. The order of what runs next is Laravel's priority list with the changes in `bootstrap/app.php`: the token, the rate limit, the proposal's row, then steps 6, 7 and 8.
6. `app/Http/Middleware/ExpireLateProposal.php` closes the proposal first if its time ran out.
7. `app/Policies/ProposalPolicy.php` answers 404 to a stranger and 403 to the pro.
8. `app/Http/Middleware/Idempotency.php` opens the transaction. A key it has seen gets the saved answer, and nothing below runs.
9. `app/Http/Requests/AcceptProposalRequest.php` checks that the date is one of the proposal's.
10. `app/Http/Controllers/ProposalController.php` calls the Action.
11. `app/Actions/AcceptProposal.php` does the work, all or nothing:
    - closes the proposal only if it is still open
    - moves the visit only if its version is the one it read, with `app/Visits/VisitVersion.php`
    - gives back the old day and the other held days, with `app/Visits/ProDays.php`
    - records "Reschedule Accepted" and "Visit Moved", with `app/Analytics/Analytics.php`
    - tells the pro, with `app/Notifications/VisitNotice.php`, which joins the queue only once the transaction commits
12. `app/Http/Resources/VisitResource.php` writes the moved visit, with what it allows now from `app/Visits/VisitActions.php`.

**Back**

13. `use-change.ts` drops the key, tells the other tabs through `src/sync.ts` and plays the confirmed haptic.
14. The screen puts the visit in the cache under `['visit', id]` and marks `['visits']` old, so the list asks again.
15. The screen writes the "Done. …" title and gives it to `src/components/visit-head.tsx`, which draws it with the stitch of `src/components/moved-stitch.tsx`. It plays only now, because the API returned the moved visit.
16. On the pro's device, `src/visits/use-polling.ts` asks again within 10 seconds while the list is in view, and `src/components/notice-list.tsx` draws the notice.

**If someone was faster.** The Action throws `app/Exceptions/ProposalClosed.php`, and the transaction rolls back. The answer is a 409 with the visit as it is now. `src/api/client.ts` throws an `ApiError` that carries it, `use-change.ts` puts it in the cache, and the screen says why nothing moved.

**Tests.** `src/__tests__/proposal-test.tsx`, `tests/Feature/Proposals/AcceptProposalTest.php` and `tests/Race/ProposalRaceTest.php`.

## 7. Where the code does not follow this today

Found on 2026-12-21 by reading the code. Nothing here is a known bug, and nothing was changed. Each proposal waits for the owner.

### The API

| # | What | Where | Proposal |
| --- | --- | --- | --- |
| 1 | 11 of the 20 Actions import a Resource, all for its `WITH` list of relations. So the rules depend on the shape of the answer | `app/Actions/AcceptProposal.php`, `app/Actions/MoveVisit.php` and nine more. Also `app/Assistant/Tools/HandOffToPerson.php` | Move each list to its model |
| 2 | A Resource imports an assistant tool, for one sentence | `app/Http/Resources/ChangeDraftResource.php` reads a constant of `app/Assistant/Tools/DraftMove.php` | Move the sentence to `app/Visits` |
| 3 | Four names are used by two classes each. `VisitNotice` is the worst: one is the line on the visit's screen, the other the stored notification | `app/Visits/VisitNotice.php` and `app/Notifications/VisitNotice.php`. Also `ListMoveOptions`, `SchedulingAssistant` and `AssignPro` | Rename only the first pair |
| 4 | A controller writes a sentence and turns a number into a word | `options` in `app/Http/Controllers/MoveController.php` | Move it to `app/Visits` |
| 5 | `app/Actions` and `app/Assistant` use each other: tools call Actions, and three Actions use the assistant's classes | `app/Actions/AnswerMessage.php`, `app/Actions/CreateChangeDraft.php`, `app/Actions/ShowConversation.php` | Leave it. Splitting them gains little at this size |
| 6 | A class that is not an Action is in `app/Actions` | `app/Actions/IssuedToken.php`, the result of `app/Actions/IssueToken.php` | Leave it. It is next to its only maker |
| 7 | The notes say every file starts with `declare(strict_types=1)`. The models, the provider, the base controller and the routes do not | `app/Models/Visit.php` and 14 more in `app/` and `routes/` | Let Pint add it, in a pull request of its own |

### The app

| # | What | Where | Proposal |
| --- | --- | --- | --- |
| 8 | Three components ask the API themselves. The rest get their data as props. The list has a reason: it is a screen on a phone and a side panel on wide web, so two screens draw it | `src/components/visit-list.tsx`, `src/components/notice-list.tsx`, `src/components/pro-visit.tsx` | Keep them, and move the hooks to `src/visits`: `useVisits` first |
| 9 | Functions that read a visit are inside a component, and other files import them from there | `tagOf`, `noticeSentence`, `windowHolds`, `tileOf` and more in `src/components/visit-row.tsx` | Move them to `src/visits`, where `stillStands` already is. New ones go there today |
| 10 | Cache keys are typed by hand in 11 files. A typo would fail in silence: a list that never refreshes | `['visit', id]` in `src/app/visits/[id]/move.tsx` and `src/visits/use-change.ts`, among others | One file of keys in `src/api` |
| 11 | "Put this visit in the cache and ask for the lists again" is written again in each screen, and `refreshLists` exists twice | `src/app/visits/[id]/index.tsx`, `src/components/visit-list.tsx`, `src/app/visits/[id]/reschedule.tsx` | One function in `src/visits`, with finding 10 |
| 12 | Two limits of the API are copied. Changing one side alone gives a 422, or cuts a text short | 280 and 500 in `src/theme/requests.ts` and in `config/patchwell.php` | Send them from the API, as `meta.offer` does |
| 13 | Request settings are in the theme folder. Two more are typed where they are used | `src/theme/requests.ts`. `staleTime` in `src/query.ts` and `noticeDelay` in `src/sync.ts` | Move the file to `src/api`, with the other two in it |
| 14 | Three screens have more than 500 lines. Each has the screen, its changes and its own parts in one file | `src/app/visits/[id]/index.tsx` (596), `src/app/visits/[id]/assistant.tsx` (549), `src/app/visits/[id]/reschedule.tsx` (516) | Move `ProposalDetails`, `VisitDetails` and `Actions` out of the first one, the next time it changes |
| 15 | 36 files are flat in `src/components`. Generic ones (`glass.tsx`, `enter.tsx`) sit next to ones for visits (`draft-card.tsx`) | `src/components` | Leave it until it is hard to find something. Then a folder for visits inside it |
| 16 | The name of a screen is written in the screen and again for the tab | `src/tab-title.ts` | Leave it. The two are allowed to differ |
| 17 | Hooks are in `src/theme`, `src/visits`, `src/components` and the root. Nothing says there should be one folder | `src/theme/use-wide.ts`, `src/visits/use-change.ts` | Leave it. A hook goes with its subject, not with other hooks |

### Next steps

**Proposal**, in this order, each in a pull request of its own:

1. The two import checks of section 5. They hold what is already true.
2. Findings 10 and 11 together, because their failure is silent.
3. Finding 1, then finding 12.

## Not verified

- Section 6 was followed by reading the code, not by running it.
- The reasons behind a place are only given when a file states them. No file was found that says why `requests.ts` is in the theme folder, why the root files have no folder, or why components are flat.
- The Pest check proposed in section 5 has not been run.
