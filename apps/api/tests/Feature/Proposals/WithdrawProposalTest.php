<?php

use App\Analytics\Analytics;
use App\Features\ProMove;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// `POST /proposals/{proposal}/withdraw` (#17, row 9, rule 11). "Now" is Thursday, December 17,
// 2026 at 12:00 in Mexico City. Dana cannot make Thursday, December 24, offers Saturday the 26th
// and Monday the 28th, and then finds she can make the 24th after all.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $this->withdraw = fn (?string $key = 'new', ?string $proposal = null) => $this->postJson(
        '/api/v1/proposals/'.($proposal ?? $this->proposal->id).'/withdraw',
        [],
        $key === null ? [] : ['Idempotency-Key' => $key === 'new' ? (string) Str::uuid() : $key],
    );
    $this->keptNotices = fn () => DB::table('notifications')->where('data', 'like', '%pro_kept_date%')->get();
    Sanctum::actingAs($this->scene->pro);
});

/** Nothing withdrawn: the proposal is open, its days held, and nobody was told. */
function nothingWithdrawn(ProposalScene $scene): void
{
    $visit = $scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->pro_id)->toBe($scene->pro->id)
        ->and($visit->version)->toBe(2)
        ->and($scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Withdrawn')->count())->toBe(0)
        ->and(DB::table('idempotency_keys')->count())->toBe(0)
        ->and(DB::table('notifications')->where('data', 'like', '%pro_kept_date%')->count())->toBe(0);
}

it('closes the dates, keeps the visit on its date with its pro, and answers with the visit (row 9)', function () {
    ($this->withdraw)()
        ->assertOk()
        ->assertJsonPath('data.id', $this->scene->visit->id)
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('data.window', ['start' => '2026-12-24', 'end' => '2026-12-25', 'label' => 'Dec 24 to 25'])
        ->assertJsonPath('data.last_move', null)
        ->assertJsonPath('data.proposal.status', 'withdrawn')
        // A closed proposal is history: no "still yours", nothing left to withdraw.
        ->assertJsonPath('data.proposal.title', 'You offered other days for Thursday, December 24')
        ->assertJsonPath('data.proposal.withdraw_label', null)
        ->assertJsonPath('data.notice', ['code' => 'pro_kept_date', 'label' => 'You kept Thursday, December 24. The dates you offered are closed.'])
        // One of two proposals used: both pro actions are back.
        ->assertJsonPath('data.allowed_actions', ['move_inside_window', 'propose_dates'])
        ->assertJsonPath('data.blocked_actions', []);

    $visit = $this->scene->fresh();
    $proposal = $this->proposal->fresh();
    expect($visit->version)->toBe(3)
        ->and($visit->pro_id)->toBe($this->scene->pro->id)
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($proposal->status->value)->toBe('withdrawn')
        ->and($proposal->closed_at?->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z');
});

it('gives back the held days, and keeps the visit\'s own', function () {
    ($this->withdraw)()->assertOk();

    expect($this->scene->booked())->toBe(['2026-12-24' => 1]);
});

it('writes Reschedule Withdrawn with the pro\'s brand and how long the dates were open', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    $proposal = $scene->propose();
    Sanctum::actingAs($scene->pro);
    $this->travel(45)->minutes();

    ($this->withdraw)(proposal: $proposal->id)->assertOk();

    $event = DB::table('analytics_events')->where('name', 'Reschedule Withdrawn')->sole();
    expect($event->user_id)->toBe($scene->pro->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe(['visit_id' => $scene->visit->id, 'minutes_open' => 45]);
});

it('tells the customer, who sees the date stand (row 9)', function () {
    ($this->withdraw)()->assertOk();

    $notice = ($this->keptNotices)()->sole();
    expect($notice->notifiable_id)->toBe($this->scene->customer->id)
        ->and(json_decode($notice->data, true))->toBe([
            'code' => 'pro_kept_date',
            'title' => 'Dana can make it after all',
            'body' => 'Thursday, December 24 stands.',
            'visit_id' => $this->scene->visit->id,
        ]);

    Sanctum::actingAs($this->scene->customer);
    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.notice', ['code' => 'pro_kept_date', 'label' => 'Dana can make it after all. Thursday, December 24 stands.'])
        ->assertJsonPath('data.proposal.withdraw_label', null)
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person']);
});

it('shows no pro_kept_date while the visit\'s pro has no pro-move, since the app on main cannot draw it', function () {
    ($this->withdraw)()->assertOk();
    config(['patchwell.flags.pro_move' => false]);
    Feature::flushCache();

    foreach ([$this->scene->customer, $this->scene->pro] as $viewer) {
        Sanctum::actingAs($viewer);
        $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk()->assertJsonPath('data.notice', null);
        expect(array_column($this->getJson('/api/v1/visits')->assertOk()->json('data'), 'notice'))->each->toBeNull();
    }
});

it('reads a proposal past its deadline as closed to the pro, before #18 marks it expired', function () {
    $this->travelTo($this->proposal->expires_at->addMinute());

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.proposal.status', 'pending')
        ->assertJsonPath('data.proposal.title', 'You offered other days for Thursday, December 24')
        ->assertJsonPath('data.proposal.withdraw_label', null)
        ->assertJsonPath('data.allowed_actions', []);
});

it('drops the notice once the visit leaves the kept date', function () {
    ($this->withdraw)()->assertOk();

    $this->postJson("/api/v1/visits/{$this->scene->visit->id}/move", ['option_id' => 'pd_'.$this->scene->days['2026-12-25']->id, 'reason' => 'weather'], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertOk()
        ->assertJsonPath('data.notice', null);
});

it('allows offering dates again until the second proposal, withdrawn ones included (row 11)', function () {
    ($this->withdraw)()->assertOk();

    $this->postJson("/api/v1/visits/{$this->scene->visit->id}/proposals", [
        'option_ids' => ['pd_'.$this->scene->days['2026-12-27']->id],
        'reason' => 'weather',
    ], ['Idempotency-Key' => (string) Str::uuid()])->assertCreated();
    $second = $this->scene->fresh()->proposal;

    ($this->withdraw)(proposal: $second?->id)
        ->assertOk()
        ->assertJsonPath('data.allowed_actions', ['move_inside_window'])
        ->assertJsonPath('data.blocked_actions.0.action', 'propose_dates')
        ->assertJsonPath('data.blocked_actions.0.code', 'proposal_limit_reached');

    expect($this->scene->booked())->toBe(['2026-12-24' => 1])
        ->and($this->scene->fresh()->version)->toBe(5);
});

it('answers 409 proposal_closed with the current visit when the proposal was closed first', function (string $status) {
    $this->proposal->update(['status' => $status, 'closed_at' => now()]);

    ($this->withdraw)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['code' => 'proposal_closed', 'title' => 'These dates are closed, so nothing moved.'])
        ->assertJsonPath('visit.id', $this->scene->visit->id);

    nothingWithdrawn($this->scene);
})->with(['withdrawn', 'accepted', 'declined', 'expired']);

it('answers 409 proposal_closed once the deadline has passed, leaving it for the expiry', function () {
    $this->travelTo('2026-12-18 18:00:00');

    ($this->withdraw)()->assertConflict()->assertJson(['code' => 'proposal_closed']);

    nothingWithdrawn($this->scene);
    expect($this->proposal->fresh()->status->value)->toBe('pending');
});

it('answers a second withdraw with 409 proposal_closed', function () {
    ($this->withdraw)()->assertOk();

    ($this->withdraw)()->assertConflict()->assertJson(['code' => 'proposal_closed'])->assertJsonPath('visit.proposal.status', 'withdrawn');

    expect(DB::table('analytics_events')->where('name', 'Reschedule Withdrawn')->count())->toBe(1);
});

it('answers the customer\'s accept after the withdraw with 409 proposal_closed', function () {
    ($this->withdraw)()->assertOk();
    Sanctum::actingAs($this->scene->customer);

    $this->postJson("/api/v1/proposals/{$this->proposal->id}/accept", ['option_id' => ProposalScene::option($this->proposal, '2026-12-26')], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertConflict()
        ->assertJson(['code' => 'proposal_closed'])
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');
});

it('lets only the visit\'s pro withdraw, while the pro has pro-move', function (Closure $actor, int $status, string $code) {
    Sanctum::actingAs($actor->call($this));

    ($this->withdraw)()->assertStatus($status)->assertJson(['code' => $code]);

    nothingWithdrawn($this->scene);
})->with([
    'the customer' => [fn () => $this->scene->customer, 403, 'wrong_role'],
    'the pro, with pro-move switched off' => [function () {
        config(['patchwell.flags.pro_move' => false]);

        return $this->scene->pro;
    }, 403, 'wrong_role'],
    'the pro, with pro-move off for them' => [function () {
        Feature::for($this->scene->pro)->deactivate(ProMove::class);

        return $this->scene->pro;
    }, 403, 'wrong_role'],
    'another pro' => [fn () => User::factory()->pro()->create(), 404, 'not_found'],
    'another customer' => [fn () => User::factory()->create(), 404, 'not_found'],
]);

it('needs an Idempotency-Key, and replays a retry with the same key', function () {
    ($this->withdraw)(key: null)->assertBadRequest()->assertJson(['code' => 'idempotency_key_required']);
    nothingWithdrawn($this->scene);

    $key = (string) Str::uuid();
    $first = ($this->withdraw)(key: $key)->assertOk();
    $retry = ($this->withdraw)(key: $key)->assertOk()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json())
        ->and($this->scene->fresh()->version)->toBe(3)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1])
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Withdrawn')->count())->toBe(1)
        ->and(($this->keptNotices)())->toHaveCount(1);
});

it('keeps everything as it was, with no notice, when the server fails during the change', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->withdraw)()->assertServerError()->assertJson(['code' => 'server_error']);

    nothingWithdrawn($this->scene);
    expect($this->proposal->fresh()->status->value)->toBe('pending');
});
