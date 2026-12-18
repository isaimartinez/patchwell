<?php

use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Laravel\Sanctum\Sanctum;

// Rows 1, 2, 12 and 13 of the table in docs/system-design.md, section 4. The property is in
// America/Mexico_City (UTC-6), so a wrong zone moves every boundary by six hours.

beforeEach(function () {
    $this->morgan = User::factory()->create(['name' => 'Morgan']);
    $this->dana = User::factory()->pro()->create(['name' => 'Dana']);
    $this->property = Property::factory()->for($this->morgan, 'customer')->create(['timezone' => 'America/Mexico_City']);
    $this->visit = fn (string $date, array $attributes = []) => Visit::factory()
        ->for($this->morgan, 'customer')->for($this->dana, 'pro')->for($this->property)
        ->on($date)->create($attributes);
});

it('shows the customer a scheduled visit with labels written by the server (row 1)', function () {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = ($this->visit)('2026-12-24', ['window_end' => '2026-12-25']);
    Sanctum::actingAs($this->morgan);

    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertOk()
        ->assertExactJson(['data' => [
            'id' => $visit->id,
            'status' => 'scheduled',
            'status_label' => 'Confirmed',
            'service' => 'Lawn mowing',
            'scheduled_date' => ['date' => '2026-12-24', 'label' => 'Thursday, December 24'],
            'window' => ['start' => '2026-12-24', 'end' => '2026-12-25', 'label' => 'Dec 24 to 25'],
            'pro' => ['name' => 'Dana', 'first_name' => 'Dana'],
            'notice' => null,
            'last_move' => null,
            'proposal' => null,
            'allowed_actions' => ['change_date', 'request_person'],
            'blocked_actions' => [],
        ]]);
});

it('shows the pro the same visit with the customer\'s name and no actions yet (row 1)', function () {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = ($this->visit)('2026-12-24');
    Sanctum::actingAs($this->dana);

    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertOk()
        ->assertJsonPath('data.customer', ['name' => 'Morgan', 'first_name' => 'Morgan'])
        ->assertJsonMissingPath('data.pro')
        ->assertJsonPath('data.allowed_actions', [])
        ->assertJsonPath('data.blocked_actions', []);
});

it('writes the window label for one day and across months', function (string $start, string $end, string $label) {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = ($this->visit)($start, ['window_end' => $end]);
    Sanctum::actingAs($this->morgan);

    $this->getJson("/api/v1/visits/{$visit->id}")->assertJsonPath('data.window.label', $label);
})->with([
    'one day' => ['2026-12-24', '2026-12-24', 'Dec 24'],
    'across months' => ['2026-12-31', '2027-01-02', 'Dec 31 to Jan 2'],
]);

it('closes customer changes 48 hours before 10:00 on the visit day, in the property\'s zone (row 2)', function () {
    $visit = ($this->visit)('2026-12-24');
    Sanctum::actingAs($this->morgan);

    // 10:00 on Tuesday, December 22 in Mexico City is 16:00 UTC.
    $this->travelTo('2026-12-22 15:59:00');
    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person'])
        ->assertJsonPath('data.blocked_actions', []);

    $this->travelTo('2026-12-22 16:00:00');
    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.allowed_actions', ['request_person'])
        ->assertJsonPath('data.blocked_actions', [[
            'action' => 'change_date',
            'code' => 'past_cutoff',
            'label' => 'Changes closed on Tuesday, December 22 at 10:00 am, two days before the visit. A person can still help.',
        ]]);
});

it('keeps the pro\'s view of row 2 the same as row 1', function () {
    $this->travelTo('2026-12-23 12:00:00');
    $visit = ($this->visit)('2026-12-24');
    Sanctum::actingAs($this->dana);

    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.allowed_actions', [])
        ->assertJsonPath('data.blocked_actions', []);
});

it('tells the customer nobody came once the day is over in the property\'s zone (row 12)', function () {
    $visit = ($this->visit)('2026-12-14');
    Sanctum::actingAs($this->morgan);

    // Midnight between December 14 and 15 in Mexico City is 06:00 UTC.
    $this->travelTo('2026-12-15 05:59:00');
    $this->getJson("/api/v1/visits/{$visit->id}")->assertJsonPath('data.notice', null);

    $this->travelTo('2026-12-15 06:00:00');
    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.notice', ['code' => 'date_passed', 'label' => 'Nobody came on Monday, December 14'])
        // Only "Ask for a person". The notice says why, so "Change the date" is not shown at all.
        ->assertJsonPath('data.allowed_actions', ['request_person'])
        ->assertJsonPath('data.blocked_actions', []);
});

it('shows the pro a passed date read only (row 12)', function () {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = ($this->visit)('2026-12-14');
    Sanctum::actingAs($this->dana);

    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertJsonPath('data.notice', ['code' => 'date_passed', 'label' => 'Monday, December 14 passed and the visit was not marked as done'])
        ->assertJsonPath('data.allowed_actions', [])
        ->assertJsonPath('data.blocked_actions', []);
});

it('shows completed and cancelled visits read only to both sides (row 13)', function (string $status, array $notice) {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = ($this->visit)('2026-12-07', ['status' => $status, 'completed_at' => $status === 'completed' ? '2026-12-07 20:00:00' : null]);

    foreach ([$this->morgan, $this->dana] as $viewer) {
        Sanctum::actingAs($viewer);
        $this->getJson("/api/v1/visits/{$visit->id}")
            ->assertJsonPath('data.status', $status)
            ->assertJsonPath('data.notice', $notice)
            ->assertJsonPath('data.allowed_actions', [])
            ->assertJsonPath('data.blocked_actions', []);
    }
})->with([
    'completed' => ['completed', ['code' => 'completed', 'label' => 'Completed on Monday, December 7']],
    'cancelled' => ['cancelled', ['code' => 'cancelled', 'label' => 'This visit was cancelled']],
]);

it('labels the status in words, so the app writes none', function (string $status, string $label) {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = ($this->visit)('2026-12-23', ['status' => $status]);
    Sanctum::actingAs($this->morgan);

    $this->getJson("/api/v1/visits/{$visit->id}")
        ->assertJsonPath('data.status', $status)
        ->assertJsonPath('data.status_label', $label);
    $this->getJson('/api/v1/visits')
        ->assertJsonPath('data.0.status_label', $label);
})->with([
    'scheduled' => ['scheduled', 'Confirmed'],
    'needs_pro' => ['needs_pro', 'Looking for a pro'],
    'completed' => ['completed', 'Completed'],
    'cancelled' => ['cancelled', 'Cancelled'],
]);
