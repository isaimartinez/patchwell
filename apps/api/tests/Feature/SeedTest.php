<?php

use App\Models\User;
use App\Models\Visit;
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

it('seeds Morgan\'s visits with Dana in rows 1, 2, 12 and 13, dated from today', function () {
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
        ['2026-12-07', '2026-12-07..2026-12-07', 'completed', 'completed', [], 'Dana'],
        ['2026-12-11', '2026-12-11..2026-12-11', 'cancelled', 'cancelled', [], 'Dana'],
        ['2026-12-14', '2026-12-14..2026-12-14', 'scheduled', 'date_passed', ['date_passed'], 'Dana'],
        ['2026-12-18', '2026-12-18..2026-12-18', 'scheduled', null, ['past_cutoff'], 'Dana'],
        ['2026-12-23', '2026-12-23..2026-12-24', 'scheduled', null, [], 'Dana'],
    ]);
});

it('puts Morgan\'s property in America/Mexico_City', function () {
    expect(Visit::query()->with('property')->get()->pluck('property.timezone')->unique()->all())->toBe(['America/Mexico_City']);
});
