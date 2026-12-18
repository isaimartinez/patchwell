<?php

use App\Features\CustomerMove;
use App\Models\ProDay;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// `GET /visits/{visit}/move-options`: the days the customer can pick now (rules 2, 10 and 11).
// "Now" is Thursday, December 17, 2026 at 12:00 in Mexico City. Morgan's visit with Dana is on
// Thursday, December 24, window to the 25th. Dana works every day from the 17th to January 8,
// with room for three.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->list = fn (?string $visit = null) => $this->getJson('/api/v1/visits/'.($visit ?? $this->scene->visit->id).'/move-options');
    Sanctum::actingAs($this->scene->customer);
});

/** @return list<string> the dates listed */
function listedDates(TestResponse $response): array
{
    return array_column($response->assertOk()->json('data'), 'date');
}

it('lists the pro\'s days with room from tomorrow, sorted, never today or the visit\'s own date', function () {
    $this->scene->days['2026-12-19']->update(['booked' => 3]); // full
    $kai = User::factory()->pro()->create();
    ProDay::factory()->create(['pro_id' => $kai->id, 'date' => '2026-12-20', 'capacity' => 3, 'booked' => 0]);

    $response = ($this->list)();

    expect(listedDates($response))->toBe([
        '2026-12-18', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-25', '2026-12-26',
        '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02',
        '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08',
    ]);

    expect($response->json('data.0'))->toBe([
        'id' => 'pd_'.$this->scene->days['2026-12-18']->id,
        'date' => '2026-12-18',
        'label' => 'Friday, December 18',
        'parts' => ['weekday' => 'Fri', 'day' => '18', 'month' => 'December'],
        'inside_window' => false,
    ])->and($response->json('data.5'))->toBe([
        'id' => 'pd_'.$this->scene->days['2026-12-25']->id,
        'date' => '2026-12-25',
        'label' => 'Friday, December 25',
        'parts' => ['weekday' => 'Fri', 'day' => '25', 'month' => 'December'],
        'inside_window' => true,
    ]);
});

it('counts tomorrow in the property\'s zone', function () {
    // Midnight between December 17 and 18 in Mexico City is 06:00 UTC on the 18th.
    $this->travelTo('2026-12-18 05:59:00');
    expect(listedDates(($this->list)())[0])->toBe('2026-12-18');

    $this->travelTo('2026-12-18 06:00:00');
    expect(listedDates(($this->list)())[0])->toBe('2026-12-19');
});

it('lists any day the pro published, with no limit ahead', function () {
    ProDay::factory()->create(['pro_id' => $this->scene->pro->id, 'date' => '2027-03-01', 'capacity' => 1, 'booked' => 0]);

    expect(array_slice(listedDates(($this->list)()), -1))->toBe(['2027-03-01']);
});

it('answers an empty list when the pro has no room left', function () {
    ProDay::query()->update(['booked' => DB::raw('capacity')]);

    ($this->list)()->assertOk()->assertExactJson(['data' => []]);
});

it('lists only the open proposal\'s dates, as po_ ids, even past the customer cutoff (rule 11)', function (bool $flag) {
    config(['patchwell.flags.customer_move' => $flag]);
    // Thursday at 12:00 is past the cutoff of a visit on Saturday the 19th (10:00 on the 17th).
    $scene = ProposalScene::make('2026-12-19', '2026-12-19');
    $proposal = $scene->propose(['2026-12-21', '2026-12-20']);
    Sanctum::actingAs($scene->customer);

    ($this->list)($scene->visit->id)->assertOk()->assertExactJson(['data' => [
        [
            'id' => ProposalScene::option($proposal, '2026-12-20'),
            'date' => '2026-12-20',
            'label' => 'Sunday, December 20',
            'parts' => ['weekday' => 'Sun', 'day' => '20', 'month' => 'December'],
            'inside_window' => false,
        ],
        [
            'id' => ProposalScene::option($proposal, '2026-12-21'),
            'date' => '2026-12-21',
            'label' => 'Monday, December 21',
            'parts' => ['weekday' => 'Mon', 'day' => '21', 'month' => 'December'],
            'inside_window' => false,
        ],
    ]]);
})->with(['customer-move on' => true, 'customer-move off' => false]);

it('answers 409 visit_not_movable with the visit when the customer cannot change the date', function (Closure $arrange, string $date, array $blocked) {
    $arrange->call($this);

    // The visit says which row answered: only rows 2 and 7 grey the button with a reason.
    ($this->list)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'visit_not_movable'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.scheduled_date.date', $date)
        ->assertJsonPath('visit.blocked_actions.*.code', $blocked);
})->with([
    'past the cutoff (row 2)' => [fn () => $this->travelTo('2026-12-22 16:00:00'), '2026-12-24', ['past_cutoff']],
    'looking for a pro (row 7)' => [fn () => Visit::query()->whereKey($this->scene->visit->id)->update(['status' => 'needs_pro', 'pro_id' => null]), '2026-12-24', ['looking_for_pro']],
    'the date passed (row 12)' => [fn () => $this->travelTo('2026-12-25 06:00:00'), '2026-12-24', []],
    'completed (row 13)' => [fn () => Visit::query()->whereKey($this->scene->visit->id)->update(['status' => 'completed']), '2026-12-24', []],
    'cancelled (row 13)' => [fn () => Visit::query()->whereKey($this->scene->visit->id)->update(['status' => 'cancelled']), '2026-12-24', []],
    'customer-move switched off' => [fn () => config(['patchwell.flags.customer_move' => false]), '2026-12-24', []],
    'customer-move off for this customer' => [fn () => Feature::for($this->scene->customer)->deactivate(CustomerMove::class), '2026-12-24', []],
]);

it('shows the list only to the visit\'s customer', function () {
    Sanctum::actingAs($this->scene->pro);
    ($this->list)()->assertForbidden()->assertJson(['code' => 'wrong_role']);

    Sanctum::actingAs(User::factory()->create());
    ($this->list)()->assertNotFound()->assertJson(['code' => 'not_found']);

    Sanctum::actingAs(User::factory()->pro()->create());
    ($this->list)()->assertNotFound()->assertJson(['code' => 'not_found']);

    ($this->list)('01kcq3w0x7tbmissing0000000')->assertNotFound()->assertJson(['code' => 'not_found']);
});

it('counts against the reads limit', function () {
    config(['patchwell.rate_limits.reads' => 1]);

    ($this->list)()->assertOk();
    ($this->list)()->assertTooManyRequests()->assertJson(['code' => 'rate_limited']);
});
