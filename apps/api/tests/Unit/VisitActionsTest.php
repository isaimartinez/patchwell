<?php

use App\Enums\Role;
use App\Features\CustomerMove;
use App\Models\Property;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Visits\VisitActions;
use Carbon\CarbonImmutable;
use Laravel\Pennant\Feature;
use Tests\TestCase;

uses(TestCase::class);

// One place decides what each side can do (docs/system-design.md, section 4). "Now" is
// Thursday, December 17, 2026 at 12:00 in Mexico City.

beforeEach(function () {
    // No database here: Pennant keeps what it resolves in memory.
    config(['pennant.default' => 'array']);
});

function actionsFor(string $status, string $date, Role $role, ?string $proposal = null, int $viewerId = 1): array
{
    $visit = new Visit(['status' => $status, 'scheduled_date' => $date, 'window_start' => $date, 'window_end' => $date]);
    $visit->setRelation('property', new Property(['timezone' => 'America/Mexico_City']));
    // A proposal as "status until deadline", for example "pending until 2026-12-18 18:00".
    $visit->setRelation('proposal', $proposal === null ? null : (function () use ($proposal) {
        [$status, $expiresAt] = explode(' until ', $proposal);
        $model = new RescheduleProposal(['status' => $status, 'expires_at' => $expiresAt]);
        $model->setRelation('pro', new User(['name' => 'Dana']));

        return $model;
    })());
    $viewer = new User(['role' => $role]);
    $viewer->id = $viewerId;

    $actions = app(VisitActions::class)->for($visit, $viewer, CarbonImmutable::parse('2026-12-17 18:00:00', 'UTC'));

    return [
        array_map(fn ($action) => $action->value, $actions->allowed),
        array_map(fn ($blocked) => $blocked->action->value.':'.$blocked->reason->value, $actions->blocked),
    ];
}

it('decides the actions for each row and side', function (string $status, string $date, Role $role, array $allowed, array $blocked, ?string $proposal = null) {
    expect(actionsFor($status, $date, $role, $proposal))->toBe([$allowed, $blocked]);
})->with([
    'row 1, customer' => ['scheduled', '2026-12-23', Role::Customer, ['change_date', 'request_person'], []],
    'row 1 two days before the cutoff, customer' => ['scheduled', '2026-12-21', Role::Customer, ['change_date', 'request_person'], []],
    'row 1, pro' => ['scheduled', '2026-12-23', Role::Pro, [], []],
    'row 2, customer' => ['scheduled', '2026-12-19', Role::Customer, ['request_person'], ['change_date:past_cutoff']],
    'row 2 on the day, customer' => ['scheduled', '2026-12-17', Role::Customer, ['request_person'], ['change_date:past_cutoff']],
    'row 2, pro' => ['scheduled', '2026-12-19', Role::Pro, [], []],
    'row 12, customer' => ['scheduled', '2026-12-16', Role::Customer, ['request_person'], []],
    'row 12, pro' => ['scheduled', '2026-12-16', Role::Pro, [], []],
    'row 13 completed, customer' => ['completed', '2026-12-10', Role::Customer, [], []],
    'row 13 completed, pro' => ['completed', '2026-12-10', Role::Pro, [], []],
    'row 13 cancelled, customer' => ['cancelled', '2026-12-23', Role::Customer, [], []],
    'row 13 cancelled, pro' => ['cancelled', '2026-12-23', Role::Pro, [], []],
    'row 5, customer' => ['scheduled', '2026-12-23', Role::Customer, ['accept_proposal', 'decline_proposal', 'request_person'], ['change_date:proposal_open'], 'pending until 2026-12-18 18:00'],
    'row 5 inside 48 hours, customer' => ['scheduled', '2026-12-19', Role::Customer, ['accept_proposal', 'decline_proposal', 'request_person'], ['change_date:proposal_open'], 'pending until 2026-12-18 18:00'],
    'row 5, pro' => ['scheduled', '2026-12-23', Role::Pro, [], [], 'pending until 2026-12-18 18:00'],
    'row 5 past its deadline, customer' => ['scheduled', '2026-12-23', Role::Customer, ['request_person'], [], 'pending until 2026-12-17 18:00'],
    'row 6, customer' => ['scheduled', '2026-12-23', Role::Customer, ['change_date', 'request_person'], [], 'accepted until 2026-12-18 18:00'],
    'row 7, customer' => ['needs_pro', '2026-12-23', Role::Customer, ['request_person'], ['change_date:looking_for_pro'], 'declined until 2026-12-18 18:00'],
    'looking for a pro, customer' => ['needs_pro', '2026-12-23', Role::Customer, ['request_person'], ['change_date:looking_for_pro']],
]);

it('lists change_date nowhere while customer-move is switched off for everyone', function (string $status, string $date, array $allowed, ?string $proposal = null) {
    config(['patchwell.flags.customer_move' => false]);

    expect(actionsFor($status, $date, Role::Customer, $proposal))->toBe([$allowed, []]);
})->with([
    'row 1' => ['scheduled', '2026-12-23', ['request_person']],
    'row 2' => ['scheduled', '2026-12-19', ['request_person']],
    'row 5' => ['scheduled', '2026-12-23', ['accept_proposal', 'decline_proposal', 'request_person'], 'pending until 2026-12-18 18:00'],
    'row 7' => ['needs_pro', '2026-12-23', ['request_person'], 'declined until 2026-12-18 18:00'],
]);

it('decides customer-move by the customer', function () {
    Feature::for(tap(new User, fn (User $user) => $user->id = 1))->deactivate(CustomerMove::class);

    expect(actionsFor('scheduled', '2026-12-23', Role::Customer, viewerId: 1))->toBe([['request_person'], []])
        ->and(actionsFor('scheduled', '2026-12-19', Role::Customer, viewerId: 1))->toBe([['request_person'], []])
        ->and(actionsFor('scheduled', '2026-12-23', Role::Customer, viewerId: 2))->toBe([['change_date', 'request_person'], []]);
});

// `message_assistant` (#16): the customer's `scheduling-assistant`, the pro's
// `reschedule-handshake` when there is a pro, and both switches (design, section 13).

/** @param  array<string, bool>  $flags */
function assistantActionsFor(string $status, string $date, ?string $proposal = null, array $flags = [], bool $withPro = true, Role $role = Role::Customer): array
{
    $flags += ['customer' => true, 'pro' => true, 'assistant_switch' => true, 'handshake_switch' => true];
    config([
        'pennant.default' => 'array',
        'patchwell.flags.scheduling_assistant' => $flags['assistant_switch'],
        'patchwell.flags.reschedule_handshake' => $flags['handshake_switch'],
        // "Change the date" has its own tests above; off here, so these lists are the assistant's.
        'patchwell.flags.customer_move' => false,
    ]);

    // Ids keep the two people apart in Pennant's store.
    $customer = (new User(['role' => Role::Customer, 'name' => 'Morgan']))->forceFill(['id' => 1]);
    $pro = (new User(['role' => Role::Pro, 'name' => 'Dana']))->forceFill(['id' => 2]);
    // Stored straight in the array store. Through Pennant's facade the value would also be kept
    // in its memory, which answers before `before()` runs; a request starts with that memory empty.
    Feature::getDriver()->set('scheduling-assistant', $customer, $flags['customer']);
    Feature::getDriver()->set('reschedule-handshake', $pro, $flags['pro']);

    $visit = new Visit(['status' => $status, 'scheduled_date' => $date, 'window_start' => $date, 'window_end' => $date]);
    $visit->forceFill(['customer_id' => 1, 'pro_id' => $withPro ? 2 : null]);
    $visit->setRelation('pro', $withPro ? $pro : null);
    $visit->setRelation('property', new Property(['timezone' => 'America/Mexico_City']));
    $visit->setRelation('proposal', $proposal === null ? null : (function () use ($proposal, $pro) {
        [$status, $expiresAt] = explode(' until ', $proposal);

        return (new RescheduleProposal(['status' => $status, 'expires_at' => $expiresAt]))->setRelation('pro', $pro);
    })());

    $actions = app(VisitActions::class)->for($visit, $role === Role::Pro ? $pro : $customer, CarbonImmutable::parse('2026-12-17 18:00:00', 'UTC'));

    return [
        array_map(fn ($action) => $action->value, $actions->allowed),
        array_map(fn ($blocked) => $blocked->action->value.':'.$blocked->reason->value, $actions->blocked),
    ];
}

it('lets the customer write to the assistant in rows 1, 2, 5, 7 and 9 when every flag is on', function (string $status, string $date, array $allowed, array $blocked, ?string $proposal = null, bool $withPro = true) {
    expect(assistantActionsFor($status, $date, $proposal, withPro: $withPro))->toBe([$allowed, $blocked]);
})->with([
    'row 1' => ['scheduled', '2026-12-23', ['message_assistant', 'request_person'], []],
    'row 2' => ['scheduled', '2026-12-19', ['message_assistant', 'request_person'], []],
    'row 5' => ['scheduled', '2026-12-23', ['accept_proposal', 'decline_proposal', 'message_assistant', 'request_person'], [], 'pending until 2026-12-18 18:00'],
    'row 7, no pro' => ['needs_pro', '2026-12-23', ['message_assistant', 'request_person'], [], 'declined until 2026-12-18 18:00', false],
    'row 9' => ['scheduled', '2026-12-23', ['message_assistant', 'request_person'], [], 'withdrawn until 2026-12-18 18:00'],
]);

it('keeps the assistant out of rows 12 and 13 and away from the pro, with every flag on', function (string $status, string $date, Role $role, array $allowed) {
    expect(assistantActionsFor($status, $date, role: $role)[0])->toBe($allowed);
})->with([
    'row 12' => ['scheduled', '2026-12-16', Role::Customer, ['request_person']],
    'row 13 completed' => ['completed', '2026-12-10', Role::Customer, []],
    'row 13 cancelled' => ['cancelled', '2026-12-23', Role::Customer, []],
    'row 1, pro' => ['scheduled', '2026-12-23', Role::Pro, []],
]);

it('leaves the assistant out when any flag or switch is off', function (array $flags, bool $withPro = true) {
    expect(assistantActionsFor('scheduled', '2026-12-23', flags: $flags, withPro: $withPro)[0])->toBe(['request_person']);
})->with([
    'the customer\'s flag' => [['customer' => false]],
    'the pro\'s handshake' => [['pro' => false]],
    'the assistant\'s switch' => [['assistant_switch' => false]],
    'the handshake\'s switch' => [['handshake_switch' => false]],
    'the handshake\'s switch, with no pro' => [['handshake_switch' => false], false],
]);
