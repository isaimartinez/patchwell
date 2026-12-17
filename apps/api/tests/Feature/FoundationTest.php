<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

// These cover the setup every feature depends on. The routes exist only in the tests.

it('reports that it is up', function () {
    $this->get('/up')->assertOk();
});

it('answers 401 in JSON without a token, even with no Accept header', function () {
    Route::middleware(['api', 'auth:sanctum'])->get('/api/v1/private', fn () => 'secret');

    $this->get('/api/v1/private')
        ->assertUnauthorized()
        ->assertHeader('Content-Type', 'application/json')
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
        ->assertHeader('Content-Type', 'application/json');
});

it('makes SQLite writers wait for each other', function () {
    expect(DB::selectOne('PRAGMA busy_timeout')->timeout)->toBe(5000)
        ->and(DB::connection()->getConfig('transaction_mode'))->toBe('IMMEDIATE');
})->skip(fn () => DB::connection()->getDriverName() !== 'sqlite', 'Only applies to SQLite');
