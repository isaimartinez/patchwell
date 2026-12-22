<?php

use App\Analytics\Analytics;
use App\Features\RescheduleHandshake;
use App\Models\ProDay;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// `POST /visits/{visit}/move` for the visit's pro (#17, rules 3, 5, 8 and 12, row 3). "Now" is
// Thursday, December 17, 2026 at 12:00 in Mexico City. Morgan's visit with Dana is on Thursday,
// December 24, window to the 25th. Dana works every day from the 17th to January 8, with room
// for three; the 24th counts this visit.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->day = fn (string $date) => 'pd_'.$this->scene->days[$date]->id;
    $this->move = fn (array $body = [], ?string $key = 'new') => $this->postJson(
        '/api/v1/visits/'.$this->scene->visit->id.'/move',
        $body + ['option_id' => ($this->day)('2026-12-25'), 'reason' => 'weather', 'note' => 'Storms all day Thursday.'],
        $key === null ? [] : ['Idempotency-Key' => $key === 'new' ? (string) Str::uuid() : $key],
    );
    Sanctum::actingAs($this->scene->pro);
});

/** Nothing changed since the scene was made: the visit, the days, the events, the keys and the notices. */
function proMovedNothing(ProposalScene $scene, int $version = 1, array $booked = ['2026-12-24' => 1]): void
{
    $visit = $scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->window_start->toDateString())->toBe('2026-12-24')
        ->and($visit->window_end->toDateString())->toBe('2026-12-25')
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($visit->version)->toBe($version)
        ->and($visit->last_move)->toBeNull()
        // A proposal made in the scene is the pro's first attempt, and tells the customer (#17, PR B).
        ->and($visit->pro_tried_at === null)->toBe($version === 1)
        ->and($scene->booked())->toBe($booked)
        ->and(DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->count())->toBe(0)
        ->and(DB::table('idempotency_keys')->count())->toBe(0)
        ->and(DB::table('notifications')->where('data', 'not like', '%dates_offered%')->count())->toBe(0);
}

it('moves the visit inside the window at once, keeping the window, and answers with the moved visit (row 3)', function () {
    ($this->move)()
        ->assertOk()
        ->assertJsonPath('data.id', $this->scene->visit->id)
        ->assertJsonPath('data.scheduled_date', ['date' => '2026-12-25', 'label' => 'Friday, December 25'])
        ->assertJsonPath('data.window', ['start' => '2026-12-24', 'end' => '2026-12-25', 'label' => 'Dec 24 to 25'])
        ->assertJsonPath('data.customer.first_name', 'Morgan')
        ->assertJsonPath('data.last_move', [
            'from' => ['date' => '2026-12-24', 'label' => 'Thursday, December 24'],
            'from_label' => 'Moved from Thu 24',
            'to' => ['date' => '2026-12-25', 'label' => 'Friday, December 25'],
            'by' => 'pro',
            'reason' => ['code' => 'weather', 'label' => 'Bad weather'],
            'note' => 'Storms all day Thursday.',
            'inside_window' => true,
            'picked_offer' => false,
            'at' => '2026-12-17T18:00:00Z',
        ])
        ->assertJsonPath('data.allowed_actions', ['move_inside_window', 'propose_dates'])
        ->assertJsonPath('data.blocked_actions', []);

    $visit = $this->scene->fresh();
    expect($visit->version)->toBe(2)
        // The pro tried, so the original date stays where it was from now on.
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($visit->pro_tried_at?->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z')
        ->and($this->scene->booked())->toBe(['2026-12-25' => 1]);
});

it('writes Visit Moved by the pro, with the pro\'s brand, in the same change', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    Sanctum::actingAs($scene->pro);

    $this->postJson("/api/v1/visits/{$scene->visit->id}/move", ['option_id' => 'pd_'.$scene->days['2026-12-25']->id, 'reason' => 'running_behind'], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertOk()
        ->assertJsonPath('data.last_move.note', null);

    $event = DB::table('analytics_events')->sole();
    expect($event->name)->toBe('Visit Moved')
        ->and($event->user_id)->toBe($scene->pro->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe([
            'visit_id' => $scene->visit->id,
            'original_date' => '2026-12-24',
            'from' => '2026-12-24',
            'to' => '2026-12-25',
            'initiated_by' => 'pro',
            'inside_window' => true,
            'reason' => 'running_behind',
            'via' => 'buttons',
        ]);
});

it('tells the customer, who sees the move and why (row 3)', function () {
    ($this->move)()->assertOk();

    $notice = DB::table('notifications')->sole();
    expect($notice->notifiable_id)->toBe($this->scene->customer->id)
        ->and(json_decode($notice->data, true))->toBe([
            'code' => 'moved_by_pro',
            'title' => 'Dana moved your visit to Friday, December 25',
            'body' => 'It’s still inside your window. Bad weather: “Storms all day Thursday.”',
            'visit_id' => $this->scene->visit->id,
        ]);

    Sanctum::actingAs($this->scene->customer);
    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.last_move.by', 'pro')
        ->assertJsonPath('data.last_move.inside_window', true)
        ->assertJsonPath('data.last_move.reason.label', 'Bad weather')
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person']);
});

it('answers 409 approval_required for a day outside the window, and changes nothing', function () {
    ($this->move)(['option_id' => ($this->day)('2026-12-26')])
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'approval_required', 'title' => 'This day is outside the customer’s window, so it needs their answer.'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');

    proMovedNothing($this->scene);
});

it('answers 409 option_unavailable for a day the pro\'s list would not show, and changes nothing', function (Closure $option, bool $handshake = true) {
    if (! $handshake) {
        Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class);
    }
    $kai = User::factory()->pro()->create();
    $this->kaisDay = ProDay::factory()->create(['pro_id' => $kai->id, 'date' => '2026-12-25', 'capacity' => 3, 'booked' => 0]);

    ($this->move)(['option_id' => $option->call($this)])
        ->assertConflict()
        ->assertJson(['code' => 'option_unavailable'])
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');

    proMovedNothing($this->scene);
})->with([
    'more than 14 days after the visit' => [fn () => ($this->day)('2027-01-08')],
    'the visit\'s own date' => [fn () => ($this->day)('2026-12-24')],
    'today' => [fn () => ($this->day)('2026-12-17')],
    'another pro\'s day' => [fn () => 'pd_'.$this->kaisDay->id],
    'a made-up day' => [fn () => 'pd_01kcq3w0x7tbmissing0000000'],
    'an unknown prefix' => [fn () => 'xx_'.$this->scene->days['2026-12-25']->id],
    'a day outside the window with the handshake off' => [fn () => ($this->day)('2026-12-26'), false],
]);

it('answers 409 option_unavailable for an offered date, which only the customer can pick', function () {
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $proposal->update(['status' => 'withdrawn', 'closed_at' => now()]);

    ($this->move)(['option_id' => ProposalScene::option($proposal, '2026-12-26')])
        ->assertConflict()
        ->assertJson(['code' => 'option_unavailable']);
});

it('answers 409 option_unavailable when the inside day filled up', function () {
    $this->scene->days['2026-12-25']->update(['booked' => 3]);

    ($this->move)()->assertConflict()->assertJson(['code' => 'option_unavailable']);

    proMovedNothing($this->scene, booked: ['2026-12-24' => 1, '2026-12-25' => 3]);
});

it('answers 409 visit_not_movable when the pro cannot move it now', function (Closure $arrange, array $booked = ['2026-12-24' => 1], int $version = 1) {
    $arrange->call($this);

    ($this->move)()->assertConflict()->assertJson(['code' => 'visit_not_movable']);

    proMovedNothing($this->scene, $version, $booked);
})->with([
    'at 12:00 on the visit day' => [fn () => $this->travelTo('2026-12-24 18:00:00')],
    'with a proposal open' => [fn () => $this->scene->propose(['2026-12-26', '2026-12-28']), ['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1], 2],
]);

it('still moves inside the window once two proposals were used, and with the handshake off', function (Closure $arrange) {
    $arrange->call($this);

    ($this->move)()->assertOk()->assertJsonPath('data.scheduled_date.date', '2026-12-25');
})->with([
    'row 11' => [fn () => $this->scene->twoWithdrawn()],
    'the handshake off for this pro' => [fn () => Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class)],
    'the handshake switched off' => [fn () => config(['patchwell.flags.reschedule_handshake' => false])],
]);

it('keeps the original date when the customer moves the visit after the pro did', function () {
    ($this->move)()->assertOk();

    Sanctum::actingAs($this->scene->customer);
    ($this->move)(['option_id' => ($this->day)('2026-12-27')])
        ->assertOk()
        ->assertJsonPath('data.window', ['start' => '2026-12-27', 'end' => '2026-12-27', 'label' => 'Dec 27'])
        ->assertJsonPath('data.last_move.by', 'customer')
        ->assertJsonPath('data.last_move.reason', null)
        ->assertJsonPath('data.last_move.inside_window', false);

    expect($this->scene->fresh()->original_date->toDateString())->toBe('2026-12-24')
        ->and(json_decode((string) DB::table('analytics_events')->orderByDesc('id')->value('properties'), true))
        ->toMatchArray(['original_date' => '2026-12-24', 'from' => '2026-12-25', 'to' => '2026-12-27', 'initiated_by' => 'customer']);
});

it('keeps the time of the pro\'s first attempt when the pro moves the visit again', function () {
    ($this->move)()->assertOk();

    $this->travelTo('2026-12-17 19:00:00');
    ($this->move)(['option_id' => ($this->day)('2026-12-24')])->assertOk();

    expect($this->scene->fresh()->pro_tried_at?->toIso8601ZuluString())->toBe('2026-12-17T18:00:00Z');
});

it('needs a reason from the list, and a note of at most 280 characters, required for other', function (array $body, string $field) {
    ($this->move)($body)
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors($field);

    proMovedNothing($this->scene);
})->with([
    'no reason' => [['reason' => null], 'reason'],
    'a reason not in the list' => [['reason' => 'tired'], 'reason'],
    'a reason that is not a string' => [['reason' => ['other']], 'reason'],
    'a note of 281 characters' => [['note' => str_repeat('a', 281)], 'note'],
    'other with no note' => [['reason' => 'other', 'note' => null], 'note'],
    'a note that is not a string' => [['note' => ['a']], 'note'],
]);

it('takes a note of exactly 280 characters, and other with a note', function () {
    ($this->move)(['reason' => 'other', 'note' => str_repeat('a', 280)])
        ->assertOk()
        ->assertJsonPath('data.last_move.reason.code', 'other');
});

it('ignores a reason and a note from the customer', function () {
    Sanctum::actingAs($this->scene->customer);

    ($this->move)(['option_id' => ($this->day)('2026-12-26'), 'reason' => 'tired', 'note' => str_repeat('a', 300)])
        ->assertOk()
        ->assertJsonPath('data.last_move.by', 'customer')
        ->assertJsonPath('data.last_move.reason', null)
        ->assertJsonPath('data.last_move.note', null);
});

it('needs an Idempotency-Key', function () {
    ($this->move)(key: null)->assertBadRequest()->assertJson(['code' => 'idempotency_key_required']);

    proMovedNothing($this->scene);
});

it('replays a retry with the same key, and moves the visit and tells the customer once', function () {
    $key = (string) Str::uuid();
    $first = ($this->move)(key: $key)->assertOk();

    $retry = ($this->move)(key: $key)->assertOk()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json())
        ->and($this->scene->fresh()->version)->toBe(2)
        ->and($this->scene->booked())->toBe(['2026-12-25' => 1])
        ->and(DB::table('analytics_events')->where('name', 'Visit Moved')->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(1);
});

it('keeps everything as it was, with no notice, when the server fails during the change', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->move)()->assertServerError()->assertJson(['code' => 'server_error']);

    proMovedNothing($this->scene);
});
