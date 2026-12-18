<?php

use App\Models\User;

it('gives a seeded person a token and who they are', function () {
    $user = User::factory()->pro()->create(['name' => 'Dana', 'email' => 'dana@patchwell.test']);

    $response = $this->postJson('/api/v1/auth/token', ['email' => 'dana@patchwell.test'])
        ->assertCreated()
        ->assertJsonPath('data.user', ['id' => $user->id, 'name' => 'Dana', 'role' => 'pro', 'brand' => 'patchwell']);

    $this->withToken($response->json('data.token'))->getJson('/api/v1/visits')->assertOk();
});

it('refuses an email nobody has with 422 validation_failed', function (array $body) {
    User::factory()->create(['email' => 'morgan@patchwell.test']);

    $this->postJson('/api/v1/auth/token', $body)
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('email')
        ->assertJsonMissingPath('data.token');
})->with([
    'unknown' => [['email' => 'someone@patchwell.test']],
    'missing' => [[]],
    'not an email' => [['email' => 'morgan']],
]);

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
        $this->postJson('/api/v1/auth/token', ['email' => 'morgan@patchwell.test'])->assertCreated();
    }

    $this->postJson('/api/v1/auth/token', ['email' => 'morgan@patchwell.test'])
        ->assertTooManyRequests()
        ->assertHeader('Retry-After')
        ->assertJson(['code' => 'rate_limited']);

    // Switching to another sample person on the same machine still works.
    $this->postJson('/api/v1/auth/token', ['email' => 'dana@patchwell.test'])->assertCreated();
});
