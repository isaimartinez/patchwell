<?php

use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Tests\Support\ProposalScene;
use Tests\Support\RaceDatabase;
use Tests\Support\RaceProcesses;

// Criterion 3 of #18 and "Two people acting at once" in docs/system-design.md, section 6, on
// PostgreSQL. The customer accepts one second before the deadline while the expiry runs one
// second after it, each in a process of its own with its own frozen clock (`race:answer` and
// `race:expire`, both with `--now`). So both see their own deadline condition true, and only the
// proposal's status condition decides. A proposal is closed once, so exactly one wins.

beforeEach(function () {
    RaceDatabase::require();

    $day = fn (int $days) => CarbonImmutable::now('America/Mexico_City')->addDays($days)->toDateString();
    [$this->visitDay, $this->first, $this->second] = [$day(5), $day(7), $day(8)];
    $this->scene = ProposalScene::make($this->visitDay, $this->visitDay);
    $this->proposal = $this->scene->propose([$this->first, $this->second]);
    $deadline = $this->proposal->expires_at;
    $this->accept = fn (string ...$options) => [
        'race:answer', 'accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->first),
        '--now='.$deadline->subSecond()->toIso8601ZuluString(), ...$options,
    ];
    $this->expire = fn (string ...$options) => [
        'race:expire', $this->proposal->id, '--now='.$deadline->addSecond()->toIso8601ZuluString(), ...$options,
    ];
});

afterEach(function () {
    if (DB::connection()->getDriverName() === 'pgsql') {
        $this->truncateTablesForAllConnections();
    }
});

/**
 * @param  array<string, list<string>>  $runs  name => arguments of tests/Support/race.php
 * @return array<string, string> name => "ok", "nothing", or the 409 code and the check that stopped it
 */
function expireRace(array $runs): array
{
    return array_map(
        fn (array $output) => isset($output['stopped_by']) ? "{$output['outcome']} by {$output['stopped_by']}" : $output['outcome'],
        RaceProcesses::startTogether($runs),
    );
}

function expireRaceEvents(string $name): int
{
    return DB::table('analytics_events')->where('name', $name)->count();
}

function acceptWon(ProposalScene $scene, string $first): void
{
    $visit = $scene->fresh();
    expect(RescheduleProposal::query()->sole()->status->value)->toBe('accepted')
        ->and($visit->status->value)->toBe('scheduled')
        ->and($visit->pro_id)->toBe($scene->pro->id)
        ->and($visit->scheduled_date->toDateString())->toBe($first)
        ->and($visit->version)->toBe(3)
        ->and($scene->booked())->toBe([$first => 1])
        ->and(expireRaceEvents('Reschedule Accepted'))->toBe(1)
        ->and(expireRaceEvents('Reschedule Expired'))->toBe(0)
        ->and(DB::table('notifications')->where('data', 'like', '%time_ran_out%')->count())->toBe(0);
}

function expireWon(ProposalScene $scene, string $visitDay): void
{
    $visit = $scene->fresh();
    expect(RescheduleProposal::query()->sole()->status->value)->toBe('expired')
        ->and($visit->status->value)->toBe('needs_pro')
        ->and($visit->pro_id)->toBeNull()
        ->and($visit->scheduled_date->toDateString())->toBe($visitDay)
        ->and($visit->version)->toBe(3)
        ->and($scene->booked())->toBe([])
        ->and(expireRaceEvents('Reschedule Expired'))->toBe(1)
        ->and(expireRaceEvents('Reschedule Accepted'))->toBe(0)
        ->and(expireRaceEvents('Visit Moved'))->toBe(0);
}

it('lets exactly one of the accept and the expiry win when they run at once', function () {
    // Each holds its row locks for two seconds before committing, so both read the proposal pending.
    $outcomes = expireRace([
        'accept' => ($this->accept)('--hold-before-commit=2'),
        'expire' => ($this->expire)('--hold-before-commit=2'),
    ]);

    expect($outcomes)->toBeIn([
        ['accept' => 'ok', 'expire' => 'nothing'],
        ['accept' => 'proposal_closed by status_guard', 'expire' => 'ok'],
    ]);

    $outcomes['accept'] === 'ok' ? acceptWon($this->scene, $this->first) : expireWon($this->scene, $this->visitDay);
});

it('expires nothing that it read pending, once the accept has committed', function () {
    // The accept commits after two seconds. The expiry reads the proposal at once, still pending
    // and late by its own clock, then waits three seconds. Only the status condition can stop it.
    $outcomes = expireRace([
        'accept' => ($this->accept)('--hold-before-commit=2'),
        'expire' => ($this->expire)('--pause-after-read=3'),
    ]);

    expect($outcomes)->toBe(['accept' => 'ok', 'expire' => 'nothing']);
    acceptWon($this->scene, $this->first);
});

it('refuses an accept that it read open, once the expiry has committed', function () {
    // The mirror: the expiry commits after two seconds, the accept read the proposal open by its
    // own clock and writes after three.
    $outcomes = expireRace([
        'expire' => ($this->expire)('--hold-before-commit=2'),
        'accept' => ($this->accept)('--pause-after-read=3'),
    ]);

    expect($outcomes)->toBe(['expire' => 'ok', 'accept' => 'proposal_closed by status_guard']);
    expireWon($this->scene, $this->visitDay);
});
