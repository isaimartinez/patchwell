<?php

use App\Actions\RemindProposal;
use App\Models\RescheduleProposal;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Tests\Support\ProposalScene;

// `patchwell:proposal-deadlines`, every minute (#18, design sections 7 "Expiry" and 8 "The
// customer does not answer"). "Now" is Thursday, December 17, 2026 at 12:00 in Mexico City. Dana
// offers other dates for Thursday, December 24, to answer by Friday, December 18 at 12:00 there
// (18:00 UTC). Halfway is 06:00 UTC on the 18th.

beforeEach(function () {
    config(['patchwell.flags.proposal_expiry' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->propose = function (array $dates = ['2026-12-26', '2026-12-28']) {
        $proposal = $this->scene->propose($dates);
        DB::table('notifications')->delete(); // the offer's own notice

        return $proposal;
    };
});

/** @return list<array{to: string, code: string, title: string, body: string}> */
function deadlineNotices(): array
{
    return DB::table('notifications')->orderBy('id')->get()->map(fn ($row) => [
        'to' => $row->notifiable_id,
        ...array_intersect_key(json_decode($row->data, true), array_flip(['code', 'title', 'body'])),
    ])->all();
}

function deadlinesEvent(): Event
{
    return collect(app(Schedule::class)->events())
        ->sole(fn (Event $event) => str_contains((string) $event->command, 'patchwell:proposal-deadlines'));
}

it('reminds the customer once, halfway to the deadline, with the dates in order', function (array $dates, string $body) {
    $proposal = ($this->propose)($dates);
    $this->travelTo('2026-12-18 06:00:00');

    $this->artisan('patchwell:proposal-deadlines')
        ->expectsOutput('Reminded 1, expired 0, failed 0.')
        ->assertSuccessful();

    expect(deadlineNotices())->toBe([[
        'to' => $this->scene->customer->id,
        'code' => 'answer_reminder',
        'title' => 'Dana is waiting for your answer',
        'body' => $body,
    ]])
        ->and($proposal->fresh()->reminded_at?->toIso8601ZuluString())->toBe('2026-12-18T06:00:00Z')
        ->and($proposal->fresh()->status->value)->toBe('pending');

    $this->travelTo('2026-12-18 06:01:00');
    $this->artisan('patchwell:proposal-deadlines')->expectsOutput('Reminded 0, expired 0, failed 0.')->assertSuccessful();

    expect(DB::table('notifications')->count())->toBe(1)
        ->and($proposal->fresh()->reminded_at?->toIso8601ZuluString())->toBe('2026-12-18T06:00:00Z');
})->with([
    'one date' => [['2026-12-26'], 'Pick Saturday, December 26 by Friday, December 18, 12:00 pm.'],
    'two dates' => [['2026-12-28', '2026-12-26'], 'Pick Saturday, December 26 or Monday, December 28 by Friday, December 18, 12:00 pm.'],
    'three dates' => [['2026-12-28', '2026-12-26', '2026-12-27'], 'Pick Saturday, December 26, Sunday, December 27 or Monday, December 28 by Friday, December 18, 12:00 pm.'],
]);

it('sends one reminder when the Action runs twice, as two runs that overlap would', function () {
    $proposal = ($this->propose)();
    $this->travelTo('2026-12-18 06:00:00');
    $remind = app(RemindProposal::class);

    expect($remind->handle($proposal))->toBeTrue()
        ->and($remind->handle($proposal))->toBeFalse()
        ->and(deadlineNotices())->toHaveCount(1);
});

it('sends no reminder before halfway', function () {
    $proposal = ($this->propose)();
    $this->travelTo('2026-12-18 05:59:59');

    $this->artisan('patchwell:proposal-deadlines')->expectsOutput('Reminded 0, expired 0, failed 0.')->assertSuccessful();

    expect(DB::table('notifications')->count())->toBe(0)
        ->and($proposal->fresh()->reminded_at)->toBeNull();
});

it('expires a late proposal and does not remind it', function () {
    $proposal = ($this->propose)();
    $this->travelTo('2026-12-18 18:00:00');

    $this->artisan('patchwell:proposal-deadlines')->expectsOutput('Reminded 0, expired 1, failed 0.')->assertSuccessful();

    $visit = $this->scene->fresh();
    expect($proposal->fresh()->status->value)->toBe('expired')
        ->and($proposal->fresh()->reminded_at)->toBeNull()
        ->and($visit->status->value)->toBe('needs_pro')
        ->and($visit->pro_id)->toBeNull()
        ->and($this->scene->booked())->toBe([])
        ->and(array_column(deadlineNotices(), 'code'))->toEqualCanonicalizing(['time_ran_out', 'no_answer']);
});

it('changes nothing on a second run', function () {
    $proposal = ($this->propose)();
    $this->travelTo('2026-12-18 18:00:00');
    $this->artisan('patchwell:proposal-deadlines')->assertSuccessful();

    $this->travelTo('2026-12-18 18:01:00');
    $this->artisan('patchwell:proposal-deadlines')->expectsOutput('Reminded 0, expired 0, failed 0.')->assertSuccessful();

    expect($this->scene->fresh()->version)->toBe(3)
        ->and($proposal->fresh()->closed_at->toIso8601ZuluString())->toBe('2026-12-18T18:00:00Z')
        ->and($this->scene->booked())->toBe([])
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(2);
});

it('leaves closed proposals alone', function (string $status) {
    $proposal = ($this->propose)();
    $proposal->update(['status' => $status, 'closed_at' => '2026-12-17 19:00:00']);

    foreach (['2026-12-18 06:00:00', '2026-12-18 18:00:00'] as $at) {
        $this->travelTo($at);
        $this->artisan('patchwell:proposal-deadlines')->expectsOutput('Reminded 0, expired 0, failed 0.')->assertSuccessful();
    }

    expect($proposal->fresh()->status->value)->toBe($status)
        ->and($proposal->fresh()->reminded_at)->toBeNull()
        ->and(DB::table('notifications')->count())->toBe(0);
})->with(['accepted', 'declined', 'withdrawn']);

it('reports a proposal that fails and goes on with the others', function () {
    Exceptions::fake();
    $broken = ($this->propose)();
    $other = ProposalScene::make();
    $working = $other->propose();
    DB::table('notifications')->delete();
    // A counter that is already wrong: the held day has no place to give back.
    DB::table('pro_days')->where('id', $this->scene->days['2026-12-26']->id)->update(['booked' => 0]);
    expect($broken->id < $working->id)->toBeTrue(); // the broken one is tried first
    $this->travelTo('2026-12-18 18:00:00');

    $this->artisan('patchwell:proposal-deadlines')->expectsOutput('Reminded 0, expired 1, failed 1.')->assertFailed();

    Exceptions::assertReported(fn (LogicException $e) => str_contains($e->getMessage(), 'has no place to give back'));
    expect($broken->fresh()->status->value)->toBe('pending')
        ->and($this->scene->fresh()->status->value)->toBe('scheduled')
        ->and($working->fresh()->status->value)->toBe('expired')
        ->and($other->fresh()->status->value)->toBe('needs_pro');
});

it('does nothing while the switch is off', function () {
    config(['patchwell.flags.proposal_expiry' => false]);
    $halfway = ($this->propose)();
    $other = ProposalScene::make();
    $late = $other->propose();
    RescheduleProposal::query()->whereKey($late->id)->update(['expires_at' => '2026-12-18 06:00:00']);
    DB::table('notifications')->delete();
    $this->travelTo('2026-12-18 06:00:00');

    $this->artisan('patchwell:proposal-deadlines')
        ->expectsOutput('The proposal expiry switch is off (PATCHWELL_PROPOSAL_EXPIRY). Nothing was changed.')
        ->assertSuccessful();

    expect($halfway->fresh()->reminded_at)->toBeNull()
        ->and($late->fresh()->status->value)->toBe('pending')
        ->and($other->fresh()->status->value)->toBe('scheduled')
        ->and(DB::table('notifications')->count())->toBe(0)
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(0);
});

it('runs every minute, only while the switch is on', function () {
    $this->artisan('schedule:list')->expectsOutputToContain('php artisan patchwell:proposal-deadlines')->assertSuccessful();

    $event = deadlinesEvent();
    expect($event->expression)->toBe('* * * * *')
        ->and($event->filtersPass(app()))->toBeTrue();

    config(['patchwell.flags.proposal_expiry' => false]);
    expect($event->filtersPass(app()))->toBeFalse();
});

it('is on by default when the environment sets no value, as in production', function () {
    // phpunit.xml pins the switch off; take it out of the environment for one read of the file.
    $name = 'PATCHWELL_PROPOSAL_EXPIRY';
    $saved = getenv($name);
    putenv($name);
    unset($_ENV[$name], $_SERVER[$name]);

    try {
        $config = require base_path('config/patchwell.php');
    } finally {
        if ($saved !== false) {
            putenv("{$name}={$saved}");
            $_ENV[$name] = $_SERVER[$name] = $saved;
        }
    }

    expect($config['flags']['proposal_expiry'])->toBeTrue();
});
