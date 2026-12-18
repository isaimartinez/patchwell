<?php

use App\Models\IdempotencyKey;
use App\Models\ProDay;
use App\Models\RescheduleProposal;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\MoveScene;
use Tests\Support\ProposalScene;
use Tests\Support\RaceDatabase;
use Tests\Support\RaceProcesses;

// Criterion 7 of #15 and "Two people acting at once" in docs/system-design.md, section 6, on
// PostgreSQL. Moves are real HTTP requests through the whole kernel (route, policy, the
// Idempotency middleware, the controller), each in a process of its own (`race:request`). The
// proposal is made by the Action #17 puts behind an endpoint (`race:propose`). Each holds its
// transaction open for two seconds before committing, so the loser reaches its write while the
// winner still holds its row locks. Real time, since the other processes cannot see a frozen clock.

beforeEach(function () {
    RaceDatabase::require();

    $this->date = fn (int $days) => CarbonImmutable::now('America/Mexico_City')->addDays($days)->toDateString();
    $this->scene = ProposalScene::make(($this->date)(5), ($this->date)(5));
});

afterEach(function () {
    if (DB::connection()->getDriverName() === 'pgsql') {
        $this->truncateTablesForAllConnections();
    }
});

/** @return list<string> race:request arguments for a customer's move of their visit to that day */
function moveRequest(Visit $visit, string $proDayId): array
{
    return [
        'race:request', 'POST', "/api/v1/visits/{$visit->id}/move",
        $visit->customer->createToken('race')->plainTextToken,
        (string) Str::uuid(),
        (string) json_encode(['option_id' => "pd_{$proDayId}"]),
        '--hold-before-commit=2',
    ];
}

function movedEvents(): int
{
    return DB::table('analytics_events')->where('name', 'Visit Moved')->count();
}

it('lets exactly one of two customers take the last place on a day', function () {
    // Morgan's visit is in five days and Riley's in six, both with the same pro. The day in eight
    // days has one place left.
    [$morganDay, $rileyDay, $lastPlace] = [($this->date)(5), ($this->date)(6), ($this->date)(8)];
    $riley = MoveScene::anotherCustomer($this->scene, $rileyDay);
    $this->scene->days[$lastPlace]->update(['booked' => 2]);
    $target = $this->scene->days[$lastPlace]->id;

    $sent = RaceProcesses::startTogether([
        'morgan' => moveRequest($this->scene->fresh()->load('customer'), $target),
        'riley' => moveRequest($riley->load('customer'), $target),
    ]);

    // One 200 and one 409 option_unavailable. The loser read its idempotency key before the
    // winner sent its COMMIT, so they overlapped, and only the counter's condition stopped it.
    expect(collect($sent)->map(fn (array $run) => $run['status'].' '.$run['code'])->sort()->values()->all())
        ->toBe(['200 ', '409 option_unavailable']);
    [$winner, $loser] = $sent['morgan']['status'] === 200 ? ['morgan', 'riley'] : ['riley', 'morgan'];
    expect($sent[$loser]['keys_read_at'])->toBeLessThan($sent[$winner]['committing_at'])
        ->and($sent[$loser]['committed_at'])->toBeNull();

    $visits = ['morgan' => $this->scene->fresh(), 'riley' => $riley->fresh()];
    $oldDays = ['morgan' => $morganDay, 'riley' => $rileyDay];
    $booked = fn (string $date) => ProDay::query()->whereKey($this->scene->days[$date]->id)->value('booked');

    expect($booked($lastPlace))->toBe(3)
        ->and($visits[$winner]->scheduled_date->toDateString())->toBe($lastPlace)
        ->and($visits[$winner]->version)->toBe(2)
        ->and($booked($oldDays[$winner]))->toBe(0)
        // The loser's visit and its day are as they were.
        ->and($visits[$loser]->scheduled_date->toDateString())->toBe($oldDays[$loser])
        ->and($visits[$loser]->version)->toBe(1)
        ->and($visits[$loser]->last_move)->toBeNull()
        ->and($booked($oldDays[$loser]))->toBe(1)
        ->and(movedEvents())->toBe(1)
        ->and(IdempotencyKey::query()->count())->toBe(1);
});

it('lets exactly one of a customer\'s move and the pro\'s proposal win on the same visit', function (string $pause, string $expectedWinner) {
    // The move goes to the day in nine days; the pro offers the days in seven and eight. They
    // share no day, so only the visit's version can stop the loser. Both read the visit before
    // either commits. Without a pause the proposal raises the version first; with the proposal
    // paused for a second after its read, the move does.
    [$visitDay, $moveTo, $offered] = [($this->date)(5), ($this->date)(9), [($this->date)(7), ($this->date)(8)]];

    $sent = RaceProcesses::startTogether([
        'move' => moveRequest($this->scene->fresh()->load('customer'), $this->scene->days[$moveTo]->id),
        'propose' => ['race:propose', $this->scene->visit->id, ...array_map(fn (string $date) => $this->scene->days[$date]->id, $offered), "--pause-after-read={$pause}", '--hold-before-commit=2'],
    ]);

    $visit = $this->scene->fresh();
    expect($visit->version)->toBe(2);

    if ($expectedWinner === 'move') {
        expect($sent['move']['status'])->toBe(200)
            ->and($sent['propose'])->toBe(['outcome' => 'visit_changed', 'stopped_by' => 'version_guard'])
            ->and($visit->scheduled_date->toDateString())->toBe($moveTo)
            ->and(RescheduleProposal::query()->count())->toBe(0)
            ->and($this->scene->booked())->toBe([$moveTo => 1])
            ->and(movedEvents())->toBe(1)
            ->and(DB::table('analytics_events')->where('name', 'Reschedule Proposed')->count())->toBe(0);
    } else {
        expect($sent['move']['status'].' '.$sent['move']['code'])->toBe('409 visit_changed')
            ->and($sent['propose'])->toBe(['outcome' => 'ok'])
            ->and($visit->scheduled_date->toDateString())->toBe($visitDay)
            ->and($visit->last_move)->toBeNull()
            ->and(RescheduleProposal::query()->sole()->status->value)->toBe('pending')
            ->and($this->scene->booked())->toBe([$visitDay => 1, $offered[0] => 1, $offered[1] => 1])
            ->and(movedEvents())->toBe(0)
            ->and(IdempotencyKey::query()->count())->toBe(0);
    }
})->with([
    'the proposal raises the version first' => ['0', 'propose'],
    'the move raises the version first' => ['1', 'move'],
]);

it('takes no deadlock when the move goes to a day the pro is offering at that moment', function () {
    // Both touch the same day and the same visit. The move and the proposal must take their
    // locks in the same order (days in id order, then the visit), so PostgreSQL never has to
    // break a deadlock and retry one of them (section 6, "Deadlocks").
    [$visitDay, $shared, $other] = [($this->date)(5), ($this->date)(7), ($this->date)(8)];
    $deadlocks = fn () => (int) DB::selectOne('select deadlocks from pg_stat_database where datname = current_database()')->deadlocks;
    DB::select('select pg_stat_clear_snapshot()');
    $before = $deadlocks();

    $sent = RaceProcesses::startTogether([
        // The proposal waits half a second after its read, so the move locks first; the move then
        // holds that first row for a second, so the proposal takes its own rows in between.
        'move' => [...moveRequest($this->scene->fresh()->load('customer'), $this->scene->days[$shared]->id), '--pause-after-first-write=1'],
        'propose' => ['race:propose', $this->scene->visit->id, $this->scene->days[$shared]->id, $this->scene->days[$other]->id, '--pause-after-read=0.5', '--hold-before-commit=2'],
    ]);

    // Statistics reach the shared counters within a second of each transaction ending.
    sleep(2);
    DB::select('select pg_stat_clear_snapshot()');
    expect($deadlocks())->toBe($before);

    $visit = $this->scene->fresh();
    expect($visit->version)->toBe(2);
    if (($sent['move']['status'] ?? null) === 200) {
        expect($sent['propose']['outcome'])->toBe('visit_changed')
            ->and($visit->scheduled_date->toDateString())->toBe($shared)
            ->and($this->scene->booked())->toBe([$shared => 1]);
    } else {
        expect($sent['propose'])->toBe(['outcome' => 'ok'])
            ->and($visit->scheduled_date->toDateString())->toBe($visitDay)
            ->and($this->scene->booked())->toBe([$visitDay => 1, $shared => 1, $other => 1]);
    }
});

it('lets exactly one of the pro\'s move inside the window and the customer\'s move win, and the other gets 409 visit_changed', function () {
    // #17. Both release the visit's old day, which only this visit books, so the loser waits on
    // that row and then finds nothing to give back. It must answer 409 visit_changed, not a 500.
    [$visitDay, $inside, $customerDay] = [($this->date)(5), ($this->date)(6), ($this->date)(9)];
    $scene = ProposalScene::make($visitDay, $inside);
    $visit = $scene->fresh()->load(['customer', 'pro']);

    $sent = RaceProcesses::startTogether([
        'pro' => [
            'race:request', 'POST', "/api/v1/visits/{$visit->id}/move",
            $visit->pro->createToken('race')->plainTextToken,
            (string) Str::uuid(),
            (string) json_encode(['option_id' => 'pd_'.$scene->days[$inside]->id, 'reason' => 'weather', 'note' => null]),
            '--hold-before-commit=2',
        ],
        'customer' => moveRequest($visit, $scene->days[$customerDay]->id),
    ], ['PATCHWELL_PRO_MOVE' => 'true']);

    $outcomes = collect($sent)->map(fn (array $answer) => $answer['status'] === 200 ? 'ok' : "{$answer['status']} {$answer['code']}")->all();
    expect(collect($outcomes)->sort()->values()->all())->toBe(['409 visit_changed', 'ok']);

    $winner = array_search('ok', $outcomes, true);
    $fresh = $scene->fresh();
    expect($fresh->version)->toBe(2)
        ->and($fresh->scheduled_date->toDateString())->toBe($winner === 'pro' ? $inside : $customerDay)
        ->and($fresh->last_move['by'] ?? null)->toBe($winner)
        ->and($scene->booked())->toBe([$winner === 'pro' ? $inside : $customerDay => 1])
        ->and(movedEvents())->toBe(1)
        ->and(IdempotencyKey::query()->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe($winner === 'pro' ? 1 : 0);
});
