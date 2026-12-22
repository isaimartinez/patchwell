<?php

use App\Actions\AcceptProposal;
use App\Analytics\Analytics;
use App\Features\RescheduleHandshake;
use App\Models\ProposalOption;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// Row 6 of docs/system-design.md, section 4, and accept in section 7. "Now" is Thursday,
// December 17, 2026 at 12:00 in Mexico City. Dana cannot make Thursday, December 24 (window
// to the 25th) and offers Saturday the 26th and Monday the 28th.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $this->saturday = ProposalScene::option($this->proposal, '2026-12-26');
    $this->accept = fn (array $body = [], ?string $key = 'new', ?string $proposal = null) => $this->postJson(
        '/api/v1/proposals/'.($proposal ?? $this->proposal->id).'/accept',
        $body + ['option_id' => $this->saturday],
        $key === null ? [] : ['Idempotency-Key' => $key === 'new' ? (string) Str::uuid() : $key],
    );
    Sanctum::actingAs($this->scene->customer);
});

function nothingMoved(ProposalScene $scene): void
{
    $visit = $scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->window_end->toDateString())->toBe('2026-12-25')
        ->and($visit->version)->toBe(2)
        ->and($visit->last_move)->toBeNull()
        ->and($scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and(DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->count())->toBe(0)
        ->and(DB::table('idempotency_keys')->count())->toBe(0);
}

it('moves the visit to the picked day, makes that day the window and answers with the moved visit', function () {
    ($this->accept)()
        ->assertOk()
        ->assertJsonPath('data.id', $this->scene->visit->id)
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.scheduled_date', ['date' => '2026-12-26', 'label' => 'Saturday, December 26'])
        ->assertJsonPath('data.window', ['start' => '2026-12-26', 'end' => '2026-12-26', 'label' => 'Dec 26'])
        ->assertJsonPath('data.last_move', [
            'from' => ['date' => '2026-12-24', 'label' => 'Thursday, December 24'],
            'from_label' => 'Moved from Thu 24',
            'to' => ['date' => '2026-12-26', 'label' => 'Saturday, December 26'],
            'by' => 'customer',
            'reason' => ['code' => 'equipment', 'label' => 'Equipment problem'],
            'note' => 'Mower is in the shop until Saturday.',
            'inside_window' => false,
            'picked_offer' => true,
            'at' => '2026-12-17T18:00:00Z',
        ])
        ->assertJsonPath('data.proposal.status', 'accepted')
        ->assertJsonPath('data.proposal.title', 'Dana can’t make Thursday, December 24')
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person'])
        ->assertJsonPath('data.blocked_actions', []);

    $visit = $this->scene->fresh();
    $proposal = $this->proposal->fresh();
    expect($visit->version)->toBe(3)
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($proposal->status->value)->toBe('accepted')
        ->and($proposal->accepted_date->toDateString())->toBe('2026-12-26')
        ->and($proposal->closed_at->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z');
});

it('keeps the accepted proposal\'s title after the visit moves again', function () {
    ($this->accept)()->assertOk();

    // A later move, as #15 or #17 will make: the visit's last move no longer starts on the 24th.
    $this->scene->visit->update([
        'scheduled_date' => '2026-12-27',
        'window_start' => '2026-12-27',
        'window_end' => '2026-12-27',
        'last_move' => ['from' => '2026-12-26', 'to' => '2026-12-27', 'by' => 'pro', 'reason' => 'weather', 'note' => null, 'at' => '2026-12-17T19:00:00Z'],
    ]);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertJsonPath('data.proposal.status', 'accepted')
        ->assertJsonPath('data.proposal.title', 'Dana can’t make Thursday, December 24');
});

it('turns the hold on the picked day into the booking and releases the old day and the other held day', function () {
    ($this->accept)()->assertOk();

    expect($this->scene->booked())->toBe(['2026-12-26' => 1]);
});

it('writes Reschedule Accepted and Visit Moved with the customer\'s brand', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    // Offered days are outside the window (rule 4; #17 refuses a day inside it).
    $proposal = $scene->propose(['2026-12-26', '2026-12-28']);
    Sanctum::actingAs($scene->customer);
    $this->travel(90)->minutes();

    ($this->accept)(['option_id' => ProposalScene::option($proposal, '2026-12-26')], proposal: $proposal->id)->assertOk();

    $events = DB::table('analytics_events')->where('name', '!=', 'Reschedule Proposed')->orderBy('id')->get();
    expect($events->pluck('name')->all())->toBe(['Reschedule Accepted', 'Visit Moved'])
        ->and($events->pluck('user_id')->unique()->all())->toBe([$scene->customer->id])
        ->and($events->pluck('brand')->unique()->all())->toBe(['test_brand'])
        ->and(json_decode($events[0]->properties, true))->toBe([
            'visit_id' => $scene->visit->id,
            'new_date' => '2026-12-26',
            'minutes_to_answer' => 90,
            'via' => 'buttons',
        ])
        ->and(json_decode($events[1]->properties, true))->toBe([
            'visit_id' => $scene->visit->id,
            'original_date' => '2026-12-24',
            'from' => '2026-12-24',
            'to' => '2026-12-26',
            'initiated_by' => 'customer',
            'inside_window' => false,
            'reason' => 'equipment',
            'via' => 'buttons',
        ]);
});

it('answers 409 proposal_closed with the current visit when the proposal was closed first', function (string $status) {
    $this->proposal->update(['status' => $status, 'closed_at' => now()]);

    ($this->accept)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'proposal_closed', 'title' => 'These dates are closed, so nothing moved.'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('visit.proposal.status', $status);

    nothingMoved($this->scene);
})->with(['withdrawn', 'accepted', 'declined', 'expired']);

it('answers 409 proposal_closed once the deadline has passed, even before the proposal is marked expired', function () {
    $this->travelTo('2026-12-18 18:00:00');

    ($this->accept)()->assertConflict()->assertJson(['code' => 'proposal_closed'])->assertJsonPath('visit.proposal.status', 'pending');

    nothingMoved($this->scene);
});

it('answers a second tap of the same accept with 409, after the first moved the visit', function () {
    ($this->accept)()->assertOk();

    ($this->accept)(['option_id' => ProposalScene::option($this->proposal, '2026-12-28')])
        ->assertConflict()
        ->assertJson(['code' => 'proposal_closed'])
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-26');
});

it('takes only one of the proposal\'s own option ids', function (Closure $body) {
    ($this->accept)($body->call($this))
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('option_id');

    nothingMoved($this->scene);
})->with([
    'missing' => [fn () => ['option_id' => null]],
    'not a string' => [fn () => ['option_id' => ['po_x']]],
    'a day with room, not an offer' => [fn () => ['option_id' => 'pd_'.$this->scene->days['2026-12-26']->id]],
    'its id without the prefix' => [fn () => ['option_id' => substr($this->saturday, 3)]],
    'another proposal\'s option' => [fn () => ['option_id' => ProposalScene::option(ProposalScene::make()->propose(), '2026-12-26')]],
]);

it('needs an Idempotency-Key', function () {
    ($this->accept)(key: null)->assertBadRequest()->assertJson(['code' => 'idempotency_key_required']);

    nothingMoved($this->scene);
});

it('replays a retry with the same key, and moves the visit once', function () {
    $key = (string) Str::uuid();
    $first = ($this->accept)(key: $key)->assertOk();

    $retry = ($this->accept)(key: $key)->assertOk()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json())
        ->and($this->scene->fresh()->version)->toBe(3)
        ->and(DB::table('analytics_events')->where('name', 'Visit Moved')->count())->toBe(1);
});

it('lets only the visit\'s customer answer', function () {
    Sanctum::actingAs($this->scene->pro);
    ($this->accept)()->assertForbidden()->assertJson(['code' => 'wrong_role']);

    Sanctum::actingAs(User::factory()->create());
    ($this->accept)()->assertNotFound()->assertJson(['code' => 'not_found']);

    Sanctum::actingAs(User::factory()->pro()->create());
    ($this->accept)()->assertNotFound()->assertJson(['code' => 'not_found']);

    ($this->accept)(proposal: '01kcq3w0x7tbmissing0000000')->assertNotFound();

    nothingMoved($this->scene);
});

it('keeps everything as it was when the server fails during the change', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->accept)()
        ->assertServerError()
        ->assertJson(['code' => 'server_error'])
        ->assertDontSee('analytics is down');

    expect($this->proposal->fresh()->status->value)->toBe('pending');
    nothingMoved($this->scene);
});

it('moves the visit in one transaction of its own', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));
    $option = ProposalOption::query()->findOrFail(substr($this->saturday, 3));

    expect(fn () => app(AcceptProposal::class)->handle($this->proposal, $option, $this->scene->customer))
        ->toThrow(RuntimeException::class, 'analytics is down');

    expect($this->proposal->fresh()->status->value)->toBe('pending');
    nothingMoved($this->scene);
});

it('still takes an answer after reschedule-handshake is turned off (rollback)', function () {
    Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class);
    config(['patchwell.flags.reschedule_handshake' => false]);
    expect(Feature::for($this->scene->pro)->active(RescheduleHandshake::class))->toBeFalse();

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertJsonPath('data.allowed_actions', ['accept_proposal', 'decline_proposal', 'request_person']);

    ($this->accept)()->assertOk()->assertJsonPath('data.scheduled_date.date', '2026-12-26');
});
