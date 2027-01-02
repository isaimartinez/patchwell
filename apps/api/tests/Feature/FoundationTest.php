<?php

use App\Models\User;
use Illuminate\Auth\Access\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

// These cover the setup every feature depends on. The routes exist only in the tests.

it('reports that it is up', function () {
    $this->get('/up')->assertOk();
});

it('answers 401 in JSON without a token, even with no Accept header', function () {
    Route::middleware(['api', 'auth:sanctum'])->get('/api/v1/private', fn () => 'secret');

    $this->get('/api/v1/private')
        ->assertUnauthorized()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertDontSee('secret');
});

it('lets a user in with a bearer token', function () {
    Route::middleware(['api', 'auth:sanctum'])->get('/api/v1/private', fn () => ['id' => auth()->id()]);
    $user = User::factory()->create();

    $this->withToken($user->createToken('test')->plainTextToken)
        ->get('/api/v1/private')
        ->assertOk()
        ->assertExactJson(['id' => $user->id]);
});

it('answers 404 in JSON for an unknown path', function () {
    $this->get('/api/v1/nothing-here')
        ->assertNotFound()
        ->assertHeader('Content-Type', 'application/problem+json');
});

it('answers the same 404 for a missing record and for one that belongs to someone else', function () {
    Gate::define('see', fn (User $user, User $other) => $user->is($other) ?: Response::denyAsNotFound());
    Route::middleware(['api', 'auth:sanctum'])->get('/api/v1/people/{user}', function (User $user) {
        Gate::authorize('see', $user);
    });
    [$me, $other] = User::factory()->count(2)->create();
    Sanctum::actingAs($me);

    $denied = $this->get("/api/v1/people/{$other->id}")->assertNotFound();
    $missing = $this->get('/api/v1/people/999')->assertNotFound();

    expect($denied->json())->toBe($missing->json())->toMatchArray(['status' => 404, 'code' => 'not_found']);
});

it('stops accepting a token after 30 days', function () {
    Route::middleware(['api', 'auth:sanctum'])->get('/api/v1/private', fn () => 'secret');
    $token = User::factory()->create()->createToken('test')->plainTextToken;

    $this->travel(29)->days();
    $this->withToken($token)->get('/api/v1/private')->assertOk();

    $this->travel(2)->days();
    auth()->forgetGuards();
    $this->withToken($token)->get('/api/v1/private')->assertUnauthorized();
});

it('runs a job only if the transaction commits', function () {
    $attempt = fn (string $name, bool $fails) => rescue(fn () => DB::transaction(function () use ($name, $fails) {
        dispatch(fn () => Cache::put($name, 'ran'));
        throw_if($fails, new RuntimeException);
    }), report: false);

    $attempt('rolled back', true);
    $attempt('committed', false);

    expect(Cache::get('rolled back'))->toBeNull()
        ->and(Cache::get('committed'))->toBe('ran');
});

it('exposes no routes besides its own', function () {
    $paths = collect(Route::getRoutes()->getRoutes())->map->uri()->reject(fn ($path) => str_starts_with($path, 'api/v1/'));

    expect($paths->values()->all())->toBe(['up']);
});

it('makes SQLite writers wait for each other', function () {
    expect(DB::selectOne('PRAGMA busy_timeout')->timeout)->toBe(5000)
        ->and(DB::connection()->getConfig('transaction_mode'))->toBe('IMMEDIATE');
})->skip(fn () => DB::connection()->getDriverName() !== 'sqlite', 'Only applies to SQLite');
