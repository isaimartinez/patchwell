<?php

use App\Models\User;
use App\Models\Visit;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;

it('answers someone else\'s visit with the same 404 as a missing one', function (string $who) {
    $visit = Visit::factory()->create();
    $stranger = $who === 'customer' ? User::factory()->create() : User::factory()->pro()->create();
    Sanctum::actingAs($stranger);

    $denied = $this->getJson("/api/v1/visits/{$visit->id}")->assertNotFound();
    $missing = $this->getJson('/api/v1/visits/'.Str::ulid())->assertNotFound();

    expect($denied->json())->toBe($missing->json())->toMatchArray(['status' => 404, 'code' => 'not_found'])
        ->and($denied->headers->get('Content-Type'))->toBe($missing->headers->get('Content-Type'));
})->with(['customer', 'pro']);

it('stops showing a visit to a pro who is no longer its pro', function () {
    $visit = Visit::factory()->create();
    $released = $visit->pro;
    $visit->update(['pro_id' => User::factory()->pro()->create()->id]);
    Sanctum::actingAs($released);

    $this->getJson("/api/v1/visits/{$visit->id}")->assertNotFound()->assertJson(['code' => 'not_found']);
});

it('answers 403 wrong_role when a pro asks for a person on their own visit', function () {
    $visit = Visit::factory()->create();
    Sanctum::actingAs($visit->pro);

    $this->postJson("/api/v1/visits/{$visit->id}/handoff", ['reason' => 'asked_for_person'], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertForbidden()
        ->assertJson(['code' => 'wrong_role']);
});

it('answers 404 when a customer asks for a person on someone else\'s visit', function () {
    $visit = Visit::factory()->create();
    Sanctum::actingAs(User::factory()->create());

    $this->postJson("/api/v1/visits/{$visit->id}/handoff", ['reason' => 'asked_for_person'], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertNotFound()
        ->assertJson(['code' => 'not_found']);
});

it('answers 401 for every visit endpoint without a token', function (string $method, string $path) {
    $visit = Visit::factory()->create();

    $this->json($method, str_replace('{visit}', $visit->id, $path))->assertUnauthorized()->assertJson(['code' => 'unauthenticated']);
})->with([
    ['GET', '/api/v1/visits'],
    ['GET', '/api/v1/visits/{visit}'],
    ['POST', '/api/v1/visits/{visit}/handoff'],
    ['GET', '/api/v1/visits/{visit}/move-options'],
    ['POST', '/api/v1/visits/{visit}/move'],
]);
