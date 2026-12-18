<?php

use App\Features\SchedulingAssistant;
use App\Models\ProDay;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Support\Facades\DB;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;

// The demo data of `php artisan migrate:fresh --seed`, with dates counted from today.
// 18:00 UTC is 12:00 on Thursday, December 17 in Mexico City.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->seed();
});

it('seeds a customer and two pros, all on the Patchwell brand', function () {
    expect(User::query()->orderBy('id')->get(['name', 'email', 'role', 'brand'])->toArray())->toBe([
        ['name' => 'Morgan', 'email' => 'morgan@patchwell.test', 'role' => 'customer', 'brand' => 'patchwell'],
        ['name' => 'Dana', 'email' => 'dana@patchwell.test', 'role' => 'pro', 'brand' => 'patchwell'],
        ['name' => 'Kai', 'email' => 'kai@patchwell.test', 'role' => 'pro', 'brand' => 'patchwell'],
    ]);

    $kai = User::query()->where('email', 'kai@patchwell.test')->sole();
    expect(Visit::query()->where('pro_id', $kai->id)->count())->toBe(0);
});

it('seeds Morgan\'s visits with Dana in rows 1, 2, 5, 12 and 13, dated from today', function () {
    $morgan = User::query()->where('email', 'morgan@patchwell.test')->sole();
    Sanctum::actingAs($morgan);

    $visits = collect($this->getJson('/api/v1/visits')->assertOk()->json('data'))
        ->map(fn (array $visit) => [
            $visit['scheduled_date']['date'],
            $visit['window']['start'].'..'.$visit['window']['end'],
            $visit['status'],
            $visit['notice']['code'] ?? null,
            array_column($visit['blocked_actions'], 'code'),
            $visit['pro']['name'],
        ])
        ->all();

    expect($visits)->toBe([
        ['2026-12-18', '2026-12-18..2026-12-18', 'scheduled', null, ['past_cutoff'], 'Dana'],
        ['2026-12-22', '2026-12-22..2026-12-22', 'scheduled', 'answer_needed', ['proposal_open'], 'Dana'],
        ['2026-12-23', '2026-12-23..2026-12-24', 'scheduled', null, [], 'Dana'],
        ['2026-12-14', '2026-12-14..2026-12-14', 'scheduled', 'date_passed', [], 'Dana'],
        ['2026-12-11', '2026-12-11..2026-12-11', 'cancelled', 'cancelled', [], 'Dana'],
        ['2026-12-07', '2026-12-07..2026-12-07', 'completed', 'completed', [], 'Dana'],
    ]);
});

it('puts Morgan\'s property in America/Mexico_City', function () {
    expect(Visit::query()->with('property')->get()->pluck('property.timezone')->unique()->all())->toBe(['America/Mexico_City']);
});

it('seeds one open proposal from Dana, made by the propose Action, with its two days held (row 5)', function () {
    $proposal = RescheduleProposal::query()->with(['visit', 'options.proDay'])->sole();
    $dana = User::query()->where('email', 'dana@patchwell.test')->sole();

    expect($proposal->status->value)->toBe('pending')
        ->and($proposal->pro_id)->toBe($dana->id)
        ->and($proposal->reason->value)->toBe('equipment')
        ->and($proposal->note)->toBe('My mower is in the shop for a few days.')
        ->and($proposal->visit->scheduled_date->toDateString())->toBe('2026-12-22')
        ->and($proposal->visit->version)->toBe(2)
        ->and($proposal->expires_at->toIso8601ZuluString())->toBe('2026-12-18T18:00:00Z')
        ->and($proposal->options->map(fn ($option) => $option->proDay->date->toDateString())->sort()->values()->all())
        ->toBe(['2026-12-24', '2026-12-25']);

    // Dana's days count her scheduled visits and the two held offers, and one day is full.
    expect(ProDay::query()->where('pro_id', $dana->id)->where('booked', '>', 0)->orderBy('date')->pluck('booked', 'date')->mapWithKeys(fn ($booked, $date) => [substr($date, 0, 10) => $booked])->all())
        ->toBe(['2026-12-18' => 1, '2026-12-22' => 1, '2026-12-23' => 1, '2026-12-24' => 1, '2026-12-25' => 1, '2026-12-26' => 3]);

    expect(DB::table('analytics_events')->where('name', 'Reschedule Proposed')->count())->toBe(1);
});

it('gives Morgan the scheduling assistant, and nobody else, while its switch stays off', function () {
    $people = User::query()->orderBy('id')->get()->keyBy('name');
    $active = fn () => $people->map(fn (User $user) => Feature::for($user)->active(SchedulingAssistant::class))->all();
    Feature::flushCache(); // the seeder ran in this process; a new request starts with Pennant's memory empty

    expect($active())->toBe(['Morgan' => false, 'Dana' => false, 'Kai' => false]); // the switch is off by default

    config(['patchwell.flags.scheduling_assistant' => true]);
    Feature::flushCache(); // a new request starts with Pennant's memory empty

    expect($active())->toBe(['Morgan' => true, 'Dana' => false, 'Kai' => false]);

    // With the switch on, Morgan can write to the assistant about the visit in row 1.
    Sanctum::actingAs($people['Morgan']);
    $row1 = collect($this->getJson('/api/v1/visits')->assertOk()->json('data'))->firstWhere('scheduled_date.date', '2026-12-23');
    expect($row1['allowed_actions'])->toBe(['change_date', 'message_assistant', 'request_person']);
});

it('seeds one of Dana\'s days full, so Morgan\'s list of days to move to skips it (row 1)', function () {
    $dana = User::query()->where('email', 'dana@patchwell.test')->sole();
    $full = ProDay::query()->where('pro_id', $dana->id)->where('date', '2026-12-26')->sole();
    expect($full->booked)->toBe($full->capacity);

    Sanctum::actingAs(User::query()->where('email', 'morgan@patchwell.test')->sole());
    $rowOne = Visit::query()->where('scheduled_date', '2026-12-23')->sole();

    expect(array_column($this->getJson("/api/v1/visits/{$rowOne->id}/move-options")->assertOk()->json('data'), 'date'))->toBe([
        '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25',
        '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    ]);
});
