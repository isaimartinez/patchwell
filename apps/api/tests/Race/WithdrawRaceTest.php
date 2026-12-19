<?php

use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Tests\Support\ProposalScene;
use Tests\Support\RaceDatabase;
use Tests\Support\RaceProcesses;

// Criterion 8 of #17 and "Two people acting at once" in docs/system-design.md, section 6, on
// PostgreSQL. The pro withdraws the dates while the customer picks one of them, each in a process
// of its own through the Actions (`race:answer`). A proposal is closed once, so exactly one wins.
// Real time, since the other processes cannot see a frozen clock.

beforeEach(function () {
    RaceDatabase::require();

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
 * @param  array<string, list<string>>  $runs  name => arguments of race:answer
 * @return array<string, string> name => "ok", or the 409 code and the check that stopped it
 */
function answerRace(array $runs): array
{
    $sent = RaceProcesses::startTogether(array_map(fn (array $arguments) => ['race:answer', ...$arguments], $runs));

    return array_map(
        fn (array $output) => isset($output['stopped_by']) ? "{$output['outcome']} by {$output['stopped_by']}" : $output['outcome'],
        $sent,
    );
}

function withdrawRaceEvents(string $name): int
{
    return DB::table('analytics_events')->where('name', $name)->count();
}

it('lets exactly one of the pro\'s withdraw and the customer\'s accept win', function () {
    // Each holds its row locks for two seconds before committing, so both read the proposal open.
    $outcomes = answerRace([
        'accept' => ['accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->first), '--hold-before-commit=2'],
        'withdraw' => ['withdraw', $this->proposal->id, '--hold-before-commit=2'],
    ]);

    // Only the proposal's conditional update stopped the loser.
    expect(collect($outcomes)->sort()->values()->all())->toBe(['ok', 'proposal_closed by status_guard']);

    $visit = $this->scene->fresh();
    $proposal = RescheduleProposal::query()->sole();
    expect($visit->version)->toBe(3)
        ->and($visit->pro_id)->toBe($this->scene->pro->id);

    if ($outcomes['accept'] === 'ok') {
        expect($proposal->status->value)->toBe('accepted')
            ->and($visit->scheduled_date->toDateString())->toBe($this->first)
            ->and($this->scene->booked())->toBe([$this->first => 1])
            ->and(withdrawRaceEvents('Reschedule Accepted'))->toBe(1)
            ->and(withdrawRaceEvents('Reschedule Withdrawn'))->toBe(0);
    } else {
        expect($proposal->status->value)->toBe('withdrawn')
            ->and($visit->scheduled_date->toDateString())->toBe($this->visitDay)
            ->and($this->scene->booked())->toBe([$this->visitDay => 1])
            ->and(withdrawRaceEvents('Reschedule Withdrawn'))->toBe(1)
            ->and(withdrawRaceEvents('Reschedule Accepted'))->toBe(0)
            ->and(withdrawRaceEvents('Visit Moved'))->toBe(0);
    }
});

it('refuses a withdraw that read the proposal open, once the customer\'s accept has committed', function () {
    // The accept commits after two seconds. The withdraw reads the proposal at once, still
    // pending, then waits three seconds. Only the proposal's status condition can stop it.
    $outcomes = answerRace([
        'accept' => ['accept', $this->proposal->id, ProposalScene::option($this->proposal, $this->first), '--hold-before-commit=2'],
        'withdraw' => ['withdraw', $this->proposal->id, '--pause-after-read=3'],
    ]);

    expect($outcomes)->toBe(['accept' => 'ok', 'withdraw' => 'proposal_closed by status_guard']);

    $visit = $this->scene->fresh();
    expect(RescheduleProposal::query()->sole()->status->value)->toBe('accepted')
        ->and($visit->scheduled_date->toDateString())->toBe($this->first)
        ->and($visit->version)->toBe(3)
        ->and($this->scene->booked())->toBe([$this->first => 1])
        ->and(withdrawRaceEvents('Reschedule Withdrawn'))->toBe(0);
});
