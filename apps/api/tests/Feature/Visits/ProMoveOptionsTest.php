<?php

use App\Features\ProMove;
use App\Features\RescheduleHandshake;
use App\Models\User;
use Illuminate\Testing\TestResponse;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// `GET /visits/{visit}/move-options` for the visit's pro (#17, rules 2, 3, 4, 6 and 8). "Now" is
// Thursday, December 17, 2026 at 12:00 in Mexico City. Morgan's visit with Dana is on Thursday,
// December 24, window to the 25th. Dana works every day from the 17th to January 8, with room
// for three; the 24th counts this visit. Fourteen days after the 24th is January 7.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->list = fn () => $this->getJson('/api/v1/visits/'.$this->scene->visit->id.'/move-options');
    Sanctum::actingAs($this->scene->pro);
});

/** @return list<string> the dates listed, with "*" after a day inside the window */
function proListedDates(TestResponse $response): array
{
    return array_map(fn (array $option) => $option['date'].($option['inside_window'] ? '*' : ''), $response->assertOk()->json('data'));
}

it('lists the pro\'s days with room from tomorrow to 14 days after the visit, marked inside or outside the window', function () {
    $this->scene->days['2026-12-19']->update(['booked' => 3]); // full

    $response = ($this->list)();

    expect(proListedDates($response))->toBe([
        '2026-12-18', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-25*', '2026-12-26',
        '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02',
        '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07',
    ]);
    expect($response->json('data.5'))->toBe([
        'id' => 'pd_'.$this->scene->days['2026-12-25']->id,
        'date' => '2026-12-25',
        'label' => 'Friday, December 25',
        'parts' => ['weekday' => 'Fri', 'day' => '25', 'month' => 'December'],
        'inside_window' => true,
    ]);
});

it('answers with the fixed list of reasons, in order, and which need a note, for both sides', function (string $who) {
    Sanctum::actingAs($who === 'pro' ? $this->scene->pro : $this->scene->customer);

    ($this->list)()->assertOk()->assertJsonPath('meta.reasons', [
        ['code' => 'weather', 'label' => 'Bad weather', 'note_required' => false],
        ['code' => 'equipment', 'label' => 'Equipment problem', 'note_required' => false],
        ['code' => 'health', 'label' => 'Health', 'note_required' => false],
        ['code' => 'running_behind', 'label' => 'Running behind', 'note_required' => false],
        ['code' => 'no_access', 'label' => 'Can’t get in', 'note_required' => false],
        ['code' => 'other', 'label' => 'Other', 'note_required' => true],
    ]);
})->with(['pro', 'customer']);

it('says how many days one offer can hold, from the same setting the offer is checked against', function (int $max, string $hint) {
    config(['patchwell.proposal.max_options' => $max]);
    Sanctum::actingAs($this->scene->pro);

    ($this->list)()->assertOk()->assertJsonPath('meta.offer', ['max' => $max, 'hint' => $hint]);
})->with([
    'as shipped' => [3, 'Offer up to three. Morgan picks one.'],
    'two' => [2, 'Offer up to two. Morgan picks one.'],
]);

it('lists only the days inside the window once the pro used two proposals (row 11)', function () {
    $this->scene->twoWithdrawn();

    expect(proListedDates(($this->list)()))->toBe(['2026-12-25*']);
});

it('lists only the days inside the window with the handshake off', function (Closure $off) {
    $off->call($this);

    expect(proListedDates(($this->list)()))->toBe(['2026-12-25*']);
})->with([
    'for this pro' => [fn () => Feature::for($this->scene->pro)->deactivate(RescheduleHandshake::class)],
    'switched off' => [fn () => config(['patchwell.flags.reschedule_handshake' => false])],
]);

it('leaves out an inside day that is full', function () {
    $this->scene->days['2026-12-25']->update(['booked' => 3]);
    $this->scene->twoWithdrawn();

    ($this->list)()->assertOk()->assertJsonPath('data', []);
});

it('answers 409 visit_not_movable with the visit when neither pro action is allowed', function (Closure $arrange, array $allowed, array $blocked) {
    $arrange->call($this);

    ($this->list)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'visit_not_movable'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.allowed_actions', $allowed)
        ->assertJsonPath('visit.blocked_actions.*.code', $blocked);
})->with([
    // 12:00 on the visit day in Mexico City.
    'past the cutoff' => [fn () => $this->travelTo('2026-12-24 18:00:00'), [], ['past_cutoff', 'past_cutoff']],
    'with a proposal open' => [fn () => $this->scene->propose(), ['withdraw_proposal'], ['proposal_open', 'proposal_open']],
    'the date passed' => [fn () => $this->travelTo('2026-12-25 06:00:00'), [], []],
]);

it('answers 403 wrong_role to the pro while pro-move is off', function (Closure $off) {
    $off->call($this);

    ($this->list)()->assertForbidden()->assertJson(['code' => 'wrong_role']);
})->with([
    'switched off' => [fn () => config(['patchwell.flags.pro_move' => false])],
    'off for this pro' => [fn () => Feature::for($this->scene->pro)->deactivate(ProMove::class)],
]);

it('answers 404 to another pro', function () {
    Sanctum::actingAs(User::factory()->pro()->create());

    ($this->list)()->assertNotFound()->assertJson(['code' => 'not_found']);
});
