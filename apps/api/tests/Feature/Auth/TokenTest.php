<?php

use App\Models\User;

it('gives a seeded person a token and who they are', function () {
    $user = User::factory()->pro()->create(['name' => 'Dana', 'email' => 'dana@patchwell.test']);

    $response = $this->postJson('/api/v1/auth/token', ['email' => 'dana@patchwell.test', 'brand' => 'patchwell'])
        ->assertCreated()
        ->assertJsonPath('data.user', ['id' => $user->id, 'name' => 'Dana', 'role' => 'pro', 'brand' => 'patchwell']);

    $this->withToken($response->json('data.token'))->getJson('/api/v1/visits')->assertOk();
});

it('refuses a missing or malformed email or brand with 422 validation_failed', function (array $body, string $field) {
    User::factory()->create(['email' => 'morgan@patchwell.test']);

    $this->postJson('/api/v1/auth/token', $body)
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors($field)
        ->assertJsonMissingPath('data.token');
})->with([
    'no email' => [['brand' => 'patchwell'], 'email'],
    'not an email' => [['email' => 'morgan', 'brand' => 'patchwell'], 'email'],
    'no brand' => [['email' => 'morgan@patchwell.test'], 'brand'],
    'not a brand id' => [['email' => 'morgan@patchwell.test', 'brand' => 'Not a brand!'], 'brand'],
]);

// Criterion 4: the brand only narrows the search, so a person of another brand looks exactly like
// someone who does not exist.
it('answers the same 404 for an email nobody has and for a person of another brand', function () {
    User::factory()->create(['email' => 'river@quillmoor.test', 'brand' => 'quillmoor']);

    $unknown = $this->postJson('/api/v1/auth/token', ['email' => 'nobody@patchwell.test', 'brand' => 'patchwell'])
        ->assertNotFound()->assertJson(['code' => 'not_found']);
    $otherBrand = $this->postJson('/api/v1/auth/token', ['email' => 'river@quillmoor.test', 'brand' => 'patchwell'])
        ->assertNotFound()->assertJsonMissingPath('data.token');

    expect($otherBrand->json())->toBe($unknown->json());
});

it('signs in the person of the brand asked for when two brands share an email', function () {
    User::factory()->create(['name' => 'Morgan', 'email' => 'morgan@example.test', 'brand' => 'patchwell']);
    $other = User::factory()->create(['name' => 'Morgan', 'email' => 'morgan@example.test', 'brand' => 'quillmoor']);

    $this->postJson('/api/v1/auth/token', ['email' => 'morgan@example.test', 'brand' => 'quillmoor'])
        ->assertCreated()
        ->assertJsonPath('data.user.id', $other->id)
        ->assertJsonPath('data.user.brand', 'quillmoor');
});

it('revokes the current token', function () {
    $token = User::factory()->create()->createToken('app')->plainTextToken;

    $this->withToken($token)->deleteJson('/api/v1/auth/token')->assertNoContent();

    auth()->forgetGuards();
    $this->withToken($token)->getJson('/api/v1/visits')->assertUnauthorized()->assertJson(['code' => 'unauthenticated']);
});

it('answers 401 when signing out without a token', function () {
    $this->deleteJson('/api/v1/auth/token')->assertUnauthorized()->assertJson(['code' => 'unauthenticated']);
});

it('allows 5 sign-ins a minute per person and address', function () {
    User::factory()->create(['email' => 'morgan@patchwell.test']);
    User::factory()->pro()->create(['email' => 'dana@patchwell.test']);

    foreach (range(1, 5) as $attempt) {
        $this->postJson('/api/v1/auth/token', ['email' => 'morgan@patchwell.test', 'brand' => 'patchwell'])->assertCreated();
    }

    $this->postJson('/api/v1/auth/token', ['email' => 'morgan@patchwell.test', 'brand' => 'patchwell'])
        ->assertTooManyRequests()
        ->assertHeader('Retry-After')
        ->assertJson(['code' => 'rate_limited']);

    // Switching to another sample person on the same machine still works.
    $this->postJson('/api/v1/auth/token', ['email' => 'dana@patchwell.test', 'brand' => 'patchwell'])->assertCreated();
});

// Review of #14: a person is a brand and an email, so the limit is per brand too.
it('keeps a separate sign-in limit for the same email in another brand', function () {
    User::factory()->create(['email' => 'morgan@example.test', 'brand' => 'patchwell']);
    User::factory()->create(['email' => 'morgan@example.test', 'brand' => 'quillmoor']);

    foreach (range(1, 5) as $attempt) {
        $this->postJson('/api/v1/auth/token', ['email' => 'morgan@example.test', 'brand' => 'patchwell'])->assertCreated();
    }

    $this->postJson('/api/v1/auth/token', ['email' => 'morgan@example.test', 'brand' => 'quillmoor'])->assertCreated();
});
