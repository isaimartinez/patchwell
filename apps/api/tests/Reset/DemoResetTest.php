<?php

use App\Models\User;
use Illuminate\Console\Scheduling\Schedule;

// The public demo resets every night, so visitors' changes go away (docs/deploy.md).

it('refuses to run unless the demo reset is switched on', function () {
    config(['patchwell.demo.reset' => false]);
    User::factory()->create(['email' => 'visitor@example.test']);

    $this->artisan('patchwell:demo-reset')->assertFailed();

    expect(User::query()->where('email', 'visitor@example.test')->exists())->toBeTrue();
});

it('puts the database back to the seeded demo', function () {
    config(['patchwell.demo.reset' => true]);
    User::factory()->create(['email' => 'visitor@example.test']);

    $this->artisan('patchwell:demo-reset')->assertSuccessful();

    expect(User::query()->where('email', 'visitor@example.test')->exists())->toBeFalse()
        ->and(User::query()->where('email', 'morgan@patchwell.test')->exists())->toBeTrue();
});

it('with --if-empty, seeds an empty database and leaves a used one alone', function () {
    config(['patchwell.demo.reset' => true]);

    $this->artisan('patchwell:demo-reset', ['--if-empty' => true])->assertSuccessful();
    expect(User::query()->where('email', 'morgan@patchwell.test')->exists())->toBeTrue();

    User::factory()->create(['email' => 'visitor@example.test']);
    $this->artisan('patchwell:demo-reset', ['--if-empty' => true])->assertSuccessful();
    expect(User::query()->where('email', 'visitor@example.test')->exists())->toBeTrue();
});

it('is scheduled once a night, at 03:00 in Mexico City', function () {
    $events = fn () => collect(app(Schedule::class)->events())
        ->filter(fn ($event) => str_contains((string) $event->command, 'patchwell:demo-reset'));

    expect($events())->toHaveCount(1)
        ->and($events()->first()->expression)->toBe('0 9 * * *');
});
