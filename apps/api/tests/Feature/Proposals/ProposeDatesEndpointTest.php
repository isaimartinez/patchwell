<?php

use App\Analytics\Analytics;
use App\Features\ProMove;
use App\Features\RescheduleHandshake;
use App\Models\ProDay;
use App\Models\RescheduleProposal;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// `POST /visits/{visit}/proposals` (#17, rules 2 and 4 to 9, row 5 for the pro). "Now" is
// Thursday, December 17, 2026 at 12:00 in Mexico City. Morgan's visit with Dana is on Thursday,
// December 24, window to the 25th. Dana works every day from the 17th to January 8, with room
// for three; the 24th counts this visit.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->day = fn (string $date, ?ProposalScene $scene = null) => 'pd_'.($scene ?? $this->scene)->days[$date]->id;
    $this->propose = fn (array $body = [], ?string $key = 'new', ?ProposalScene $scene = null) => $this->postJson(
        '/api/v1/visits/'.($scene ?? $this->scene)->visit->id.'/proposals',
        $body + [
            'option_ids' => [($this->day)('2026-12-26', $scene), ($this->day)('2026-12-28', $scene)],
            'reason' => 'equipment',
            'note' => 'Mower is in the shop until Saturday.',
        ],
        $key === null ? [] : ['Idempotency-Key' => $key === 'new' ? (string) Str::uuid() : $key],
    );
    Sanctum::actingAs($this->scene->pro);
});

/** Nothing changed since the scene was made: no proposal, the visit, the days, the events, the keys and the notices. */
function proposedNothing(ProposalScene $scene, int $version = 1, array $booked = ['2026-12-24' => 1], int $proposals = 0): void
{
    $visit = $scene->fresh();
    expect(RescheduleProposal::query()->count())->toBe($proposals)
        ->and($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->version)->toBe($version)
        ->and($scene->booked())->toBe($booked)
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Proposed')->count())->toBe($proposals)
        ->and(DB::table('idempotency_keys')->count())->toBe(0)
        ->and(DB::table('notifications')->count())->toBe(0);
}

it('offers the dates and answers 201 with the visit, its proposal in the pro\'s words (row 5)', function () {
    $response = ($this->propose)()
        ->assertCreated()
        ->assertJsonPath('data.id', $this->scene->visit->id)
        ->assertJsonPath('data.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('data.last_move', null)
        ->assertJsonPath('data.notice', ['code' => 'answer_needed', 'label' => 'Waiting for Morgan'])
        ->assertJsonPath('data.allowed_actions', ['withdraw_proposal'])
        ->assertJsonPath('data.blocked_actions.*.code', ['proposal_open', 'proposal_open']);

    $proposal = RescheduleProposal::query()->sole();
    expect($response->json('data.proposal'))->toBe([
        'id' => $proposal->id,
        'status' => 'pending',
        'title' => 'Dates sent. Thursday, December 24 is still yours.',
        'reason' => ['code' => 'equipment', 'label' => 'Equipment problem'],
        'note' => 'Mower is in the shop until Saturday.',
        'expires_at' => '2026-12-18T18:00:00Z',
        'expires_label' => 'Morgan has until Friday, December 18, 12:00 pm.',
        'no_answer_label' => 'With no answer, this visit goes to another pro.',
        'decline_label' => 'If Morgan asks for another pro, this visit leaves your list.',
        'withdraw_label' => 'I can make Thursday, December 24 after all',
        'options' => [
            ['id' => ProposalScene::option($proposal, '2026-12-26'), 'date' => '2026-12-26', 'label' => 'Saturday, December 26', 'parts' => ['weekday' => 'Sat', 'day' => '26', 'month' => 'December']],
            ['id' => ProposalScene::option($proposal, '2026-12-28'), 'date' => '2026-12-28', 'label' => 'Monday, December 28', 'parts' => ['weekday' => 'Mon', 'day' => '28', 'month' => 'December']],
        ],
    ]);

    // Both days are held for the customer, and the visit's day is still the pro's.
    $visit = $this->scene->fresh();
    expect($this->scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and($visit->version)->toBe(2)
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($visit->pro_tried_at?->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z');
});

it('shows the customer the same proposal in the customer\'s words, with nothing to withdraw', function () {
    ($this->propose)()->assertCreated();
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.proposal.title', 'Dana can’t make Thursday, December 24')
        ->assertJsonPath('data.proposal.expires_label', 'Answer by Friday, December 18, 12:00 pm.')
        ->assertJsonPath('data.proposal.withdraw_label', null)
        ->assertJsonPath('data.allowed_actions', ['accept_proposal', 'decline_proposal', 'request_person']);
});

it('writes Reschedule Proposed with the pro\'s brand, in the same change', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    Sanctum::actingAs($scene->pro);

    ($this->propose)(scene: $scene)->assertCreated();

    $event = DB::table('analytics_events')->sole();
    expect($event->name)->toBe('Reschedule Proposed')
        ->and($event->user_id)->toBe($scene->pro->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe([
            'visit_id' => $scene->visit->id,
            'original_date' => '2026-12-24',
            'reason' => 'equipment',
            'options_count' => 2,
            'hours_to_visit' => 166,
        ]);
});

it('tells the customer, once, how many dates there are and until when', function (array $dates, string $body) {
    ($this->propose)(['option_ids' => array_map(fn (string $date) => ($this->day)($date), $dates)])->assertCreated();

    $notice = DB::table('notifications')->sole();
    expect($notice->notifiable_id)->toBe($this->scene->customer->id)
        ->and(json_decode($notice->data, true))->toBe([
            'code' => 'dates_offered',
            'title' => 'Dana can’t make Thursday, December 24',
            'body' => $body,
            'visit_id' => $this->scene->visit->id,
        ]);
})->with([
    'two dates' => [['2026-12-26', '2026-12-28'], 'Pick one of two dates by Friday, December 18, 12:00 pm.'],
    'three dates' => [['2026-12-26', '2026-12-27', '2026-12-28'], 'Pick one of three dates by Friday, December 18, 12:00 pm.'],
    'one date' => [['2026-12-26'], 'Dana offered Saturday, December 26. Answer by Friday, December 18, 12:00 pm.'],
]);

it('keeps the time of the pro\'s first attempt on a second proposal', function () {
    ($this->propose)()->assertCreated();
    RescheduleProposal::query()->update(['status' => 'withdrawn', 'closed_at' => now()]);
    ProDay::query()->whereIn('date', ['2026-12-26', '2026-12-28'])->update(['booked' => 0]);
    $this->travelTo('2026-12-17 20:00:00');

    ($this->propose)(['option_ids' => [($this->day)('2026-12-27')]])->assertCreated();

    expect($this->scene->fresh()->pro_tried_at?->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z');
});

// Rule 7's table (design, section 3) through the endpoint, at a frozen clock. The same local hours
// in two zones give two different instants, so the deadline is the property's, not the server's.
it('sets the deadline of rule 7 in the property\'s zone', function (string $proposedAt, string $first, string $deadline, string $label, string $zone) {
    $scene = ProposalScene::make(timezone: $zone);
    $this->travelTo(CarbonImmutable::parse($proposedAt, $zone));
    Sanctum::actingAs($scene->pro);

    ($this->propose)(['option_ids' => [($this->day)($first, $scene), ($this->day)('2026-12-28', $scene)]], scene: $scene)
        ->assertCreated()
        ->assertJsonPath('data.proposal.expires_at', CarbonImmutable::parse($deadline, $zone)->utc()->toIso8601ZuluString())
        ->assertJsonPath('data.proposal.expires_label', "Morgan has until {$label}.");
})->with([
    'Monday 15:00, first offered Saturday: 24 hours' => ['2026-12-21 15:00', '2026-12-26', '2026-12-22 15:00', 'Tuesday, December 22, 3:00 pm'],
    'Monday 15:00, first offered Tuesday: 10:00 on it' => ['2026-12-21 15:00', '2026-12-22', '2026-12-22 10:00', 'Tuesday, December 22, 10:00 am'],
    'Wednesday 22:00: 10:00 on the visit day' => ['2026-12-23 22:00', '2026-12-26', '2026-12-24 10:00', 'Thursday, December 24, 10:00 am'],
    'Thursday 09:30: never less than two hours' => ['2026-12-24 09:30', '2026-12-26', '2026-12-24 11:30', 'Thursday, December 24, 11:30 am'],
])->with(['America/Mexico_City', 'America/New_York']);

it('answers 409 proposal_already_open while the visit has one open, and changes nothing', function () {
    ($this->propose)()->assertCreated();
    DB::table('idempotency_keys')->delete();
    DB::table('notifications')->delete();

    ($this->propose)(['option_ids' => [($this->day)('2026-12-27')]])
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['code' => 'proposal_already_open', 'title' => 'This visit already has dates waiting for an answer.'])
        ->assertJsonPath('visit.proposal.status', 'pending');

    proposedNothing($this->scene, 2, ['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1], 1);
});

it('answers 409 proposal_limit_reached once the pro made two, withdrawn ones included (row 11)', function () {
    $this->scene->twoWithdrawn();

    ($this->propose)()
        ->assertConflict()
        ->assertJson(['code' => 'proposal_limit_reached'])
        ->assertJsonPath('visit.blocked_actions.0.code', 'proposal_limit_reached');

    expect(RescheduleProposal::query()->where('status', 'pending')->count())->toBe(0)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1])
        ->and($this->scene->fresh()->version)->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(0);
});

it('answers 409 option_unavailable for a day that cannot be offered, and changes nothing', function (Closure $ids) {
    $kai = User::factory()->pro()->create();
    $this->kaisDay = ProDay::factory()->create(['pro_id' => $kai->id, 'date' => '2026-12-26', 'capacity' => 3, 'booked' => 0]);
    $this->scene->days['2026-12-27']->update(['booked' => 3]);

    ($this->propose)(['option_ids' => $ids->call($this)])
        ->assertConflict()
        ->assertJson(['code' => 'option_unavailable'])
        ->assertJsonPath('visit.proposal', null);

    proposedNothing($this->scene, booked: ['2026-12-24' => 1, '2026-12-27' => 3]);
})->with([
    'a day inside the window, which a move takes' => [fn () => [($this->day)('2026-12-25')]],
    'a full day' => [fn () => [($this->day)('2026-12-26'), ($this->day)('2026-12-27')]],
    'the visit\'s own date' => [fn () => [($this->day)('2026-12-24')]],
    'today' => [fn () => [($this->day)('2026-12-17')]],
    'more than 14 days after the visit' => [fn () => [($this->day)('2027-01-08')]],
    'another pro\'s day' => [fn () => ['pd_'.$this->kaisDay->id]],
    'a made-up day' => [fn () => ['pd_01kcq3w0x7tbmissing0000000']],
]);

it('answers 409 visit_not_movable when the pro cannot offer dates now, and changes nothing', function (Closure $arrange) {
    $arrange->call($this);

    ($this->propose)()
        ->assertConflict()
        ->assertJson(['code' => 'visit_not_movable'])
        ->assertJsonPath('visit.id', $this->scene->visit->id);

    proposedNothing($this->scene);
})->with([
    'the handshake off for this pro' => [fn () => Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class)],
    'the handshake switched off' => [fn () => config(['patchwell.flags.reschedule_handshake' => false])],
    'at 12:00 on the visit day' => [fn () => $this->travelTo('2026-12-24 18:00:00')],
    'the date passed' => [fn () => $this->travelTo('2026-12-25 18:00:00')],
]);

it('answers 409 visit_not_movable while a late proposal waits for its expiry', function () {
    $this->scene->propose(['2026-12-26']);
    $this->travelTo('2026-12-18 18:00:00');

    ($this->propose)(['option_ids' => [($this->day)('2026-12-28')]])->assertConflict()->assertJson(['code' => 'visit_not_movable']);

    expect(RescheduleProposal::query()->count())->toBe(1);
});

it('needs one to three different pd_ ids, a reason from the list, and a note of at most 280 characters, required for other', function (array $body, string $field) {
    ($this->propose)($body)
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors($field);

    proposedNothing($this->scene);
})->with([
    'no ids' => [['option_ids' => []], 'option_ids'],
    'not a list' => [['option_ids' => 'pd_x'], 'option_ids'],
    'four ids' => [['option_ids' => ['pd_a', 'pd_b', 'pd_c', 'pd_d']], 'option_ids'],
    'the same id twice' => [['option_ids' => ['pd_a', 'pd_a']], 'option_ids.0'],
    'a po_ id' => [['option_ids' => ['po_a']], 'option_ids.0'],
    'an id that is not a string' => [['option_ids' => [12]], 'option_ids.0'],
    'no reason' => [['reason' => null], 'reason'],
    'a reason not in the list' => [['reason' => 'tired'], 'reason'],
    'a note of 281 characters' => [['note' => str_repeat('a', 281)], 'note'],
    'other with no note' => [['reason' => 'other', 'note' => null], 'note'],
]);

it('takes three days, a note of exactly 280 characters, and other with a note', function () {
    ($this->propose)([
        'option_ids' => [($this->day)('2026-12-26'), ($this->day)('2026-12-27'), ($this->day)('2026-12-28')],
        'reason' => 'other',
        'note' => str_repeat('a', 280),
    ])->assertCreated()->assertJsonPath('data.proposal.reason.code', 'other');
});

it('lets only the visit\'s pro offer dates, while the pro has pro-move', function (Closure $actor, int $status, string $code) {
    Sanctum::actingAs($actor->call($this));

    ($this->propose)()->assertStatus($status)->assertJson(['code' => $code]);

    proposedNothing($this->scene);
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

it('needs an Idempotency-Key', function () {
    ($this->propose)(key: null)->assertBadRequest()->assertJson(['code' => 'idempotency_key_required']);

    proposedNothing($this->scene);
});

it('replays a retry with the same key, and offers the dates and tells the customer once', function () {
    $key = (string) Str::uuid();
    $first = ($this->propose)(key: $key)->assertCreated();

    $retry = ($this->propose)(key: $key)->assertCreated()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json())
        ->and(RescheduleProposal::query()->count())->toBe(1)
        ->and($this->scene->fresh()->version)->toBe(2)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and(DB::table('notifications')->count())->toBe(1);
});

it('keeps everything as it was, with no notice, when the server fails during the change', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->propose)()->assertServerError()->assertJson(['code' => 'server_error']);

    proposedNothing($this->scene);
});
