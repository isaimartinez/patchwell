<?php

use App\Actions\MoveVisit;
use App\Analytics\Analytics;
use App\Models\ProDay;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// `POST /visits/{visit}/move`: the customer changes the date (rules 1, 2, 10, 11 and 12, row 4).
// "Now" is Thursday, December 17, 2026 at 12:00 in Mexico City. Morgan's visit with Dana is on
// Thursday, December 24, window to the 25th. Dana works every day from the 17th to January 8,
// with room for three; the 24th counts this visit.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->day = fn (string $date) => 'pd_'.$this->scene->days[$date]->id;
    $this->move = fn (array $body = [], ?string $key = 'new', ?string $visit = null) => $this->postJson(
        '/api/v1/visits/'.($visit ?? $this->scene->visit->id).'/move',
        $body + ['option_id' => ($this->day)('2026-12-26')],
        $key === null ? [] : ['Idempotency-Key' => $key === 'new' ? (string) Str::uuid() : $key],
    );
    Sanctum::actingAs($this->scene->customer);
});

/** Nothing changed since the scene was made, or since the version given. */
function nothingMovedFrom(ProposalScene $scene, int $version = 1, array $booked = ['2026-12-24' => 1]): void
{
    $visit = $scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->window_start->toDateString())->toBe('2026-12-24')
        ->and($visit->window_end->toDateString())->toBe('2026-12-25')
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($visit->version)->toBe($version)
        ->and($visit->last_move)->toBeNull()
        ->and($scene->booked())->toBe($booked)
        ->and(DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->count())->toBe(0)
        ->and(DB::table('idempotency_keys')->count())->toBe(0);
}

it('moves the visit to the picked day, makes that day the window and answers with the moved visit', function () {
    ($this->move)()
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
            'reason' => null,
            'note' => null,
            'inside_window' => false,
            'picked_offer' => false,
            'at' => '2026-12-17T18:00:00Z',
        ])
        ->assertJsonPath('data.proposal', null)
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person'])
        ->assertJsonPath('data.blocked_actions', []);

    $visit = $this->scene->fresh();
    expect($visit->version)->toBe(2)
        // No pro has tried to move it, so the original date follows the visit.
        ->and($visit->original_date->toDateString())->toBe('2026-12-26');
});

it('takes a place on the new day and gives back the old one', function () {
    ($this->move)()->assertOk();

    expect($this->scene->booked())->toBe(['2026-12-26' => 1]);
});

it('moves a visit whose pro published no day on its date, taking only the new day', function () {
    $this->scene->days['2026-12-24']->delete();

    ($this->move)()->assertOk();

    expect($this->scene->booked())->toBe(['2026-12-26' => 1]);
});

it('writes Visit Moved with the customer\'s brand, in or out of the old window', function (string $to, bool $inside) {
    $scene = ProposalScene::make(brand: 'test_brand');
    Sanctum::actingAs($scene->customer);

    ($this->move)(['option_id' => 'pd_'.$scene->days[$to]->id], visit: $scene->visit->id)->assertOk();

    $event = DB::table('analytics_events')->sole();
    expect($event->name)->toBe('Visit Moved')
        ->and($event->user_id)->toBe($scene->customer->id)
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe([
            'visit_id' => $scene->visit->id,
            'original_date' => $to,
            'from' => '2026-12-24',
            'to' => $to,
            'initiated_by' => 'customer',
            'inside_window' => $inside,
            'reason' => null,
            'via' => 'buttons',
        ]);
})->with([
    'inside the window' => ['2026-12-25', true],
    'outside the window' => ['2026-12-26', false],
]);

it('keeps the original date once the pro has offered dates', function () {
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $this->postJson("/api/v1/proposals/{$proposal->id}/accept", ['option_id' => ProposalScene::option($proposal, '2026-12-26')], ['Idempotency-Key' => (string) Str::uuid()])
        ->assertOk();

    ($this->move)(['option_id' => ($this->day)('2026-12-29')])
        ->assertOk()
        ->assertJsonPath('data.last_move.from.date', '2026-12-26')
        ->assertJsonPath('data.last_move.to.date', '2026-12-29')
        ->assertJsonPath('data.last_move.reason', null)
        // The latest proposal is still the accepted one, but this move is the customer's own.
        ->assertJsonPath('data.proposal.status', 'accepted')
        ->assertJsonPath('data.last_move.picked_offer', false);

    $visit = $this->scene->fresh();
    expect($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($visit->version)->toBe(4)
        ->and($this->scene->booked())->toBe(['2026-12-29' => 1])
        ->and(json_decode((string) DB::table('analytics_events')->where('name', 'Visit Moved')->orderByDesc('id')->value('properties'), true))
        ->toMatchArray(['original_date' => '2026-12-24', 'from' => '2026-12-26', 'to' => '2026-12-29', 'reason' => null]);
});

it('answers 409 option_unavailable and changes nothing when the day filled up', function () {
    $this->scene->days['2026-12-26']->update(['booked' => 3]);

    ($this->move)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'option_unavailable', 'title' => 'That day is not available.'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');

    nothingMovedFrom($this->scene, booked: ['2026-12-24' => 1, '2026-12-26' => 3]);
});

it('answers 409 option_unavailable for a day it would not list', function (Closure $option) {
    $kai = User::factory()->pro()->create();
    $this->kaisDay = ProDay::factory()->create(['pro_id' => $kai->id, 'date' => '2026-12-26', 'capacity' => 3, 'booked' => 0]);

    ($this->move)(['option_id' => $option->call($this)])
        ->assertConflict()
        ->assertJson(['code' => 'option_unavailable'])
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');

    nothingMovedFrom($this->scene);
})->with([
    'another pro\'s day' => [fn () => 'pd_'.$this->kaisDay->id],
    'the visit\'s own date' => [fn () => ($this->day)('2026-12-24')],
    'today' => [fn () => ($this->day)('2026-12-17')],
    'a made-up day' => [fn () => 'pd_01kcq3w0x7tbmissing0000000'],
    'a day\'s id without its prefix' => [fn () => $this->scene->days['2026-12-26']->id],
    'an unknown prefix' => [fn () => 'xx_'.$this->scene->days['2026-12-26']->id],
    'an offer of another visit\'s proposal' => [fn () => ProposalScene::option(ProposalScene::make()->propose(), '2026-12-26')],
]);

it('answers 409 visit_not_movable once changes closed, 48 hours before 10:00 on the visit day (row 2)', function () {
    $this->travelTo('2026-12-22 16:00:00');

    ($this->move)()
        ->assertConflict()
        ->assertJson(['code' => 'visit_not_movable'])
        ->assertJsonPath('visit.blocked_actions.0.code', 'past_cutoff');

    nothingMovedFrom($this->scene);
});

it('answers 409 visit_not_movable when customer-move is switched off', function () {
    config(['patchwell.flags.customer_move' => false]);

    ($this->move)()->assertConflict()->assertJson(['code' => 'visit_not_movable']);

    nothingMovedFrom($this->scene);
});

it('answers 409 visit_not_movable when the visit has no pro (row 7)', function () {
    Visit::query()->whereKey($this->scene->visit->id)->update(['status' => 'needs_pro', 'pro_id' => null]);

    ($this->move)()->assertConflict()->assertJson(['code' => 'visit_not_movable']);

    expect($this->scene->fresh()->version)->toBe(1)
        ->and(DB::table('analytics_events')->count())->toBe(0);
});

it('takes no day with room while a proposal is open: 409 option_unavailable (rule 11)', function () {
    $this->scene->propose(['2026-12-26', '2026-12-28']);

    ($this->move)(['option_id' => ($this->day)('2026-12-27')])
        ->assertConflict()
        ->assertJson(['code' => 'option_unavailable'])
        ->assertJsonPath('visit.proposal.status', 'pending');

    nothingMovedFrom($this->scene, version: 2, booked: ['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1]);
});

it('answers 409 visit_not_movable while a proposal past its deadline waits for #18 to expire it', function () {
    $this->scene->propose(['2026-12-26', '2026-12-28']);
    $this->travelTo('2026-12-18 19:00:00'); // the deadline was 24 hours after the proposal

    ($this->move)(['option_id' => ($this->day)('2026-12-27')])
        ->assertConflict()
        ->assertJson(['code' => 'visit_not_movable']);
    $this->getJson('/api/v1/visits/'.$this->scene->visit->id.'/move-options')
        ->assertConflict()
        ->assertJson(['code' => 'visit_not_movable']);

    nothingMovedFrom($this->scene, version: 2, booked: ['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1]);
});

it('accepts the proposal when sent one of its po_ ids, even with customer-move off', function () {
    config(['patchwell.flags.customer_move' => false]);
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);

    ($this->move)(['option_id' => ProposalScene::option($proposal, '2026-12-28')])
        ->assertOk()
        ->assertJsonPath('data.scheduled_date.date', '2026-12-28')
        ->assertJsonPath('data.last_move.reason.code', 'equipment')
        ->assertJsonPath('data.proposal.status', 'accepted');

    expect($this->scene->booked())->toBe(['2026-12-28' => 1])
        ->and(DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->pluck('name')->all())
        ->toBe(['Reschedule Accepted', 'Visit Moved']);
});

it('answers 409 proposal_closed for a po_ id of the visit\'s closed proposal', function () {
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $proposal->update(['status' => 'withdrawn', 'closed_at' => now()]);

    ($this->move)(['option_id' => ProposalScene::option($proposal, '2026-12-28')])
        ->assertConflict()
        ->assertJson(['code' => 'proposal_closed']);
});

it('needs an option_id', function (array $body) {
    $this->postJson("/api/v1/visits/{$this->scene->visit->id}/move", $body, ['Idempotency-Key' => (string) Str::uuid()])
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('option_id');

    nothingMovedFrom($this->scene);
})->with([
    'missing' => [[]],
    'null' => [['option_id' => null]],
    'not a string' => [['option_id' => ['pd_x']]],
]);

it('needs an Idempotency-Key', function () {
    ($this->move)(key: null)->assertBadRequest()->assertJson(['code' => 'idempotency_key_required']);

    nothingMovedFrom($this->scene);
});

it('replays a retry with the same key, and moves the visit once', function () {
    $key = (string) Str::uuid();
    $first = ($this->move)(key: $key)->assertOk();

    $retry = ($this->move)(key: $key)->assertOk()->assertHeader('Idempotent-Replayed', 'true');

    expect($retry->json())->toBe($first->json())
        ->and($this->scene->fresh()->version)->toBe(2)
        ->and($this->scene->booked())->toBe(['2026-12-26' => 1])
        ->and(DB::table('analytics_events')->where('name', 'Visit Moved')->count())->toBe(1);
});

it('lets only the visit\'s customer move it', function () {
    Sanctum::actingAs($this->scene->pro);
    ($this->move)()->assertForbidden()->assertJson(['code' => 'wrong_role']);

    Sanctum::actingAs(User::factory()->create());
    ($this->move)()->assertNotFound()->assertJson(['code' => 'not_found']);

    Sanctum::actingAs(User::factory()->pro()->create());
    ($this->move)()->assertNotFound()->assertJson(['code' => 'not_found']);

    ($this->move)(visit: '01kcq3w0x7tbmissing0000000')->assertNotFound();

    nothingMovedFrom($this->scene);
});

it('shows the pro the customer\'s move, and the old day free (row 4)', function () {
    ($this->move)()->assertOk();

    Sanctum::actingAs($this->scene->pro);
    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.customer.first_name', 'Morgan')
        ->assertJsonPath('data.scheduled_date.date', '2026-12-26')
        ->assertJsonPath('data.last_move.from', ['date' => '2026-12-24', 'label' => 'Thursday, December 24'])
        ->assertJsonPath('data.last_move.to', ['date' => '2026-12-26', 'label' => 'Saturday, December 26'])
        ->assertJsonPath('data.last_move.by', 'customer');

    expect(ProDay::query()->where('pro_id', $this->scene->pro->id)->where('date', '2026-12-24')->value('booked'))->toBe(0);
});

it('keeps everything as it was when the server fails during the change', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->move)()
        ->assertServerError()
        ->assertJson(['code' => 'server_error'])
        ->assertDontSee('analytics is down');

    nothingMovedFrom($this->scene);
});

it('moves the visit in one transaction of its own', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    expect(fn () => app(MoveVisit::class)->handle($this->scene->visit, $this->scene->customer, ($this->day)('2026-12-26')))
        ->toThrow(RuntimeException::class, 'analytics is down');

    nothingMovedFrom($this->scene);
});

it('counts against the changes limit', function () {
    config(['patchwell.rate_limits.changes' => 1]);

    ($this->move)()->assertOk();
    ($this->move)(['option_id' => ($this->day)('2026-12-27')])->assertTooManyRequests()->assertJson(['code' => 'rate_limited']);
});
