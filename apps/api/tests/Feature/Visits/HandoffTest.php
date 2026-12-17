<?php

use App\Actions\RequestPerson;
use App\Analytics\Analytics;
use App\Enums\HandoffReason;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->ask = fn (Visit $visit, array $body = ['reason' => 'asked_for_person']) => $this->postJson(
        "/api/v1/visits/{$visit->id}/handoff", $body, ['Idempotency-Key' => (string) Str::uuid()],
    );
});

it('records that the customer asked for a person', function () {
    $visit = Visit::factory()->on('2026-12-24')->create();
    Sanctum::actingAs($visit->customer);

    $response = ($this->ask)($visit, ['reason' => 'no_date_fits'])
        ->assertCreated()
        ->assertJsonPath('data.visit_id', $visit->id)
        ->assertJsonPath('data.reason', 'no_date_fits')
        ->assertJsonPath('data.created_at', '2026-12-17T18:00:00Z');

    $this->assertDatabaseHas('handoffs', [
        'id' => $response->json('data.id'),
        'visit_id' => $visit->id,
        'user_id' => $visit->customer_id,
        'reason' => 'no_date_fits',
        'via' => 'buttons',
    ]);
});

it('writes the Person Requested event with the acting user\'s brand', function () {
    $customer = User::factory()->create(['brand' => 'test_brand']);
    $visit = Visit::factory()->for($customer, 'customer')->on('2026-12-24')->create();
    Sanctum::actingAs($customer);

    ($this->ask)($visit)->assertCreated();

    $event = DB::table('analytics_events')->sole();
    expect($event->name)->toBe('Person Requested')
        ->and($event->user_id)->toBe($customer->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe(['visit_id' => $visit->id, 'reason' => 'asked_for_person', 'via' => 'buttons'])
        ->and($event->occurred_at)->toStartWith('2026-12-17 18:00:00');
});

it('lets the customer ask for a person when nobody came (row 12)', function () {
    $visit = Visit::factory()->on('2026-12-14')->create();
    Sanctum::actingAs($visit->customer);

    ($this->ask)($visit)->assertCreated();
});

it('refuses a reason outside the fixed list', function (array $body) {
    $visit = Visit::factory()->on('2026-12-24')->create();
    Sanctum::actingAs($visit->customer);

    ($this->ask)($visit, $body)->assertUnprocessable()->assertJson(['code' => 'validation_failed'])->assertJsonValidationErrors('reason');

    $this->assertDatabaseCount('handoffs', 0);
    $this->assertDatabaseCount('analytics_events', 0);
})->with([
    'unknown' => [['reason' => 'bored']],
    'missing' => [[]],
]);

it('answers 409 visit_not_movable with the visit when it is final (row 13)', function (string $status) {
    $visit = Visit::factory()->on('2026-12-07')->create(['status' => $status]);
    Sanctum::actingAs($visit->customer);

    ($this->ask)($visit)
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'visit_not_movable'])
        ->assertJsonPath('visit.id', $visit->id)
        ->assertJsonPath('visit.status', $status);

    $this->assertDatabaseCount('handoffs', 0);
    $this->assertDatabaseCount('analytics_events', 0);
})->with(['completed', 'cancelled']);

it('keeps neither the handoff nor the key when the event cannot be written', function () {
    $visit = Visit::factory()->on('2026-12-24')->create();
    Sanctum::actingAs($visit->customer);
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->ask)($visit)
        ->assertServerError()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['code' => 'server_error'])
        ->assertDontSee('analytics is down');

    $this->assertDatabaseCount('handoffs', 0);
    $this->assertDatabaseCount('idempotency_keys', 0);
});

it('writes the handoff and its event in one transaction of its own', function () {
    $visit = Visit::factory()->on('2026-12-24')->create();
    $visit->load(['property', 'customer', 'pro']);
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    expect(fn () => app(RequestPerson::class)->handle($visit, $visit->customer, HandoffReason::AskedForPerson))
        ->toThrow(RuntimeException::class, 'analytics is down');

    $this->assertDatabaseCount('handoffs', 0);
});
