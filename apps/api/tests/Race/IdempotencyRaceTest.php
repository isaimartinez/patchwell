<?php

use App\Models\IdempotencyKey;
use Carbon\CarbonImmutable;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Tests\Support\ProposalScene;

// Criterion 6 of #13 and design, section 7, "Idempotency": a retry that arrives while the first
// request is running waits for it, then gets the same response. Two real processes send the same
// accept, with the same token and `Idempotency-Key`, through the whole HTTP kernel (route,
// policy, the Idempotency middleware, the controller) on PostgreSQL. Each runs
// tests/Support/race.php and prints its status, its `Idempotent-Replayed` header, a hash of its
// body and when it did what, so each test asserts the overlap instead of hoping for it.

beforeEach(function () {
    if (DB::connection()->getDriverName() !== 'pgsql') {
        $this->markTestSkipped('Races need two processes on one PostgreSQL database. SQLite runs writes one after another, and the test database lives in one process\'s memory.');
    }

    $day = fn (int $days) => CarbonImmutable::now('America/Mexico_City')->addDays($days)->toDateString();
    [$this->visitDay, $this->picked, $this->other] = [$day(5), $day(7), $day(8)];
    $this->scene = ProposalScene::make($this->visitDay, $this->visitDay);
    $this->proposal = $this->scene->propose([$this->picked, $this->other]);

    $this->token = $this->scene->customer->createToken('race')->plainTextToken;
    $this->key = (string) Str::uuid();
    $this->body = (string) json_encode(['option_id' => ProposalScene::option($this->proposal, $this->picked)]);
});

afterEach(function () {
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
    // Both hold their transaction for two seconds before committing, so whichever inserts the
    // key first keeps it uncommitted while the other looks for it, finds none and inserts too.
    $sent = sendAtOnce([
        'a' => ['--hold-before-commit=2'],
        'b' => ['--hold-before-commit=2'],
    ], "/api/v1/proposals/{$this->proposal->id}/accept", $this->token, $this->key, $this->body);

    expect($sent['a']['status'])->toBe(200)
        ->and($sent['b']['status'])->toBe(200)
        ->and($sent['a']['body_sha'])->toBe($sent['b']['body_sha'])
        ->and(collect($sent)->pluck('replayed')->sort()->values()->all())->toBe([null, 'true']);

    [$original, $retry] = $sent['a']['replayed'] === null ? [$sent['a'], $sent['b']] : [$sent['b'], $sent['a']];

    // The retry really overlapped: it looked for the key before the original committed, so it
    // found none, and its insert of the key waited until the original committed and then failed.
    // It never ran the change and never committed.
    expect($original['key_inserted_at'])->not->toBeNull()
        ->and($original['committed_at'])->not->toBeNull()
        ->and($retry['keys_read_at'])->toBeLessThan($original['committed_at'])
        ->and($retry['finished_at'])->toBeGreaterThan($original['committed_at'])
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
    // The first inserts the key, makes the change, then waits three seconds and fails with a 500,
    // so its transaction rolls back. The retry starts a second later, so it waits on the key.
    $sent = sendAtOnce([
        'first' => ['--fail-after-change=3'],
        'retry' => ['--start-after=1'],
    ], "/api/v1/proposals/{$this->proposal->id}/accept", $this->token, $this->key, $this->body);

    ['first' => $first, 'retry' => $retry] = $sent;

    expect($first['status'])->toBe(500)
        ->and($retry['status'])->toBe(200)
        ->and($retry['replayed'])->toBeNull();

    // The retry looked for the key while the first held it, and its own insert of the key went
    // through only once the first had rolled back. Then it ran the accept and committed.
    expect($first['key_inserted_at'])->toBeLessThan($retry['keys_read_at'])
        ->and($retry['keys_read_at'])->toBeLessThan($first['rolled_back_at'])
        ->and($retry['key_inserted_at'])->toBeGreaterThanOrEqual($first['rolled_back_at'])
        ->and($retry['committed_at'])->not->toBeNull()
        ->and($first['committed_at'])->toBeNull();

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
