<?php

use App\Enums\DraftStatus;
use App\Models\ChangeDraft;
use App\Models\IdempotencyKey;
use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;
use Tests\Support\RaceDatabase;
use Tests\Support\RaceProcesses;

// Criterion 7 of #16 and "Two people acting at once" in docs/system-design.md, section 6, on
// PostgreSQL: the pro offers other dates while the customer confirms the assistant's draft on the
// same visit. The confirm is a real HTTP request through the whole kernel (`race:request`), the
// proposal the Action #17 puts behind an endpoint (`race:propose`), each in a process of its own
// and each holding its transaction open for two seconds before committing. They share no day, so
// only the visit's version can stop the loser.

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

/** @return list<string> race:request arguments for the customer's confirm of the draft */
function confirmRequest(ProposalScene $scene, ChangeDraft $draft): array
{
    return [
        'race:request', 'POST', "/api/v1/change-drafts/{$draft->id}/confirm",
        $scene->customer->createToken('race')->plainTextToken,
        (string) Str::uuid(),
        '[]',
        '--hold-before-commit=2',
    ];
}

function draftRaceEvents(string $name): int
{
    return DB::table('analytics_events')->where('name', $name)->count();
}

it('lets exactly one of the confirm of a draft and the pro\'s proposal win on the same visit', function (string $pause, string $expectedWinner) {
    // The draft moves the visit to the day in nine days; the pro offers the days in seven and
    // eight. Without a pause the proposal raises the version first; with the proposal paused for a
    // second after its read, the confirm does.
    [$visitDay, $moveTo, $offered] = [($this->date)(5), ($this->date)(9), [($this->date)(7), ($this->date)(8)]];
    $draft = AssistantScene::draft($this->scene, $moveTo);

    $sent = RaceProcesses::startTogether([
        'confirm' => confirmRequest($this->scene, $draft),
        'propose' => ['race:propose', $this->scene->visit->id, ...array_map(fn (string $date) => $this->scene->days[$date]->id, $offered), "--pause-after-read={$pause}", '--hold-before-commit=2'],
    ]);

    $visit = $this->scene->fresh();
    expect($visit->version)->toBe(2);

    if ($expectedWinner === 'confirm') {
        expect($sent['confirm']['status'])->toBe(200)
            ->and($sent['propose'])->toBe(['outcome' => 'visit_changed', 'stopped_by' => 'version_guard'])
            ->and($visit->scheduled_date->toDateString())->toBe($moveTo)
            ->and(RescheduleProposal::query()->count())->toBe(0)
            ->and($this->scene->booked())->toBe([$moveTo => 1])
            ->and($draft->fresh()->status)->toBe(DraftStatus::Confirmed)
            ->and(draftRaceEvents('Visit Moved'))->toBe(1)
            ->and(draftRaceEvents('Change Draft Confirmed'))->toBe(1)
            ->and(draftRaceEvents('Reschedule Proposed'))->toBe(0)
            ->and(IdempotencyKey::query()->count())->toBe(1);
    } else {
        // The confirm read the visit before the proposal committed, so only the version stopped it.
        expect($sent['confirm']['status'].' '.$sent['confirm']['code'])->toBe('409 visit_changed')
            ->and($sent['confirm']['rolled_back_at'])->not->toBeNull()
            ->and($sent['propose'])->toBe(['outcome' => 'ok'])
            ->and($visit->scheduled_date->toDateString())->toBe($visitDay)
            ->and($visit->last_move)->toBeNull()
            ->and(RescheduleProposal::query()->sole()->status->value)->toBe('pending')
            ->and($this->scene->booked())->toBe([$visitDay => 1, $offered[0] => 1, $offered[1] => 1])
            ->and($draft->fresh()->status)->toBe(DraftStatus::Pending)
            ->and(draftRaceEvents('Visit Moved'))->toBe(0)
            ->and(draftRaceEvents('Change Draft Confirmed'))->toBe(0)
            ->and(draftRaceEvents('Reschedule Proposed'))->toBe(1)
            ->and(IdempotencyKey::query()->count())->toBe(0);
    }
})->with([
    'the proposal raises the version first' => ['0', 'propose'],
    'the confirm raises the version first' => ['1', 'confirm'],
]);
