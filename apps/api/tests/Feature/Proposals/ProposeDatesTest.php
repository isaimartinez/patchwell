<?php

use App\Actions\ProposeDates;
use App\Analytics\Analytics;
use App\Enums\RescheduleReason;
use App\Exceptions\ProposalRefused;
use App\Exceptions\VisitNotMovable;
use App\Features\ProMove;
use App\Features\RescheduleHandshake;
use App\Models\ProDay;
use App\Models\RescheduleProposal;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Pennant\Feature;
use Tests\Support\ProposalScene;

// The Action on its own, as the seed and the race tests call it; the endpoint is in
// ProposeDatesEndpointTest. "Now" is Thursday, December 17, 2026 at 12:00 in Mexico City. The
// visit is on Thursday, December 24, with a window to the 25th.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
});

it('holds each offered day and opens the proposal, leaving the last move as it is', function () {
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);

    expect($proposal->status->value)->toBe('pending')
        ->and($proposal->reason)->toBe(RescheduleReason::Equipment)
        ->and($proposal->note)->toBe('Mower is in the shop until Saturday.')
        ->and($proposal->pro_id)->toBe($this->scene->pro->id)
        ->and($proposal->missed_date->toDateString())->toBe('2026-12-24')
        ->and($proposal->options()->with('proDay')->get()->map(fn ($option) => $option->proDay->date->toDateString())->sort()->values()->all())
        ->toBe(['2026-12-26', '2026-12-28'])
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and($this->scene->visit->version)->toBe(2)
        ->and($this->scene->visit->last_move)->toBeNull()
        ->and($this->scene->visit->scheduled_date->toDateString())->toBe('2026-12-24');
});

it('sets the deadline of rule 7: here 24 hours after the proposal', function () {
    $proposal = $this->scene->propose();

    expect($proposal->expires_at->toIso8601ZuluString())->toBe('2026-12-18T18:00:00Z');
});

it('sets the deadline of rule 7: here 10:00 on the first offered date', function () {
    $this->travelTo('2026-12-21 21:00:00'); // Monday 15:00 in Mexico City
    $proposal = $this->scene->propose(['2026-12-22', '2026-12-26']);

    expect($proposal->expires_at->toIso8601ZuluString())->toBe('2026-12-22T16:00:00Z');
});

it('refuses a day with no room, and keeps nothing', function () {
    ProDay::query()->whereKey($this->scene->days['2026-12-28']->id)->update(['booked' => 3]);

    expect(fn () => $this->scene->propose(['2026-12-26', '2026-12-28']))
        ->toThrow(fn (ProposalRefused $e) => expect($e->problemCode())->toBe('option_unavailable'));

    expect(RescheduleProposal::query()->count())->toBe(0)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1, '2026-12-28' => 3])
        ->and($this->scene->fresh()->version)->toBe(1)
        ->and(DB::table('analytics_events')->count())->toBe(0);
});

it('refuses days that cannot be offered', function (string $date) {
    expect(fn () => $this->scene->propose([$date]))
        ->toThrow(fn (ProposalRefused $e) => expect($e->problemCode())->toBe('option_unavailable'));

    expect(RescheduleProposal::query()->count())->toBe(0);
})->with([
    'today' => ['2026-12-17'],
    'the visit\'s own date' => ['2026-12-24'],
    'more than 14 days after the visit\'s date' => ['2027-01-08'],
    'a day inside the window, which the pro moves to instead (rule 4)' => ['2026-12-25'],
]);

it('offers dates with pro-move off, which only the policy checks, so the seed can (#17)', function () {
    // Off both ways: the switch, and Dana's own stored value, whatever the shipped default is.
    config(['patchwell.flags.pro_move' => false]);
    Feature::for($this->scene->pro)->deactivate(ProMove::class);
    Feature::flushCache();

    expect($this->scene->propose(['2026-12-26'])->status->value)->toBe('pending');
});

it('refuses with the handshake off, as the visit screen shows no "Offer other dates"', function () {
    Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class);

    expect(fn () => $this->scene->propose(['2026-12-26']))->toThrow(VisitNotMovable::class);
    expect(RescheduleProposal::query()->count())->toBe(0);
});

it('offers days up to 14 days after the visit\'s date', function () {
    $proposal = $this->scene->propose(['2027-01-07']);

    expect($proposal->options()->count())->toBe(1);
});

it('refuses a day of another pro', function () {
    $other = ProDay::factory()->create(['date' => '2026-12-26']);

    expect(fn () => app(ProposeDates::class)->handle($this->scene->fresh(), $this->scene->pro, [$other->id], RescheduleReason::Weather, null))
        ->toThrow(fn (ProposalRefused $e) => expect($e->problemCode())->toBe('option_unavailable'));
});

it('keeps one open proposal per visit', function () {
    $this->scene->propose(['2026-12-26']);

    expect(fn () => $this->scene->propose(['2026-12-28']))
        ->toThrow(fn (ProposalRefused $e) => expect($e->problemCode())->toBe('proposal_already_open'));

    expect(RescheduleProposal::query()->count())->toBe(1)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1]);
});

it('allows two proposals per pro on the same visit, withdrawn ones included', function () {
    $this->scene->propose(['2026-12-26'])->update(['status' => 'withdrawn']);
    $this->scene->propose(['2026-12-27'])->update(['status' => 'withdrawn']);

    expect(fn () => $this->scene->propose(['2026-12-28']))
        ->toThrow(fn (ProposalRefused $e) => expect($e->problemCode())->toBe('proposal_limit_reached'));
});

it('lets only the visit\'s pro propose, until 12:00 on the visit day', function () {
    $stranger = User::factory()->pro()->create();
    expect(fn () => app(ProposeDates::class)->handle($this->scene->fresh(), $stranger, [$this->scene->days['2026-12-26']->id], RescheduleReason::Weather, null))
        ->toThrow(VisitNotMovable::class);

    $this->travelTo('2026-12-24 17:59:00'); // 11:59 on the visit day
    expect($this->scene->propose(['2026-12-26']))->toBeInstanceOf(RescheduleProposal::class);

    RescheduleProposal::query()->update(['status' => 'withdrawn']);
    $this->travelTo('2026-12-24 18:00:00'); // 12:00
    expect(fn () => $this->scene->propose(['2026-12-28']))->toThrow(VisitNotMovable::class);
});

it('writes Reschedule Proposed with the pro\'s brand, in the same transaction', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    $scene->propose(['2026-12-26', '2026-12-28']);

    $event = DB::table('analytics_events')->sole();
    expect($event->name)->toBe('Reschedule Proposed')
        ->and($event->user_id)->toBe($scene->pro->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe([
            'visit_id' => $scene->visit->id,
            'original_date' => '2026-12-24',
            'reason' => 'equipment',
            'options_count' => 2,
            'hours_to_visit' => 166, // to 10:00 on December 24 in Mexico City
        ]);
});

it('keeps nothing when the event cannot be written', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    expect(fn () => $this->scene->propose())->toThrow(RuntimeException::class, 'analytics is down');

    expect(RescheduleProposal::query()->count())->toBe(0)
        ->and(DB::table('proposal_options')->count())->toBe(0)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1])
        ->and($this->scene->fresh()->version)->toBe(1);
});
