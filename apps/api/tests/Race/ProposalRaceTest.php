<?php

use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Tests\Support\ProposalScene;

// Criterion 5 of #13 and "Two people acting at once" in docs/system-design.md, section 6. Two
// real processes answer the same proposal at once on PostgreSQL. Each runs the Action through
// tests/Support/race.php, and `pg_sleep` pauses make the overlap certain. Real time, since the
// other processes cannot see a frozen clock.

beforeEach(function () {
    if (DB::connection()->getDriverName() !== 'pgsql') {
        $this->markTestSkipped('Races need two processes on one PostgreSQL database. SQLite runs writes one after another, and the test database lives in one process\'s memory.');
    }

    $day = fn (int $days) => CarbonImmutable::now('America/Mexico_City')->addDays($days)->toDateString();
    [$this->visitDay, $this->first, $this->second] = [$day(5), $day(7), $day(8)];
    $this->scene = ProposalScene::make($this->visitDay, $this->visitDay);
    $this->proposal = $this->scene->propose([$this->first, $this->second]);
});

afterEach(function () {
    if (DB::connection()->getDriverName() === 'pgsql') {
        $this->truncateTablesForAllConnections();
    }
});

/**
 * Starts both processes at once and waits for them.
 *
 * @param  array<string, list<string>>  $runs  name => arguments of race:answer
 * @return array<string, string> name => "ok", or the 409 code and what stopped it, such as
 *                               "proposal_closed by status_guard"
 */
function race(array $runs): array
{
    $results = Process::pool(function (Pool $pool) use ($runs) {
        foreach ($runs as $name => $arguments) {
            $pool->as($name)->path(base_path())->timeout(60)
                ->command([PHP_BINARY, 'tests/Support/race.php', 'race:answer', ...$arguments]);
        }
    })->start()->wait();

    return collect($runs)->map(function ($arguments, string $name) use ($results) {
        $output = json_decode(trim($results[$name]->output()), true);

        if (! is_array($output)) {
            return 'crashed: '.$results[$name]->errorOutput();
        }

        // A loser says which check stopped it, so a test cannot pass because the loser happened
        // to read the proposal after it closed.
        return isset($output['stopped_by']) ? "{$output['outcome']} by {$output['stopped_by']}" : $output['outcome'];
    })->all();
}

function events(string $name): int
{
    return DB::table('analytics_events')->where('name', $name)->count();
}

it('lets exactly one of two accepts win; the other gets 409 proposal_closed', function () {
    // Each holds its row locks for two seconds before committing, so the loser read the
    // proposal and the visit before the winner committed.
    $outcomes = race([
        'first' => ['accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->first), '--hold-before-commit=2'],
        'second' => ['accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->second), '--hold-before-commit=2'],
    ]);

    // Both read the proposal open; only its conditional update stopped the second accept.
    expect(collect($outcomes)->sort()->values()->all())->toBe(['ok', 'proposal_closed by status_guard']);

    $won = $outcomes['first'] === 'ok' ? $this->first : $this->second;
    $visit = $this->scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe($won)
        ->and($visit->version)->toBe(3)
        ->and(RescheduleProposal::query()->sole()->accepted_date->toDateString())->toBe($won)
        ->and($this->scene->booked())->toBe([$won => 1])
        ->and(events('Reschedule Accepted'))->toBe(1)
        ->and(events('Visit Moved'))->toBe(1);
});

it('lets exactly one of accept and decline win at the same moment', function () {
    $outcomes = race([
        'accept' => ['accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->first), '--hold-before-commit=2'],
        'decline' => ['decline', $this->proposal->id, '--hold-before-commit=2'],
    ]);

    expect(collect($outcomes)->sort()->values()->all())->toBe(['ok', 'proposal_closed by status_guard']);

    $visit = $this->scene->fresh();
    $proposal = RescheduleProposal::query()->sole();
    expect($visit->version)->toBe(3);
    if ($outcomes['accept'] === 'ok') {
        expect($proposal->status->value)->toBe('accepted')
            ->and($visit->scheduled_date->toDateString())->toBe($this->first)
            ->and($this->scene->booked())->toBe([$this->first => 1])
            ->and(events('Reschedule Declined'))->toBe(0);
    } else {
        expect($proposal->status->value)->toBe('declined')
            ->and($visit->status->value)->toBe('needs_pro')
            ->and($visit->scheduled_date->toDateString())->toBe($this->visitDay)
            ->and($this->scene->booked())->toBe([])
            ->and(events('Visit Moved'))->toBe(0);
    }
});

it('refuses a decline that read the proposal open, once an accept has committed', function () {
    // The accept commits after two seconds. The decline reads the proposal at once, still
    // pending, then waits three seconds and reads the visit after the accept committed. Only
    // the proposal's status condition can stop it.
    $outcomes = race([
        'accept' => ['accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->first), '--hold-before-commit=2'],
        'decline' => ['decline', $this->proposal->id, '--pause-after-read=3'],
    ]);

    expect($outcomes)->toBe(['accept' => 'ok', 'decline' => 'proposal_closed by status_guard']);

    $visit = $this->scene->fresh();
    expect(RescheduleProposal::query()->sole()->status->value)->toBe('accepted')
        ->and($visit->status->value)->toBe('scheduled')
        ->and($visit->pro_id)->toBe($this->scene->pro->id)
        ->and($visit->scheduled_date->toDateString())->toBe($this->first)
        ->and($visit->version)->toBe(3)
        ->and($this->scene->booked())->toBe([$this->first => 1])
        ->and(events('Reschedule Declined'))->toBe(0);
});
