<?php

use App\Actions\AcceptProposal;
use App\Actions\DeclineProposal;
use App\Assistant\SchedulingAssistant;
use App\Models\ProDay;
use App\Models\User;
use Illuminate\Support\Str;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// Rule 2 (#71): a day the visit's pro said they cannot make is not one the customer can go back to
// with that pro, whether or not it has room. "Now" is Thursday, December 17, 2026 at 12:00 in Mexico
// City. Morgan's visit with Dana is on Thursday, December 24, window to the 25th.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->url = '/api/v1/visits/'.$this->scene->visit->id;
    $this->day = fn (string $date) => 'pd_'.$this->scene->days[$date]->id;
    $this->move = function (User $user, string $date) {
        Sanctum::actingAs($user);

        return $this->postJson($this->url.'/move', [
            'option_id' => ($this->day)($date), ...($user->isPro() ? ['reason' => 'running_behind'] : []),
        ], ['Idempotency-Key' => (string) Str::uuid()]);
    };
    $this->listed = function (User $user) {
        Sanctum::actingAs($user);

        return array_column($this->getJson($this->url.'/move-options')->assertOk()->json('data'), 'date');
    };
    $this->accept = function (string $date) {
        $proposal = $this->scene->propose([$date]);
        app(AcceptProposal::class)->handle($proposal, $proposal->options()->firstOrFail(), $this->scene->customer);
    };
});

dataset('ways the pro gives up the 24th', [
    'a move inside the window' => [fn ($test) => ($test->move)($test->scene->pro, '2026-12-25')->assertOk(), '2026-12-25'],
    'an offer the customer picked from' => [fn ($test) => ($test->accept)('2026-12-26'), '2026-12-26'],
]);

it('does not list the day to the customer, and refuses it', function (Closure $giveUp, string $now) {
    $giveUp($this);

    expect(($this->listed)($this->scene->customer))->not->toContain('2026-12-24')->toContain('2026-12-23');
    ($this->move)($this->scene->customer, '2026-12-24')
        ->assertStatus(409)
        ->assertJsonPath('code', 'option_unavailable');
    expect($this->scene->fresh()->scheduled_date->toDateString())->toBe($now)
        ->and($this->scene->booked())->toBe([$now => 1]);
})->with('ways the pro gives up the 24th');

it('keeps refusing it after the customer moved the visit to another day', function (Closure $giveUp) {
    $giveUp($this);
    ($this->move)($this->scene->customer, '2026-12-30')->assertOk();

    expect(($this->listed)($this->scene->customer))->not->toContain('2026-12-24')->toContain('2026-12-25');
    ($this->move)($this->scene->customer, '2026-12-24')->assertStatus(409);
})->with('ways the pro gives up the 24th');

it('keeps every day the pro gave up, not only the last', function () {
    ($this->move)($this->scene->pro, '2026-12-25')->assertOk();
    ($this->accept)('2026-12-28');

    expect(($this->listed)($this->scene->customer))
        ->not->toContain('2026-12-24')->not->toContain('2026-12-25')->toContain('2026-12-26');
});

it('lets the pro take the day back, and then the customer can pick it again', function () {
    ($this->move)($this->scene->pro, '2026-12-25')->assertOk();
    expect(($this->listed)($this->scene->pro))->toContain('2026-12-24');

    ($this->move)($this->scene->pro, '2026-12-24')->assertOk();
    ($this->move)($this->scene->customer, '2026-12-30')->assertOk();

    expect(($this->listed)($this->scene->customer))->toContain('2026-12-24')->not->toContain('2026-12-25');
});

it('lists the day again once the pro offered it and the customer picked it', function () {
    ($this->accept)('2026-12-26');
    ($this->accept)('2026-12-24');
    ($this->move)($this->scene->customer, '2026-12-30')->assertOk();

    expect(($this->listed)($this->scene->customer))->toContain('2026-12-24')->not->toContain('2026-12-26');
});

it('lists the day again once the pro offered it, even when the customer picked another', function () {
    ($this->accept)('2026-12-26');
    $proposal = $this->scene->propose(['2026-12-24', '2026-12-28']);
    $monday = $proposal->options()->where('pro_day_id', $this->scene->days['2026-12-28']->id)->firstOrFail();
    app(AcceptProposal::class)->handle($proposal, $monday, $this->scene->customer);

    expect(($this->listed)($this->scene->customer))->toContain('2026-12-24')->not->toContain('2026-12-26');
});

it('gives up no day when the pro withdraws the offer', function () {
    $proposal = $this->scene->propose(['2026-12-26']);
    Sanctum::actingAs($this->scene->pro);
    $this->postJson("/api/v1/proposals/{$proposal->id}/withdraw", [], ['Idempotency-Key' => (string) Str::uuid()])->assertOk();
    ($this->move)($this->scene->customer, '2026-12-30')->assertOk();

    expect(($this->listed)($this->scene->customer))->toContain('2026-12-24');
});

it('forgets them when another pro takes the visit: they were the other pro\'s days', function () {
    config(['patchwell.flags.proposal_expiry' => true]);
    ($this->move)($this->scene->pro, '2026-12-25')->assertOk();
    app(DeclineProposal::class)->handle($this->scene->propose(['2026-12-28']), $this->scene->customer);
    $kai = User::factory()->pro()->create(['name' => 'Kai Moreno', 'email' => 'kai@patchwell.test']);
    foreach (['2026-12-24', '2026-12-25'] as $date) {
        ProDay::factory()->create(['pro_id' => $kai->id, 'date' => $date, 'capacity' => 3, 'booked' => 0]);
    }
    $this->artisan('patchwell:assign-pro', ['visit' => $this->scene->visit->id, '--pro' => 'kai@patchwell.test'])->assertSuccessful();

    expect(($this->listed)($this->scene->customer))->toBe(['2026-12-24']);
});

it('tells the assistant which days the pro cannot make, only when there are any still to come', function () {
    AssistantScene::enable($this->scene->customer);
    $list = function () {
        $tools = (new SchedulingAssistant(AssistantScene::run($this->scene)))->tools();
        $tool = collect($tools)->firstOrFail(fn (Tool $tool) => $tool->name() === 'list_move_options');

        return json_decode((string) $tool->handle(new Request([])), true, flags: JSON_THROW_ON_ERROR);
    };
    expect($list())->not->toHaveKey('pro_cannot_make');

    ($this->move)($this->scene->pro, '2026-12-25')->assertOk();
    $result = $list();
    expect($result['pro_cannot_make'])->toBe([
        'days' => [['date' => '2026-12-24', 'label' => 'Thursday, December 24']],
        'state' => 'Dana said they cannot make these days, so they cannot be prepared. If the customer asks for one, say so in one sentence, then name the two or three options closest to it, not all of them.',
    ])->and(array_column($result['options'], 'date'))->not->toContain('2026-12-24');

    // With no other day to name, only a person is left to offer.
    ProDay::query()->update(['booked' => 3]);
    expect($list()['pro_cannot_make']['state'])->toEndWith('say so in one sentence, then offer a person.');
    ProDay::query()->update(['booked' => 1]);

    // Once the 24th is here, it is no longer a day to ask for.
    ($this->move)($this->scene->customer, '2026-12-30')->assertOk();
    $this->travelTo('2026-12-24 18:00:00');
    expect($list())->not->toHaveKey('pro_cannot_make');
});

it('does not say the pro cannot make a day they are offering now', function () {
    AssistantScene::enable($this->scene->customer);
    ($this->accept)('2026-12-26');
    $this->scene->propose(['2026-12-24']);

    $tools = (new SchedulingAssistant(AssistantScene::run($this->scene)))->tools();
    $tool = collect($tools)->firstOrFail(fn (Tool $tool) => $tool->name() === 'list_move_options');
    $result = json_decode((string) $tool->handle(new Request([])), true, flags: JSON_THROW_ON_ERROR);

    expect(array_column($result['options'], 'date'))->toBe(['2026-12-24'])
        ->and($result)->not->toHaveKey('pro_cannot_make');
});
