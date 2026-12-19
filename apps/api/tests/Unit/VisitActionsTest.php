<?php

use App\Enums\Role;
use App\Features\CustomerMove;
use App\Models\Property;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Visits\ActionSet;
use App\Visits\VisitActions;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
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

// The pro's actions (#17): `move_inside_window`, `propose_dates` and `withdraw_proposal`. Each
// needs `pro-move`, decided by the pro; `propose_dates` also needs the pro's
// `reschedule-handshake`. Dana (id 2) is the visit's pro, Morgan (id 1) its customer.

/**
 * @param  array<string, bool>  $flags
 * @param  int  $proposals  proposals Dana made on this visit, whatever their status
 */
function proActionSet(
    string $status,
    string $date,
    ?string $proposal = null,
    int $proposals = 0,
    array $flags = [],
    string $now = '2026-12-17 18:00:00',
    int $viewerId = 2,
    bool $rulesOnly = false,
    int $windowDays = 2,
): ActionSet {
    $flags += ['pro_move' => true, 'handshake' => true, 'pro_move_switch' => true, 'handshake_switch' => true];
    config([
        'pennant.default' => 'array',
        'patchwell.flags.pro_move' => $flags['pro_move_switch'],
        'patchwell.flags.reschedule_handshake' => $flags['handshake_switch'],
    ]);

    $customer = (new User(['role' => Role::Customer, 'name' => 'Morgan Hale']))->forceFill(['id' => 1]);
    $pro = (new User(['role' => Role::Pro, 'name' => 'Dana Fields']))->forceFill(['id' => 2]);
    $viewer = $viewerId === 2 ? $pro : (new User(['role' => Role::Pro, 'name' => 'Kai Moss']))->forceFill(['id' => $viewerId]);
    Feature::getDriver()->set('pro-move', $pro, $flags['pro_move']);
    Feature::getDriver()->set('reschedule-handshake', $pro, $flags['handshake']);

    $windowEnd = CarbonImmutable::parse($date)->addDays($windowDays - 1)->toDateString();
    $visit = new Visit(['status' => $status, 'scheduled_date' => $date, 'window_start' => $date, 'window_end' => $windowEnd]);
    $visit->forceFill(['customer_id' => 1, 'pro_id' => $status === 'needs_pro' ? null : 2]);
    $visit->setRelation('customer', $customer);
    $visit->setRelation('pro', $status === 'needs_pro' ? null : $pro);
    $visit->setRelation('property', new Property(['timezone' => 'America/Mexico_City']));
    $latest = $proposal === null ? null : (function () use ($proposal, $pro) {
        [$status, $expiresAt] = explode(' until ', $proposal);

        return (new RescheduleProposal(['status' => $status, 'expires_at' => $expiresAt, 'pro_id' => 2]))->setRelation('pro', $pro);
    })();
    $visit->setRelation('proposal', $latest);
    $visit->setRelation('proposals', new Collection(array_map(
        fn () => new RescheduleProposal(['status' => 'withdrawn', 'pro_id' => 2]),
        $proposals === 0 ? [] : range(1, $proposals),
    )));

    $actions = app(VisitActions::class);

    return $rulesOnly
        ? $actions->forProByRules($visit, $viewer, CarbonImmutable::parse($now, 'UTC'))
        : $actions->for($visit, $viewer, CarbonImmutable::parse($now, 'UTC'));
}

/** proActionSet's lists as codes, "action:reason" for the blocked ones. */
function proActionsFor(mixed ...$arguments): array
{
    $actions = proActionSet(...$arguments);

    return [
        array_map(fn ($action) => $action->value, $actions->allowed),
        array_map(fn ($blocked) => $blocked->action->value.':'.$blocked->reason->value, $actions->blocked),
    ];
}

it('decides the pro\'s actions for each row', function (string $status, string $date, array $allowed, array $blocked, ?string $proposal = null, int $proposals = 0) {
    expect(proActionsFor($status, $date, $proposal, $proposals))->toBe([$allowed, $blocked]);
})->with([
    'row 1' => ['scheduled', '2026-12-23', ['move_inside_window', 'propose_dates'], []],
    'row 2, the customer\'s cutoff passed' => ['scheduled', '2026-12-19', ['move_inside_window', 'propose_dates'], []],
    'the day before the visit' => ['scheduled', '2026-12-18', ['move_inside_window', 'propose_dates'], []],
    'row 5' => ['scheduled', '2026-12-23', ['withdraw_proposal'], ['move_inside_window:proposal_open', 'propose_dates:proposal_open'], 'pending until 2026-12-18 18:00', 1],
    'row 5 past its deadline, waiting for #18' => ['scheduled', '2026-12-23', [], [], 'pending until 2026-12-17 18:00', 1],
    'row 6, one proposal used' => ['scheduled', '2026-12-23', ['move_inside_window', 'propose_dates'], [], 'accepted until 2026-12-18 18:00', 1],
    'row 9, one proposal used' => ['scheduled', '2026-12-23', ['move_inside_window', 'propose_dates'], [], 'withdrawn until 2026-12-18 18:00', 1],
    'row 11, two withdrawn proposals' => ['scheduled', '2026-12-23', ['move_inside_window'], ['propose_dates:proposal_limit_reached'], 'withdrawn until 2026-12-18 18:00', 2],
    'row 12' => ['scheduled', '2026-12-16', [], []],
    'row 13 completed' => ['completed', '2026-12-10', [], []],
    'row 13 cancelled' => ['cancelled', '2026-12-23', [], []],
    'looking for a pro' => ['needs_pro', '2026-12-23', [], []],
]);

it('gives no "move inside the window" in a window of one day, where every move needs a proposal (design, section 4)', function (?string $proposal, int $proposals, array $flags, string $now, array $allowed, array $blocked, ?string $label = null) {
    $actions = proActionSet('scheduled', '2026-12-23', $proposal, $proposals, $flags, $now, windowDays: 1);

    expect(proActionsFor('scheduled', '2026-12-23', $proposal, $proposals, $flags, $now, windowDays: 1))->toBe([$allowed, $blocked])
        ->and($label === null ? null : $actions->blocked[0]->label)->toBe($label);
})->with([
    'row 1' => [null, 0, [], '2026-12-17 18:00:00', ['propose_dates'], []],
    'row 1 with the handshake off: nothing to do' => [null, 0, ['handshake' => false], '2026-12-17 18:00:00', [], []],
    'row 5' => ['pending until 2026-12-18 18:00', 1, [], '2026-12-17 18:00:00', ['withdraw_proposal'], ['propose_dates:proposal_open']],
    'past the cutoff' => [null, 0, [], '2026-12-23 18:00:00', [], ['propose_dates:past_cutoff']],
    'row 11, with nothing left but support' => ['withdrawn until 2026-12-18 18:00', 2, [], '2026-12-17 18:00:00', [], ['propose_dates:proposal_limit_reached'], 'You’ve offered dates twice for this visit.'],
]);

it('closes the pro\'s changes at 12:00 on the visit day, in the property\'s zone (rule 8)', function (string $now, array $allowed, array $blocked) {
    expect(proActionsFor('scheduled', '2026-12-17', now: $now))->toBe([$allowed, $blocked]);
})->with([
    // 11:59 and 12:00 in Mexico City.
    'a minute before' => ['2026-12-17 17:59:00', ['move_inside_window', 'propose_dates'], []],
    'at 12:00' => ['2026-12-17 18:00:00', [], ['move_inside_window:past_cutoff', 'propose_dates:past_cutoff']],
    'later that day' => ['2026-12-17 23:00:00', [], ['move_inside_window:past_cutoff', 'propose_dates:past_cutoff']],
]);

it('labels why the pro\'s actions are blocked', function (string $date, ?string $proposal, int $proposals, array $labels) {
    $actions = proActionSet('scheduled', $date, $proposal, $proposals);

    expect(array_map(fn ($blocked) => $blocked->label, $actions->blocked))->toBe($labels);
})->with([
    'a proposal open' => ['2026-12-23', 'pending until 2026-12-18 18:00', 1, ['Your dates are waiting for Morgan', 'Your dates are waiting for Morgan']],
    'past the cutoff' => ['2026-12-17', null, 0, [
        'Changes closed at 12:00 pm on Thursday, December 17. Support can still help.',
        'Changes closed at 12:00 pm on Thursday, December 17. Support can still help.',
    ]],
    'two proposals used' => ['2026-12-23', 'withdrawn until 2026-12-18 18:00', 2, ['You’ve offered dates twice for this visit. You can still move it inside Morgan’s window.']],
]);

it('keeps the move inside the window with the handshake off, and offers no dates', function (array $flags, string $date, array $allowed, array $blocked, ?string $proposal = null, int $proposals = 0) {
    expect(proActionsFor('scheduled', $date, $proposal, $proposals, $flags))->toBe([$allowed, $blocked]);
})->with([
    'the pro\'s handshake, row 1' => [['handshake' => false], '2026-12-23', ['move_inside_window'], []],
    'the handshake\'s switch, row 1' => [['handshake_switch' => false], '2026-12-23', ['move_inside_window'], []],
    'row 11' => [['handshake' => false], '2026-12-23', ['move_inside_window'], [], 'withdrawn until 2026-12-18 18:00', 2],
    'row 5' => [['handshake' => false], '2026-12-23', ['withdraw_proposal'], ['move_inside_window:proposal_open'], 'pending until 2026-12-18 18:00', 1],
    'past the cutoff' => [['handshake' => false], '2026-12-17', [], ['move_inside_window:past_cutoff']],
]);

it('gives the pro no actions while pro-move is off, as in #15', function (array $flags, string $date, ?string $proposal = null, int $proposals = 0) {
    expect(proActionsFor('scheduled', $date, $proposal, $proposals, $flags))->toBe([[], []]);
})->with([
    'the pro\'s flag, row 1' => [['pro_move' => false], '2026-12-23'],
    'the switch, row 1' => [['pro_move_switch' => false], '2026-12-23'],
    'the switch, row 5' => [['pro_move_switch' => false], '2026-12-23', 'pending until 2026-12-18 18:00', 1],
    'the switch, row 11' => [['pro_move_switch' => false], '2026-12-23', 'withdrawn until 2026-12-18 18:00', 2],
    'the switch, past the cutoff' => [['pro_move_switch' => false], '2026-12-17'],
]);

it('gives a pro who is not the visit\'s pro no actions', function () {
    expect(proActionsFor('scheduled', '2026-12-23', viewerId: 3))->toBe([[], []]);
});

// The Actions (ProposeDates, WithdrawProposal) ask the same rows with pro-move aside: the flag
// is the policy's, so the seed can still offer dates while it is off (#17, PR B).
it('decides the pro\'s rows by the rules alone for the Actions, with pro-move off', function (string $date, array $allowed, array $blocked, ?string $proposal = null, int $proposals = 0, array $flags = [], int $viewerId = 2) {
    expect(proActionsFor('scheduled', $date, $proposal, $proposals, ['pro_move' => false, 'pro_move_switch' => false] + $flags, viewerId: $viewerId, rulesOnly: true))
        ->toBe([$allowed, $blocked]);
})->with([
    'row 1' => ['2026-12-23', ['move_inside_window', 'propose_dates'], []],
    'row 5' => ['2026-12-23', ['withdraw_proposal'], ['move_inside_window:proposal_open', 'propose_dates:proposal_open'], 'pending until 2026-12-18 18:00', 1],
    'row 11' => ['2026-12-23', ['move_inside_window'], ['propose_dates:proposal_limit_reached'], 'withdrawn until 2026-12-18 18:00', 2],
    'past the cutoff' => ['2026-12-17', [], ['move_inside_window:past_cutoff', 'propose_dates:past_cutoff']],
    'the handshake off' => ['2026-12-23', ['move_inside_window'], [], null, 0, ['handshake' => false]],
    'row 12' => ['2026-12-16', [], []],
    'another pro' => ['2026-12-23', [], [], null, 0, [], 3],
]);
