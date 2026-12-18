<?php

use App\Models\IdempotencyKey;
use App\Models\Visit;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

// Design, section 7, "Idempotency", through the one changing endpoint so far.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->visit = Visit::factory()->on('2026-12-24')->create();
    $this->key = (string) Str::uuid();
    $this->ask = fn (array $body = ['reason' => 'asked_for_person'], ?string $key = null) => $this->postJson(
        "/api/v1/visits/{$this->visit->id}/handoff", $body, $key === null ? [] : ['Idempotency-Key' => $key],
    );
    Sanctum::actingAs($this->visit->customer);
});

it('answers 400 idempotency_key_required without the header', function () {
    ($this->ask)()
        ->assertBadRequest()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 400, 'code' => 'idempotency_key_required']);

    $this->assertDatabaseCount('handoffs', 0);
});

it('replays the saved response for a retry with the same key', function () {
    $first = ($this->ask)(key: $this->key)->assertCreated()->assertHeaderMissing('Idempotent-Replayed');

    $this->travel(5)->minutes();
    $retry = ($this->ask)(key: $this->key)->assertCreated()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json());
    $this->assertDatabaseCount('handoffs', 1);
    $this->assertDatabaseCount('analytics_events', 1);
});

it('answers 422 idempotency_key_reused for the same key with another body', function () {
    ($this->ask)(key: $this->key)->assertCreated();

    ($this->ask)(['reason' => 'complaint'], $this->key)
        ->assertUnprocessable()
        ->assertJson(['code' => 'idempotency_key_reused']);

    $this->assertDatabaseCount('handoffs', 1);
});

it('leaves no key behind when the request fails, so it can be retried', function () {
    ($this->ask)(['reason' => 'bored'], $this->key)->assertUnprocessable()->assertJson(['code' => 'validation_failed']);
    $this->assertDatabaseCount('idempotency_keys', 0);

    ($this->ask)(key: $this->key)->assertCreated()->assertHeaderMissing('Idempotent-Replayed');
});

it('keeps keys apart per user', function () {
    ($this->ask)(key: $this->key)->assertCreated();

    $other = Visit::factory()->on('2026-12-24')->create();
    Sanctum::actingAs($other->customer);
    $this->postJson("/api/v1/visits/{$other->id}/handoff", ['reason' => 'asked_for_person'], ['Idempotency-Key' => $this->key])
        ->assertCreated()
        ->assertHeaderMissing('Idempotent-Replayed');
});

it('keeps a key for 24 hours', function () {
    ($this->ask)(key: $this->key)->assertCreated();

    $this->travel(23)->hours();
    ($this->ask)(key: $this->key)->assertHeader('Idempotent-Replayed', 'true');

    $this->travel(2)->hours();
    ($this->ask)(['reason' => 'complaint'], $this->key)->assertCreated()->assertHeaderMissing('Idempotent-Replayed');
    $this->assertDatabaseCount('handoffs', 2);
});

it('prunes keys older than 24 hours', function () {
    ($this->ask)(key: $this->key)->assertCreated();
    $this->travel(25)->hours();
    ($this->ask)(key: (string) Str::uuid())->assertCreated();

    $this->artisan('model:prune', ['--model' => [IdempotencyKey::class]])->assertSuccessful();

    expect(IdempotencyKey::query()->pluck('key')->all())->not->toContain($this->key)->toHaveCount(1);
});
