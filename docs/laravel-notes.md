# Laravel for a Node developer

Notes for someone who knows TypeScript, Express and Jest, and is reading PHP for the first time. Versions: Laravel 13, PHP 8.5, Pest 5. Read on 2026-12-17.

Facts about Laravel come from the linked pages. The Node comparisons are ours. Samples marked **(ran)** were run in a throwaway project; the rest were not.

## PHP in five minutes

| TypeScript habit | In PHP |
| --- | --- |
| Arrays and objects are shared by reference | [Arrays are copied](https://www.php.net/manual/en/language.types.array.php) when assigned or passed. Objects are not |
| `''`, `0`, `null` are falsy; `[]` is truthy | `[]` and the string `"0"` are [falsy too](https://www.php.net/manual/en/language.types.boolean.php) |
| Types disappear at run time | Types are checked at run time. Start every file with `declare(strict_types=1);`, or [`'5'` is accepted as an `int`](https://www.php.net/manual/en/language.types.declarations.php) |
| Closures see outer variables | `fn () => $x` does. `function () use ($x) { ... }` [must list them](https://www.php.net/manual/en/functions.arrow.php) |
| `import { Visit } from './visit'` | `use App\Models\Visit;`. The namespace has to match the file path |
| `visit.status`, `Visit.find()` | `$visit->status`, `Visit::find()` |
| String union types | [Enums](https://www.php.net/manual/en/language.enumerations.backed.php), real values at run time: `VisitStatus::tryFrom('nope')` returns `null` |

## Where things live

| Node | Laravel |
| --- | --- |
| `package.json`, `node_modules` | `composer.json`, `vendor` |
| `npx`, package scripts | `php artisan` |
| `server.ts` | `bootstrap/app.php`: routes, middleware and error handling |
| `process.env` in a config module | `config/*.php`. [Never call `env()` elsewhere](https://laravel.com/docs/13.x/configuration#configuration-caching): it returns nothing once the config is cached |

**The biggest difference:** under a standard PHP server, nothing in memory survives from one request to the next. A module-level `Map` used as a cache does not work. Queue workers are the exception, since they keep running.

## Routing

[Docs](https://laravel.com/docs/13.x/routing). `php artisan install:api` creates `routes/api.php` and installs Sanctum. Every route there already starts with `/api`.

```php
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/visits/{visit}', ShowVisit::class);
});
```

`{visit}` is looked up for you: a controller that asks for `Visit $visit` gets the row, or the client gets a 404.

**Gotcha (ran):** a request with no token and no `Accept: application/json` header returned a 500, "Route [login] not defined", because Laravel tried to redirect to a login page. It takes two settings in `bootstrap/app.php`. The first stops the redirect. The second, already in a new project, makes every API error JSON:

```php
$middleware->redirectGuestsTo(fn () => null);

$exceptions->shouldRenderJsonWhen(
    fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
);
```

## Controllers

[Docs](https://laravel.com/docs/13.x/controllers). One class per endpoint, with an `__invoke` method. Like an Express handler, except that it returns a value instead of calling `res.json()`, and its dependencies arrive as parameters.

```php
final class AcceptProposal extends Controller
{
    public function __invoke(AcceptProposalRequest $request, Proposal $proposal, AcceptProposalAction $accept): VisitResource
    {
        return new VisitResource($accept->handle($proposal, $request->validated('option_id')));
    }
}
```

**Gotcha:** older tutorials use `$this->authorize()` and `$this->validate()`. The base controller no longer has them.

## Form Requests

[Docs](https://laravel.com/docs/13.x/validation#form-request-validation). A Zod schema plus the permission check, run before the controller. Invalid input gives a 422 with an `errors` object, or a redirect if the JSON setting above is missing.

```php
public function rules(): array
{
    return [
        'dates' => ['required', 'array', 'min:1', 'max:3'],
        'dates.*' => ['required', 'date_format:Y-m-d', 'distinct'],
        'reason' => ['required', Rule::enum(RescheduleReason::class)],
    ];
}
```

**Gotchas:** a generated class has `authorize()` returning `false`, so a new endpoint answers 403 until it is changed. Validation does not convert types the way Zod can: `integer` accepts `"5"`.

## Eloquent models

[Docs](https://laravel.com/docs/13.x/eloquent). Like Prisma, with one large difference: the object saves itself (`$visit->save()`), and its columns come from the table, not from a schema file.

```php
#[Fillable(['visit_id', 'status', 'service_date', 'expires_at'])]
class Proposal extends Model
{
    protected function casts(): array
    {
        return [
            'status' => ProposalStatus::class,
            'service_date' => 'immutable_date:Y-m-d',
            'expires_at' => 'immutable_datetime',
        ];
    }
}
```

With these casts, `service_date` came back as `2026-12-21` in the JSON **(ran)**. In PHP the property is a date object, not a string.

**Gotchas:**
- Reading `$visit->pro` in a loop [runs one query per visit](https://laravel.com/docs/13.x/eloquent-relationships#eager-loading). Load it first with `Visit::with('pro')`. `Model::shouldBeStrict(! app()->isProduction())` turns this mistake into an error everywhere except production.
- A field missing from `Fillable` is dropped in silence. Strict mode catches this too.
- Updating through a query (`Proposal::where(...)->update(...)`) [does not fire model events](https://laravel.com/docs/13.x/eloquent#events).

## Migrations

[Docs](https://laravel.com/docs/13.x/migrations). Written by hand: Laravel does not compare models with the database. There is no helper for an index that covers only some rows, so it is raw SQL **(ran on SQLite)**:

```php
DB::statement("CREATE UNIQUE INDEX proposals_one_open_per_visit ON proposals (visit_id) WHERE status = 'pending'");
```

## Transactions and races

[Docs](https://laravel.com/docs/13.x/database#database-transactions). `DB::transaction(fn () => ...)` commits when the function returns and rolls back **only if it throws**. Returning `false` still commits. There is no `tx` object: every query inside the closure takes part.

When two requests compete for the same row, put the expected state in the `where` and check how many rows changed **(ran)**:

```php
$won = Proposal::whereKey($id)
    ->where('status', 'pending')
    ->where('expires_at', '>', now())
    ->update(['status' => 'accepted']);

if ($won === 0) {
    throw new ProposalClosed();
}
```

**Gotcha (ran):** `lockForUpdate()` does nothing on SQLite, and gives no warning. A locking test that passes locally proves nothing about PostgreSQL.

## Policies

[Docs](https://laravel.com/docs/13.x/authorization). One class per model that answers "may this user do this to this row?". Returning `Response::denyAsNotFound()` gives a 404, so a stranger cannot learn that the row exists **(ran)**.

**Gotcha:** a policy protects nothing until something calls it, with `Gate::authorize('view', $visit)` or the `#[Authorize('view', 'visit')]` attribute on the controller method.

## API Resources

[Docs](https://laravel.com/docs/13.x/eloquent-resources). The mapper from a row to JSON. The result is wrapped, so the client reads `body.data`.

## Jobs, queues and the scheduler

[Queues](https://laravel.com/docs/13.x/queues), [scheduler](https://laravel.com/docs/13.x/scheduling). A job is a class with a `handle()` method, close to a BullMQ job. `php artisan queue:work` runs them.

**Gotchas:**
- A job sent inside a transaction can start before the commit. Use `->afterCommit()`, or set `after_commit` to `true` for the connection. It is off by default.
- A job runs once unless told otherwise: `#[Tries(3)]`, `#[Backoff([10, 60])]`.
- A job can run twice. Write it so that the second run changes nothing.
- The worker keeps old code in memory until it is restarted.
- Scheduled tasks need one process to call them: cron in production, `php artisan schedule:work` locally.

## Tests with Pest

[Pest](https://pestphp.com/docs/writing-tests), [Laravel HTTP tests](https://laravel.com/docs/13.x/http-tests). `it`, `expect` and `beforeEach` read like Jest. `postJson` works like supertest and opens no port.

```php
it('hides a proposal from other customers', function () {
    $proposal = Proposal::factory()->create();
    Sanctum::actingAs(User::factory()->create());

    $this->getJson("/api/v1/proposals/{$proposal->id}")->assertNotFound();
});
```

`factory()` needs the `HasFactory` trait on the model and a class in `database/factories`. `php artisan make:model Proposal -f` creates both.

| Jest | Pest and Laravel |
| --- | --- |
| `test.each` | `->with([...])` |
| `jest.mock('./mailer')` | `Notification::fake()`, `Queue::fake()`, `Http::fake()` |
| `jest.setSystemTime` | `$this->travel(25)->hours()`. It changes Laravel's clock, so pass `now()` to queries |
| Truncating tables | The `RefreshDatabase` trait rolls each test back |

**Gotcha:** `toEqual` is loose here (`'1'` equals `1`). Use `toBe`.
