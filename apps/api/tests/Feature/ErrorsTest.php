<?php

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

// Every API error is application/problem+json with a stable code (design, section 7, "Errors").
// The routes exist only in these tests.

beforeEach(function () {
    Gate::define('nobody', fn () => false);

    Route::middleware(['api', 'auth:sanctum'])->group(function () {
        Route::get('/api/v1/test/private', fn () => 'secret');
        Route::get('/api/v1/test/forbidden', fn () => Gate::authorize('nobody'));
        Route::post('/api/v1/test/validate', fn (Request $request) => $request->validate(['email' => ['required', 'email']]));
        Route::get('/api/v1/test/read', fn () => 'ok')->middleware('throttle:reads');
        Route::post('/api/v1/test/change', fn () => 'ok')->middleware('throttle:changes');
        Route::get('/api/v1/test/broken', fn () => throw new RuntimeException('secret detail of the failure'));
        Route::get('/api/v1/test/bad', fn () => abort(400, 'secret detail of the bad request'));
        Route::get('/api/v1/test/teapot', fn () => abort(418));
        Route::get('/api/v1/test/unavailable', fn () => abort(502));
    });
});

it('answers 401 unauthenticated without a token', function () {
    $this->get('/api/v1/test/private')
        ->assertUnauthorized()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertExactJson(['type' => 'urn:patchwell:problem:unauthenticated', 'title' => 'Sign in to continue.', 'status' => 401, 'code' => 'unauthenticated'])
        ->assertDontSee('secret');
});

it('answers 403 wrong_role when a policy says no', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/test/forbidden')
        ->assertForbidden()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 403, 'code' => 'wrong_role']);
});

it('answers 404 not_found for an unknown path', function () {
    $this->get('/api/v1/nothing-here')
        ->assertNotFound()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertExactJson(['type' => 'urn:patchwell:problem:not_found', 'title' => 'Not found.', 'status' => 404, 'code' => 'not_found']);
});

it('answers 405 method_not_allowed for a known path with the wrong method', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->deleteJson('/api/v1/test/private')
        ->assertMethodNotAllowed()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 405, 'code' => 'method_not_allowed']);
});

it('answers 422 validation_failed with the errors of each field', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->postJson('/api/v1/test/validate', ['email' => 'not an email'])
        ->assertUnprocessable()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 422, 'code' => 'validation_failed'])
        ->assertJsonValidationErrors('email');
});

it('answers 429 rate_limited with Retry-After after the reads limit', function () {
    config(['patchwell.rate_limits.reads' => 2]);
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/test/read')->assertOk();
    $this->getJson('/api/v1/test/read')->assertOk();
    $this->getJson('/api/v1/test/read')
        ->assertTooManyRequests()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertHeader('Retry-After')
        ->assertJson(['status' => 429, 'code' => 'rate_limited']);
});

it('counts changes apart from reads, per user', function () {
    config(['patchwell.rate_limits.changes' => 1]);
    [$first, $second] = User::factory()->count(2)->create();

    Sanctum::actingAs($first);
    $this->postJson('/api/v1/test/change')->assertOk();
    $this->getJson('/api/v1/test/read')->assertOk();
    $this->postJson('/api/v1/test/change')->assertTooManyRequests()->assertJson(['code' => 'rate_limited']);

    Sanctum::actingAs($second);
    $this->postJson('/api/v1/test/change')->assertOk();
});

it('answers 500 server_error for an unexpected failure, without its message', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/test/broken')
        ->assertInternalServerError()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertExactJson(['type' => 'urn:patchwell:problem:server_error', 'title' => 'Something went wrong on our side.', 'status' => 500, 'code' => 'server_error'])
        ->assertDontSee('secret detail');
});

it('answers server_error for any other 5xx', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/test/unavailable')
        ->assertStatus(502)
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 502, 'code' => 'server_error']);
});

it('answers bad_request for a 4xx without a code of its own', function (string $path, int $status) {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson($path)
        ->assertStatus($status)
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => $status, 'code' => 'bad_request'])
        ->assertDontSee('secret detail');
})->with([
    'abort(400)' => ['/api/v1/test/bad', 400],
    'abort(418)' => ['/api/v1/test/teapot', 418],
]);
