<?php

use App\Features\SchedulingAssistant;
use App\Models\AnalyticsEvent;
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

it('seeds two customers and two pros for each brand', function () {
    expect(User::query()->orderBy('id')->get(['name', 'email', 'role', 'brand'])->toArray())->toBe([
        ['name' => 'Morgan', 'email' => 'morgan@patchwell.test', 'role' => 'customer', 'brand' => 'patchwell'],
        ['name' => 'Dana', 'email' => 'dana@patchwell.test', 'role' => 'pro', 'brand' => 'patchwell'],
        ['name' => 'Kai', 'email' => 'kai@patchwell.test', 'role' => 'pro', 'brand' => 'patchwell'],
        ['name' => 'Riley', 'email' => 'riley@patchwell.test', 'role' => 'customer', 'brand' => 'patchwell'],
        ['name' => 'Rowan', 'email' => 'rowan@quillmoor.test', 'role' => 'customer', 'brand' => 'quillmoor'],
        ['name' => 'Avery', 'email' => 'avery@quillmoor.test', 'role' => 'pro', 'brand' => 'quillmoor'],
        ['name' => 'Jules', 'email' => 'jules@quillmoor.test', 'role' => 'pro', 'brand' => 'quillmoor'],
        ['name' => 'Sasha', 'email' => 'sasha@quillmoor.test', 'role' => 'customer', 'brand' => 'quillmoor'],
    ]);

    // The second pro has only the past visit they took after a proposal expired (the history, #18).
    $spares = User::query()->whereIn('email', ['kai@patchwell.test', 'jules@quillmoor.test'])->pluck('id');
    expect(Visit::query()->whereIn('pro_id', $spares)->get()->map(fn (Visit $visit) => [$visit->status->value, $visit->scheduled_date->toDateString()])->all())
        ->toBe([['completed', '2026-12-03'], ['completed', '2026-12-03']]);
});

// The app's sign-in buttons come from each brand folder's demoPeople. Every one of them must be a
// seeded person of that brand with that role, or its button answers 404.
it('seeds every sample person each app brand folder offers at sign-in', function () {
    $folders = glob(base_path('../mobile/brands/*/brand.json')) ?: [];
    expect($folders)->not->toBeEmpty();

    foreach ($folders as $file) {
        $brand = basename(dirname($file));
        $config = json_decode((string) file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
        foreach ($config['demoPeople'] as $person) {
            expect(User::query()->where('brand', $brand)->where('email', $person['email'])->first(['name', 'role'])?->toArray())
                ->toBe(['name' => $person['name'], 'role' => $person['role']], "{$brand}: {$person['email']}");
        }
    }
});

// Criterion 5: the seeder only picks pros of the visit's brand.
it('pairs every seeded visit, proposal and held day within one brand', function () {
    $visits = Visit::query()->with(['customer', 'pro'])->get();

    // A visit whose customer asked for another pro, and that nobody took, has no pro (row 7, and one
    // in the history).
    expect($visits)->toHaveCount(40)
        ->and($visits->every(fn (Visit $visit) => $visit->customer->brand === $visit->brand && ($visit->pro_id === null || $visit->pro?->brand === $visit->brand)))->toBeTrue()
        ->and($visits->whereNull('pro_id')->count())->toBe(4)
        ->and($visits->countBy('brand')->sortKeys()->all())->toBe(['patchwell' => 20, 'quillmoor' => 20]);

    $proposals = RescheduleProposal::query()->with(['visit', 'pro', 'options.proDay'])->get();
    expect($proposals->every(fn (RescheduleProposal $proposal) => $proposal->pro->brand === $proposal->visit->brand
        && in_array($proposal->visit->pro_id, [$proposal->pro_id, null], true)
        && $proposal->options->every(fn ($option) => $option->proDay->pro_id === $proposal->pro_id)))->toBeTrue();
});

it('lets each brand\'s people sign in only with their own brand', function (string $email, string $brand, int $status) {
    $this->postJson('/api/v1/auth/token', ['email' => $email, 'brand' => $brand])->assertStatus($status);
})->with([
    'Patchwell customer' => ['morgan@patchwell.test', 'patchwell', 201],
    'Quillmoor customer' => ['rowan@quillmoor.test', 'quillmoor', 201],
    'Quillmoor pro on a Patchwell build' => ['avery@quillmoor.test', 'patchwell', 404],
    'Patchwell pro on a Quillmoor build' => ['dana@patchwell.test', 'quillmoor', 404],
]);

it('seeds Morgan\'s visits in rows 1, 2, 5, 7, 11, 12 and 13, dated from today', function () {
    $morgan = User::query()->where('email', 'morgan@patchwell.test')->sole();
    Sanctum::actingAs($morgan);

    $visits = collect($this->getJson('/api/v1/visits')->assertOk()->json('data'))
        ->map(fn (array $visit) => [
            $visit['scheduled_date']['date'],
            $visit['window']['start'].'..'.$visit['window']['end'],
            $visit['status'],
            $visit['notice']['code'] ?? null,
            array_column($visit['blocked_actions'], 'code'),
            $visit['pro']['name'] ?? null,
        ])
        ->all();

    expect($visits)->toBe([
        ['2026-12-18', '2026-12-18..2026-12-18', 'scheduled', null, ['past_cutoff'], 'Dana'],
        ['2026-12-21', '2026-12-21..2026-12-21', 'needs_pro', 'looking_for_pro', ['looking_for_pro'], null],
        ['2026-12-22', '2026-12-22..2026-12-22', 'scheduled', 'answer_needed', ['proposal_open'], 'Dana'],
        ['2026-12-23', '2026-12-23..2026-12-24', 'scheduled', null, [], 'Dana'],
        // Row 11. Its row-9 notice waits for Dana's pro-move, off as shipped (#17).
        ['2026-12-27', '2026-12-27..2026-12-29', 'scheduled', null, [], 'Dana'],
        ['2026-12-14', '2026-12-14..2026-12-14', 'scheduled', 'date_passed', [], 'Dana'],
        ['2026-12-11', '2026-12-11..2026-12-11', 'cancelled', 'cancelled', [], 'Dana'],
        ['2026-12-07', '2026-12-07..2026-12-07', 'completed', 'completed', [], 'Dana'],
    ]);
});

it('puts Morgan\'s property in America/Mexico_City', function () {
    expect(Visit::query()->with('property')->get()->pluck('property.timezone')->unique()->values()->all())->toBe(['America/Mexico_City']);
});

it('seeds one open proposal from Dana, made by the propose Action, with its two days held (row 5)', function () {
    $proposal = RescheduleProposal::query()->with(['visit', 'options.proDay'])->where('status', 'pending')
        ->where('pro_id', User::query()->where('email', 'dana@patchwell.test')->value('id'))->sole();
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

    // Dana's days count her scheduled visits and the two held offers, and one day is full. The
    // withdrawn offers of row 11 hold nothing.
    expect(ProDay::query()->where('pro_id', $dana->id)->where('booked', '>', 0)->orderBy('date')->pluck('booked', 'date')->mapWithKeys(fn ($booked, $date) => [substr($date, 0, 10) => $booked])->all())
        ->toBe(['2026-12-18' => 1, '2026-12-22' => 1, '2026-12-23' => 1, '2026-12-24' => 1, '2026-12-25' => 1, '2026-12-26' => 3, '2026-12-27' => 1]);

    // Made today; the history's proposals are backdated.
    expect(DB::table('analytics_events')->where('name', 'Reschedule Proposed')->where('occurred_at', now())->orderBy('brand')->pluck('brand')->all())
        ->toBe(['patchwell', 'quillmoor']);
});

it('gives Morgan the scheduling assistant, and nobody else in either brand, while its switch stays off', function () {
    $people = User::query()->orderBy('id')->get()->keyBy('name');
    $active = fn () => $people->map(fn (User $user) => Feature::for($user)->active(SchedulingAssistant::class))->all();
    Feature::flushCache(); // the seeder ran in this process; a new request starts with Pennant's memory empty

    expect($active())->toBe(['Morgan' => false, 'Dana' => false, 'Kai' => false, 'Riley' => false, 'Rowan' => false, 'Avery' => false, 'Jules' => false, 'Sasha' => false]); // the switch is off by default

    config(['patchwell.flags.scheduling_assistant' => true]);
    Feature::flushCache(); // a new request starts with Pennant's memory empty

    expect($active())->toBe(['Morgan' => true, 'Dana' => false, 'Kai' => false, 'Riley' => false, 'Rowan' => false, 'Avery' => false, 'Jules' => false, 'Sasha' => false]);

    // With the switch on, Morgan can write to the assistant about the visit in row 1.
    Sanctum::actingAs($people['Morgan']);
    $row1 = collect($this->getJson('/api/v1/visits')->assertOk()->json('data'))->firstWhere('scheduled_date.date', '2026-12-23');
    expect($row1['allowed_actions'])->toBe(['change_date', 'message_assistant', 'request_person']);
});

// #15 in each brand (#14): the customer's list holds only their brand's pro's days, one of them full.
it('seeds one of the pro\'s days full, so the customer\'s list of days to move to skips it (row 1)', function (string $customer, string $pro) {
    $worker = User::query()->where('email', $pro)->sole();
    $full = ProDay::query()->where('pro_id', $worker->id)->where('date', '2026-12-26')->sole();
    expect($full->booked)->toBe($full->capacity);

    $person = User::query()->where('email', $customer)->sole();
    Sanctum::actingAs($person);
    $rowOne = Visit::query()->where('customer_id', $person->id)->where('scheduled_date', '2026-12-23')->sole();
    $options = $this->getJson("/api/v1/visits/{$rowOne->id}/move-options")->assertOk()->json('data');

    expect(array_column($options, 'date'))->toBe([
        '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25',
        '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    ]);
    $ids = array_map(fn (string $id) => substr($id, strlen(ProDay::PREFIX)), array_column($options, 'id'));
    expect(ProDay::query()->whereIn('id', $ids)->distinct()->pluck('pro_id')->all())->toBe([$worker->id]);
})->with([
    'Patchwell' => ['morgan@patchwell.test', 'dana@patchwell.test'],
    'Quillmoor' => ['rowan@quillmoor.test', 'avery@quillmoor.test'],
]);

// #18 in each brand: the full day holds real visits, of the brand's second customer, so the daily
// check of `booked` is clean on the seed.
it('fills the pro\'s day in nine days with three visits of the second customer', function (string $customer, string $pro) {
    $worker = User::query()->where('email', $pro)->sole();
    $second = User::query()->where('email', $customer)->sole();
    $full = ProDay::query()->where('pro_id', $worker->id)->where('date', '2026-12-26')->sole();

    $visits = Visit::query()->with('property')->where('pro_id', $worker->id)->where('scheduled_date', '2026-12-26')->get();
    expect($full->booked)->toBe(3)
        ->and($full->capacity)->toBe(3)
        ->and($visits)->toHaveCount(3)
        ->and($visits->every(fn (Visit $visit) => $visit->customer_id === $second->id
            && $visit->status->value === 'scheduled'
            && $visit->property->customer_id === $second->id
            && $visit->property->timezone === 'America/Mexico_City'))->toBeTrue()
        // The second customer's other visits are all past: the metric's history.
        ->and(Visit::query()->where('customer_id', $second->id)->where('status', 'scheduled')->count())->toBe(3);
})->with([
    'Patchwell' => ['riley@patchwell.test', 'dana@patchwell.test'],
    'Quillmoor' => ['sasha@quillmoor.test', 'avery@quillmoor.test'],
]);

// #18 in each brand: the second customer's past visits and their backdated events, for the
// metric and the guardrail (tests/Race/HandshakeMetricTest.php runs them on PostgreSQL).
it('seeds the metric\'s history for the second customer', function (string $customer, string $brand, string $pro, string $spare) {
    $second = User::query()->where('email', $customer)->sole();
    [$worker, $other] = [User::query()->where('name', $pro)->sole(), User::query()->where('name', $spare)->sole()];
    $past = Visit::query()->with('pro')->where('customer_id', $second->id)->where('status', '!=', 'scheduled')->orderBy('original_date')->get();
    $events = AnalyticsEvent::query()->whereIn('properties->visit_id', $past->modelKeys())->orderBy('occurred_at')->orderBy('id')->get();

    expect($past->map(fn (Visit $visit) => [
        $visit->original_date->toDateString(),
        $visit->scheduled_date->toDateString(),
        $visit->status->value,
        $visit->pro?->name,
        $events->where('properties.visit_id', $visit->id)->pluck('name')->values()->all(),
    ])->all())->toBe([
        ['2026-11-17', '2026-11-17', 'completed', $pro, ['Reschedule Proposed', 'Reschedule Withdrawn', 'Visit Completed']],
        ['2026-11-19', '2026-11-28', 'completed', $pro, ['Reschedule Proposed', 'Reschedule Accepted', 'Visit Moved', 'Visit Completed']],
        ['2026-11-22', '2026-11-29', 'completed', $pro, ['Reschedule Proposed', 'Reschedule Accepted', 'Visit Moved', 'Visit Completed']],
        ['2026-11-27', '2026-11-28', 'completed', $pro, ['Visit Moved', 'Visit Completed']],
        ['2026-11-28', '2026-11-30', 'completed', $pro, ['Visit Moved', 'Reschedule Proposed', 'Reschedule Accepted', 'Visit Moved', 'Visit Completed']],
        ['2026-12-03', '2026-12-03', 'completed', $spare, ['Reschedule Proposed', 'Reschedule Expired', 'Visit Assigned', 'Visit Completed']],
        ['2026-12-05', '2026-12-05', 'cancelled', null, ['Reschedule Proposed', 'Reschedule Declined']],
        ['2026-12-10', '2026-12-11', 'cancelled', $pro, ['Visit Moved']],
        ['2026-12-14', '2026-12-15', 'completed', $pro, ['Visit Moved', 'Visit Completed']],
    ]);

    // Each event as section 12 of the design lists it, in the past, with the brand of the visit,
    // by whoever acted: nobody for an expiry.
    $properties = [
        'Reschedule Proposed' => ['visit_id', 'original_date', 'reason', 'options_count', 'hours_to_visit'],
        'Reschedule Accepted' => ['visit_id', 'new_date', 'minutes_to_answer', 'via'],
        'Reschedule Declined' => ['visit_id', 'minutes_open'],
        'Reschedule Expired' => ['visit_id', 'minutes_open'],
        'Reschedule Withdrawn' => ['visit_id', 'minutes_open'],
        'Visit Moved' => ['visit_id', 'original_date', 'from', 'to', 'initiated_by', 'inside_window', 'reason', 'via'],
        'Visit Assigned' => ['visit_id', 'original_date'],
        'Visit Completed' => ['visit_id', 'original_date', 'completed_date'],
    ];
    $actor = fn (AnalyticsEvent $event) => match (true) {
        $event->name === 'Reschedule Expired' => null,
        $event->name === 'Visit Assigned' => $other->id,
        $event->name === 'Visit Completed' => $past->find($event->properties['visit_id'])?->pro_id, // who did it
        in_array($event->name, ['Reschedule Proposed', 'Reschedule Withdrawn'], true)
            || ($event->name === 'Visit Moved' && $event->properties['initiated_by'] === 'pro') => $worker->id,
        default => $second->id,
    };
    expect($events)->toHaveCount(27)
        ->and($events->every(fn ($event) => array_keys($event->properties) === $properties[$event->name]
            && $event->brand === $brand
            && $event->user_id === $actor($event)
            && $event->occurred_at->isPast()))->toBeTrue()
        // The pro moves inside the window; every date the customer picked was outside it.
        ->and($events->where('name', 'Visit Moved')->every(fn ($event) => $event->properties['inside_window'] === ($event->properties['initiated_by'] === 'pro')))->toBeTrue()
        ->and($events->firstWhere('name', 'Reschedule Expired')?->properties['minutes_open'])->toBe(1440);

    // In the app, each past visit reads as completed or cancelled, with nothing left to do, to the
    // customer and to the pro who took one.
    foreach ([$second, $other] as $person) {
        Sanctum::actingAs($person);
        $listed = collect($this->getJson('/api/v1/visits')->assertOk()->json('data'))->whereIn('id', $past->modelKeys());
        expect($listed)->toHaveCount($person->is($second) ? 9 : 1)
            ->and($listed->every(fn (array $visit) => in_array($visit['notice']['code'], ['completed', 'cancelled'], true)
                && $visit['allowed_actions'] === [] && $visit['blocked_actions'] === []))->toBeTrue();
    }
})->with([
    'Patchwell' => ['riley@patchwell.test', 'patchwell', 'Dana', 'Kai'],
    'Quillmoor' => ['sasha@quillmoor.test', 'quillmoor', 'Avery', 'Jules'],
]);

it('seeds every booked counter to match its visits and held offers', function () {
    $this->artisan('patchwell:check-booked')
        ->expectsOutput('All 56 pro days match their scheduled visits and held offers.')
        ->assertSuccessful();
});

// #17 in each brand: row 11, a visit in ten days with a window of three, where the pro already
// offered dates twice and withdrew both.
it('seeds a visit where the pro used both proposals, holding no day (row 11)', function (string $pro) {
    $worker = User::query()->where('email', $pro)->sole();
    $visit = Visit::query()->with('proposals.options.proDay')->where('pro_id', $worker->id)->where('scheduled_date', '2026-12-27')->sole();

    expect($visit->window_start->toDateString().'..'.$visit->window_end->toDateString())->toBe('2026-12-27..2026-12-29')
        ->and($visit->original_date->toDateString())->toBe('2026-12-27')
        ->and($visit->pro_tried_at?->toIso8601ZuluString())->toBe('2026-12-15T18:00:00Z')
        // Opened and withdrawn twice, each a change to the visit.
        ->and($visit->version)->toBe(5)
        ->and($visit->proposals->map(fn (RescheduleProposal $proposal) => [
            $proposal->status->value,
            $proposal->pro_id,
            $proposal->created_at->toIso8601ZuluString(),
            $proposal->closed_at?->toIso8601ZuluString(),
            $proposal->options->map(fn ($option) => $option->proDay->date->toDateString())->sort()->values()->all(),
        ])->sortBy(2)->values()->all())->toBe([
            ['withdrawn', $worker->id, '2026-12-15T18:00:00Z', '2026-12-15T20:00:00Z', ['2026-12-30', '2026-12-31']],
            ['withdrawn', $worker->id, '2026-12-16T18:00:00Z', '2026-12-16T19:00:00Z', ['2026-12-31']],
        ]);

    // The offered days were given back: only the visit itself counts on its day.
    expect(ProDay::query()->where('pro_id', $worker->id)->whereIn('date', ['2026-12-27', '2026-12-30', '2026-12-31'])->orderBy('date')->pluck('booked')->all())
        ->toBe([1, 0, 0]);
})->with(['dana@patchwell.test', 'avery@quillmoor.test']);

// #71 in each brand: row 7, a visit in four days whose customer asked for another pro yesterday.
it('seeds a visit already looking for another pro, off the first pro\'s list, that the other pro can take (row 7)', function (string $customer, string $pro, string $spare) {
    $person = User::query()->where('email', $customer)->sole();
    $worker = User::query()->where('email', $pro)->sole();
    $visit = Visit::query()->with('proposals.options')->where('customer_id', $person->id)->where('status', 'needs_pro')->sole();

    expect($visit->pro_id)->toBeNull()
        ->and($visit->scheduled_date->toDateString())->toBe('2026-12-21')
        ->and($visit->original_date->toDateString())->toBe('2026-12-21')
        ->and($visit->last_move)->toBeNull()
        ->and($visit->pro_tried_at?->toIso8601ZuluString())->toBe('2026-12-16T18:00:00Z')
        // Offered and declined, each a change to the visit.
        ->and($visit->version)->toBe(3)
        ->and($visit->proposals)->toHaveCount(1)
        ->and($visit->proposals->sole()->status->value)->toBe('declined')
        ->and($visit->proposals->sole()->pro_id)->toBe($worker->id)
        ->and($visit->proposals->sole()->closed_at?->toIso8601ZuluString())->toBe('2026-12-16T19:00:00Z')
        ->and($visit->proposals->sole()->options)->toHaveCount(2)
        // It holds no day of the pro who left it, and neither side has news of it from today.
        ->and(ProDay::query()->where('pro_id', $worker->id)->where('date', '2026-12-21')->sole()->booked)->toBe(0)
        ->and(DB::table('notifications')->where('data', 'like', "%{$visit->id}%")->count())->toBe(0)
        // The metric reads the history only.
        ->and(AnalyticsEvent::query()->where('properties->visit_id', $visit->id)->count())->toBe(0);

    Sanctum::actingAs($worker);
    expect(array_column($this->getJson('/api/v1/visits')->assertOk()->json('data'), 'id'))->not->toContain($visit->id);

    config(['patchwell.flags.proposal_expiry' => true]);
    $this->artisan('patchwell:assign-pro', ['visit' => $visit->id])->assertSuccessful();
    expect($visit->fresh()?->pro?->email)->toBe($spare);
})->with([
    'Patchwell' => ['morgan@patchwell.test', 'dana@patchwell.test', 'kai@patchwell.test'],
    'Quillmoor' => ['rowan@quillmoor.test', 'avery@quillmoor.test', 'jules@quillmoor.test'],
]);

it('seeds with pro-move off, and the pro sees row 11 once it is on', function (string $pro) {
    // Seeded in beforeEach with the switch off, as phpunit.xml pins it. It ships on (config and
    // .env.example); the seed must work both ways, since the seed's Actions never check it.
    expect(config('patchwell.flags.pro_move'))->toBeFalse();

    $worker = User::query()->where('email', $pro)->sole();
    $visit = Visit::query()->where('pro_id', $worker->id)->where('scheduled_date', '2026-12-27')->sole();
    Sanctum::actingAs($worker);

    $this->getJson("/api/v1/visits/{$visit->id}")->assertOk()
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.allowed_actions', [])
        ->assertJsonPath('data.blocked_actions', []);

    config(['patchwell.flags.pro_move' => true]);
    Feature::flushCache(); // a new request starts with Pennant's memory empty

    $this->getJson("/api/v1/visits/{$visit->id}")->assertOk()
        // Row 11 is also row 9: the pro withdrew the second offer and kept the date.
        ->assertJsonPath('data.notice.code', 'pro_kept_date')
        ->assertJsonPath('data.allowed_actions', ['move_inside_window'])
        ->assertJsonPath('data.blocked_actions.0.action', 'propose_dates')
        ->assertJsonPath('data.blocked_actions.0.code', 'proposal_limit_reached');

    // Only the days inside the window, which the pro published and has room on.
    expect(array_column($this->getJson("/api/v1/visits/{$visit->id}/move-options")->assertOk()->json('data'), 'date'))
        ->toBe(['2026-12-28', '2026-12-29']);
})->with(['dana@patchwell.test', 'avery@quillmoor.test']);
