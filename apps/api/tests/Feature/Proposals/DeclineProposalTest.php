<?php

use App\Actions\DeclineProposal;
use App\Analytics\Analytics;
use App\Features\RescheduleHandshake;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// Row 7 of docs/system-design.md, section 4, and decline in section 7. "Now" is Thursday,
// December 17, 2026 at 12:00 in Mexico City. Dana cannot make Thursday, December 24 and offers
// Saturday the 26th and Monday the 28th. The customer asks for another pro instead.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $this->decline = fn (?string $key = 'new', ?string $proposal = null) => $this->postJson(
        '/api/v1/proposals/'.($proposal ?? $this->proposal->id).'/decline',
        [],
        $key === null ? [] : ['Idempotency-Key' => $key === 'new' ? (string) Str::uuid() : $key],
    );
    Sanctum::actingAs($this->scene->customer);
});

function nothingDeclined(ProposalScene $scene): void
{
    $visit = $scene->fresh();
    expect($visit->status->value)->toBe('scheduled')
        ->and($visit->pro_id)->toBe($scene->pro->id)
        ->and($visit->version)->toBe(2)
        ->and($scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and(DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->count())->toBe(0)
        ->and(DB::table('idempotency_keys')->count())->toBe(0);
}

it('keeps the date, removes the pro and looks for another one', function () {
    ($this->decline)()
        ->assertOk()
        ->assertJsonPath('data.id', $this->scene->visit->id)
        ->assertJsonPath('data.status', 'needs_pro')
        ->assertJsonPath('data.status_label', 'Looking for a pro')
        ->assertJsonPath('data.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('data.window', ['start' => '2026-12-24', 'end' => '2026-12-25', 'label' => 'Dec 24 to 25'])
        ->assertJsonPath('data.pro', null)
        ->assertJsonPath('data.last_move', null)
        ->assertJsonPath('data.proposal.status', 'declined')
        ->assertJsonPath('data.notice', [
            'code' => 'looking_for_pro',
            'label' => 'You asked for another pro. Thursday, December 24 stays booked while we look for one.',
        ])
        ->assertJsonPath('data.allowed_actions', ['request_person'])
        ->assertJsonPath('data.blocked_actions', [[
            'action' => 'change_date',
            'code' => 'looking_for_pro',
            'label' => 'We’re looking for another pro. You can change the date once one takes the visit.',
        ]]);

    $visit = $this->scene->fresh();
    $proposal = $this->proposal->fresh();
    expect($visit->version)->toBe(3)
        ->and($visit->pro_id)->toBeNull()
        ->and($proposal->status->value)->toBe('declined')
        ->and($proposal->accepted_date)->toBeNull()
        ->and($proposal->closed_at->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z');
});

it('shows the same notice in the customer\'s list', function () {
    ($this->decline)()->assertOk();

    $this->getJson('/api/v1/visits')->assertJsonPath('data.0.notice.code', 'looking_for_pro');
});

it('releases every held day and the pro\'s original day', function () {
    ($this->decline)()->assertOk();

    expect($this->scene->booked())->toBe([]);
});

it('writes Reschedule Declined with the customer\'s brand', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    $proposal = $scene->propose();
    Sanctum::actingAs($scene->customer);
    $this->travel(45)->minutes();

    ($this->decline)(proposal: $proposal->id)->assertOk();

    $event = DB::table('analytics_events')->where('name', 'Reschedule Declined')->sole();
    expect($event->user_id)->toBe($scene->customer->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe(['visit_id' => $scene->visit->id, 'minutes_open' => 45]);
});

it('takes the visit off the released pro\'s list', function () {
    ($this->decline)()->assertOk();

    Sanctum::actingAs($this->scene->pro);
    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertNotFound();
    $this->getJson('/api/v1/visits')->assertJsonPath('data', []);
});

it('answers 409 proposal_closed with the current visit when the proposal was closed first', function (string $status) {
    $this->proposal->update(['status' => $status, 'closed_at' => now()]);

    ($this->decline)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['code' => 'proposal_closed', 'title' => 'These dates are closed, so nothing moved.'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.status', 'scheduled');

    nothingDeclined($this->scene);
})->with(['withdrawn', 'accepted', 'declined', 'expired']);

it('answers 409 proposal_closed once the deadline has passed', function () {
    $this->travelTo('2026-12-18 18:00:00');

    ($this->decline)()->assertConflict()->assertJson(['code' => 'proposal_closed']);

    nothingDeclined($this->scene);
});

it('answers an accept after the decline with 409 and the visit looking for a pro', function () {
    ($this->decline)()->assertOk();

    $this->postJson("/api/v1/proposals/{$this->proposal->id}/accept", ['option_id' => ProposalScene::option($this->proposal, '2026-12-26')], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertConflict()
        ->assertJson(['code' => 'proposal_closed'])
        ->assertJsonPath('visit.status', 'needs_pro');
});

it('needs an Idempotency-Key, and replays a retry with the same key', function () {
    ($this->decline)(key: null)->assertBadRequest()->assertJson(['code' => 'idempotency_key_required']);
    nothingDeclined($this->scene);

    $key = (string) Str::uuid();
    $first = ($this->decline)(key: $key)->assertOk();
    $retry = ($this->decline)(key: $key)->assertOk()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json())
        ->and($this->scene->fresh()->version)->toBe(3)
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Declined')->count())->toBe(1);
});

it('lets only the visit\'s customer decline', function () {
    Sanctum::actingAs($this->scene->pro);
    ($this->decline)()->assertForbidden()->assertJson(['code' => 'wrong_role']);

    Sanctum::actingAs(User::factory()->create());
    ($this->decline)()->assertNotFound()->assertJson(['code' => 'not_found']);

    nothingDeclined($this->scene);
});

it('keeps everything as it was when the server fails during the change', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->decline)()->assertServerError()->assertJson(['code' => 'server_error'])->assertDontSee('analytics is down');

    expect($this->proposal->fresh()->status->value)->toBe('pending');
    nothingDeclined($this->scene);
});

it('declines in one transaction of its own', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    expect(fn () => app(DeclineProposal::class)->handle($this->proposal, $this->scene->customer))
        ->toThrow(RuntimeException::class, 'analytics is down');

    expect($this->proposal->fresh()->status->value)->toBe('pending');
    nothingDeclined($this->scene);
});

it('still takes the answer after reschedule-handshake is turned off (rollback)', function () {
    Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class);
    config(['patchwell.flags.reschedule_handshake' => false]);

    ($this->decline)()->assertOk()->assertJsonPath('data.status', 'needs_pro');
});
