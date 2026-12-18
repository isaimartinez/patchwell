<?php

use App\Http\Middleware\Idempotency;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

// Design, section 6, "Deadlocks": the transaction is tried up to three times. Over HTTP the
// Action's transaction is nested in the Idempotency middleware's, which only Laravel's outermost
// transaction can retry, so the middleware retries the whole request. This lives with the race
// tests because the request's own transaction must be the outermost one: these tests commit.

beforeEach(function () {
    $this->artisan('migrate'); // the in-memory SQLite database is new for each test
    $this->runs = 0;
    $this->deadlocks = 0;

    // Test only: a change made in a nested transaction, as an Action makes it, that hits a
    // deadlock on its first `deadlocks` runs.
    Route::post('/api/v1/test/deadlock', function () {
        return DB::transaction(function () {
            $run = ++$this->runs;
            DB::table('analytics_events')->insert(['name' => 'Test Change', 'brand' => 'patchwell', 'properties' => '{}', 'occurred_at' => now()]);
            if ($run <= $this->deadlocks) {
                throw new QueryException('test', 'update visits set version = version + 1', [], new PDOException('SQLSTATE[40P01]: Deadlock detected: 7 ERROR:  deadlock detected'));
            }

            return response()->json(['data' => ['run' => $run]]);
        }, 3);
    })->middleware(['api', 'auth:sanctum', Idempotency::class]);

    Sanctum::actingAs(User::factory()->create());
    $this->change = fn () => $this->postJson('/api/v1/test/deadlock', [], ['Idempotency-Key' => (string) Str::uuid()]);
});

afterEach(function () {
    if (DB::connection()->getDriverName() === 'pgsql') {
        $this->truncateTablesForAllConnections();
    }
});

it('retries the whole request after a deadlock, and keeps one change and one key', function () {
    $this->deadlocks = 1;

    ($this->change)()->assertOk()->assertJsonPath('data.run', 2);

    expect($this->runs)->toBe(2)
        ->and(DB::table('analytics_events')->where('name', 'Test Change')->count())->toBe(1)
        ->and(DB::table('idempotency_keys')->count())->toBe(1);
});

it('answers 500 after three deadlocks in a row, and keeps no change and no key', function () {
    $this->deadlocks = 3;

    ($this->change)()
        ->assertServerError()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['code' => 'server_error'])
        ->assertDontSee('deadlock');

    expect($this->runs)->toBe(3)
        ->and(DB::table('analytics_events')->where('name', 'Test Change')->count())->toBe(0)
        ->and(DB::table('idempotency_keys')->count())->toBe(0);
});
