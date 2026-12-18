<?php

use App\Models\IdempotencyKey;
use Carbon\CarbonImmutable;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Tests\Support\ProposalScene;
use Tests\Support\RaceDatabase;

// Criterion 6 of #13 and design, section 7, "Idempotency": a retry that arrives while the first
// request is running waits for it, then gets the same response. Two real processes send the same
// accept, with the same token and `Idempotency-Key`, through the whole HTTP kernel (route,
// policy, the Idempotency middleware, the controller) on PostgreSQL. Each runs
// tests/Support/race.php and prints its status, its `Idempotent-Replayed` header, a hash of its
// body and when it did what, so each test asserts the overlap instead of hoping for it. The retry
// starts only once the first has inserted its key (a signal file), not after a fixed sleep, so a
// slow runner cannot change the order. Times from the two processes are compared only where the
// order holds by construction: one moment noted before a statement is sent, against another
// process's statement that cannot return before it.

beforeEach(function () {
    RaceDatabase::require();

    $day = fn (int $days) => CarbonImmutable::now('America/Mexico_City')->addDays($days)->toDateString();
    [$this->visitDay, $this->picked, $this->other] = [$day(5), $day(7), $day(8)];
    $this->scene = ProposalScene::make($this->visitDay, $this->visitDay);
    $this->proposal = $this->scene->propose([$this->picked, $this->other]);

    $this->token = $this->scene->customer->createToken('race')->plainTextToken;
    $this->key = (string) Str::uuid();
    $this->body = (string) json_encode(['option_id' => ProposalScene::option($this->proposal, $this->picked)]);
    $this->signal = sys_get_temp_dir().'/patchwell-race-'.Str::uuid();
});

afterEach(function () {
    File::delete($this->signal ?? []);

    if (DB::connection()->getDriverName() === 'pgsql') {
        $this->truncateTablesForAllConnections();
    }
});

/**
 * Sends the same accept from each process at once and waits for them.
 *
 * @param  array<string, list<string>>  $runs  name => options of race:request
 * @return array<string, array<string, mixed>> name => what race:request printed
 */
function sendAtOnce(array $runs, string $uri, string $token, string $key, string $body): array
{
    $results = Process::pool(function (Pool $pool) use ($runs, $uri, $token, $key, $body) {
        foreach ($runs as $name => $options) {
            $pool->as($name)->path(base_path())->timeout(60)
                ->command([PHP_BINARY, 'tests/Support/race.php', 'race:request', 'POST', $uri, $token, $key, $body, ...$options]);
        }
    })->start()->wait();

    return collect($runs)->map(function ($options, string $name) use ($results) {
        $output = json_decode(trim($results[$name]->output()), true);

        expect($output)->toBeArray("{$name} crashed: ".$results[$name]->output().$results[$name]->errorOutput());

        return $output;
    })->all();
}

function eventCount(string $name): int
{
    return DB::table('analytics_events')->where('name', $name)->count();
}

it('makes a retry that arrives during the first request wait, then replays its response', function () {
    // The first inserts the key, signals, makes the change and holds its transaction open for two
    // seconds before committing. The retry starts on the signal.
    $sent = sendAtOnce([
        'first' => ['--hold-before-commit=2', "--signal-after-key={$this->signal}"],
        'retry' => ["--start-when={$this->signal}"],
    ], "/api/v1/proposals/{$this->proposal->id}/accept", $this->token, $this->key, $this->body);

    ['first' => $first, 'retry' => $retry] = $sent;

    expect($first['status'])->toBe(200)
        ->and($retry['status'])->toBe(200)
        ->and($retry['body_sha'])->toBe($first['body_sha'])
        ->and($first['replayed'])->toBeNull()
        ->and($retry['replayed'])->toBe('true');

    // The retry really overlapped: it looked for the key before the first sent its COMMIT, so it
    // found none, and it could only finish after that COMMIT, because its insert of the key
    // waited for it and then failed. It never ran the change and never committed.
    expect($first['committed_at'])->not->toBeNull()
        ->and($retry['keys_read_at'])->toBeLessThan($first['committing_at'])
        ->and($retry['finished_at'])->toBeGreaterThan($first['committing_at'])
        ->and($retry['key_inserted_at'])->toBeNull()
        ->and($retry['committed_at'])->toBeNull();

    // Nothing changed twice.
    $visit = $this->scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe($this->picked)
        ->and($visit->version)->toBe(3)
        ->and($this->scene->booked())->toBe([$this->picked => 1])
        ->and(eventCount('Reschedule Accepted'))->toBe(1)
        ->and(eventCount('Visit Moved'))->toBe(1)
        ->and(IdempotencyKey::query()->count())->toBe(1)
        ->and(IdempotencyKey::query()->sole()->status_code)->toBe(200);
});

it('lets a waiting retry run the request itself when the first request fails', function () {
    // The first inserts the key, signals, makes the change, then waits three seconds and fails
    // with a 500, so its transaction rolls back. The retry starts on the signal.
    $sent = sendAtOnce([
        'first' => ['--fail-after-change=3', "--signal-after-key={$this->signal}"],
        'retry' => ["--start-when={$this->signal}"],
    ], "/api/v1/proposals/{$this->proposal->id}/accept", $this->token, $this->key, $this->body);

    ['first' => $first, 'retry' => $retry] = $sent;

    expect($first['status'])->toBe(500)
        ->and($retry['status'])->toBe(200)
        ->and($retry['replayed'])->toBeNull();

    // The retry looked for the key while the first held it, before the first failed. Its own
    // insert of the key returned only after the first failed and sent its ROLLBACK, so it waited.
    // Then it ran the accept and committed.
    expect($retry['key_inserted_at'])->toBeGreaterThan($first['key_inserted_at'])
        ->and($retry['keys_read_at'])->toBeLessThan($first['failed_at'])
        ->and($retry['key_inserted_at'])->toBeGreaterThan($first['failed_at'])
        ->and($first['rolled_back_at'])->not->toBeNull()
        ->and($first['committed_at'])->toBeNull()
        ->and($retry['committed_at'])->not->toBeNull();

    // The retry's answer stands, and nothing of the first is kept.
    $visit = $this->scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe($this->picked)
        ->and($visit->version)->toBe(3)
        ->and($this->scene->booked())->toBe([$this->picked => 1])
        ->and(eventCount('Reschedule Accepted'))->toBe(1)
        ->and(eventCount('Visit Moved'))->toBe(1)
        ->and(IdempotencyKey::query()->count())->toBe(1)
        ->and(IdempotencyKey::query()->sole()->status_code)->toBe(200)
        ->and(hash('sha256', (string) IdempotencyKey::query()->sole()->body))->toBe($retry['body_sha']);
});
