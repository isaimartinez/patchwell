<?php

use App\Models\ProDay;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Log;

// `patchwell:check-booked`, daily (#18, design section 11: "`booked` drifts from the real count").
// The real count of a pro's day is that pro's `scheduled` visits on its date, plus the options of
// `pending` proposals that hold it, late ones too. Run on the demo seed, where "now" is Thursday,
// December 17, 2026 at 12:00 in Mexico City: Dana's visit on the 22nd offers the 24th and 25th.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->seed();
    $this->dana = User::query()->where('email', 'dana@patchwell.test')->sole();
    $this->day = fn (string $date) => ProDay::query()->where('pro_id', $this->dana->id)->where('date', $date)->sole();
});

/** @return array<string, int> every pro day's booked, by id */
function bookedCounters(): array
{
    return ProDay::query()->orderBy('id')->pluck('booked', 'id')->map(fn ($booked) => (int) $booked)->all();
}

it('reports nothing on the seed and exits 0', function () {
    Log::spy();

    $this->artisan('patchwell:check-booked')
        ->expectsOutput('All 56 pro days match their scheduled visits and held offers.')
        ->assertSuccessful();

    Log::shouldNotHaveReceived('warning');
});

it('reports each day whose booked differs from its real count, with exit code 1', function (string $case, string $date, int $booked, int $visits, int $holds) {
    Log::spy();
    $day = ($this->day)($date);
    match ($case) {
        // A counter changed with nothing behind it.
        'changed counter' => ProDay::query()->whereKey($day->id)->update(['booked' => $booked]),
        // The pending proposal still holds the 24th, but its place was given back.
        'lost hold' => ProDay::query()->whereKey($day->id)->update(['booked' => $booked]),
        // A visit written without taking a place.
        'extra visit' => Visit::factory()->for(User::query()->where('email', 'morgan@patchwell.test')->sole(), 'customer')
            ->for($this->dana, 'pro')->on($date)->create(),
    };
    $before = bookedCounters();
    $real = $visits + $holds;

    $this->artisan('patchwell:check-booked')
        ->expectsOutput("Pro day {$day->id} (pro {$this->dana->id}, {$date}): booked {$booked}, real {$real} = {$visits} scheduled visits + {$holds} held offers.")
        ->expectsOutput('1 of 56 pro days differ from their scheduled visits and held offers.')
        ->assertExitCode(1);

    Log::shouldHaveReceived('warning')->once()->with('A pro day\'s booked differs from its real count.', [
        'pro_day_id' => $day->id,
        'pro_id' => $this->dana->id,
        'date' => $date,
        'booked' => $booked,
        'real' => $real,
        'visits' => $visits,
        'holds' => $holds,
    ]);
    // It never fixes a counter.
    expect(bookedCounters())->toBe($before);
})->with([
    'a changed counter' => ['changed counter', '2026-12-23', 2, 1, 0],
    'a lost hold' => ['lost hold', '2026-12-24', 0, 0, 1],
    'an extra visit' => ['extra visit', '2026-12-28', 0, 1, 0],
]);

it('counts only scheduled visits: a cancelled or completed one on the day took no place', function (string $status) {
    Visit::factory()->for(User::query()->where('email', 'morgan@patchwell.test')->sole(), 'customer')
        ->for($this->dana, 'pro')->on('2026-12-28')->create(['status' => $status]);

    $this->artisan('patchwell:check-booked')
        ->expectsOutput('All 56 pro days match their scheduled visits and held offers.')
        ->assertSuccessful();
})->with(['cancelled', 'completed']);

it('counts the held offers of a proposal past its deadline', function () {
    // The seeded proposal's deadline is Friday, December 18 at 18:00 UTC. Nothing expired it.
    $this->travelTo('2026-12-19 18:00:00');

    $this->artisan('patchwell:check-booked')->assertSuccessful();
});

it('runs daily at 08:30 UTC, before the 09:00 reset, whatever the expiry switch', function () {
    $this->artisan('schedule:list')->expectsOutputToContain('php artisan patchwell:check-booked')->assertSuccessful();

    $event = collect(app(Schedule::class)->events())
        ->sole(fn (Event $event) => str_contains((string) $event->command, 'patchwell:check-booked'));
    expect($event->expression)->toBe('30 8 * * *')
        ->and($event->timezone)->toBe('UTC')
        ->and($event->filtersPass(app()))->toBeTrue();

    config(['patchwell.flags.proposal_expiry' => true]);
    expect($event->filtersPass(app()))->toBeTrue();
});
