<?php

use App\Enums\Role;
use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use App\Visits\VisitActions;
use Carbon\CarbonImmutable;
use Tests\TestCase;

uses(TestCase::class);

// One place decides what each side can do (docs/system-design.md, section 4). "Now" is
// Thursday, December 17, 2026 at 12:00 in Mexico City.

function actionsFor(string $status, string $date, Role $role): array
{
    $visit = new Visit(['status' => $status, 'scheduled_date' => $date, 'window_start' => $date, 'window_end' => $date]);
    $visit->setRelation('property', new Property(['timezone' => 'America/Mexico_City']));
    $viewer = new User(['role' => $role]);

    $actions = app(VisitActions::class)->for($visit, $viewer, CarbonImmutable::parse('2026-12-17 18:00:00', 'UTC'));

    return [
        array_map(fn ($action) => $action->value, $actions->allowed),
        array_map(fn ($blocked) => $blocked->action->value.':'.$blocked->reason->value, $actions->blocked),
    ];
}

it('decides the actions for each row and side', function (string $status, string $date, Role $role, array $allowed, array $blocked) {
    expect(actionsFor($status, $date, $role))->toBe([$allowed, $blocked]);
})->with([
    'row 1, customer' => ['scheduled', '2026-12-23', Role::Customer, ['request_person'], []],
    'row 1, pro' => ['scheduled', '2026-12-23', Role::Pro, [], []],
    'row 2, customer' => ['scheduled', '2026-12-19', Role::Customer, ['request_person'], ['change_date:past_cutoff']],
    'row 2 on the day, customer' => ['scheduled', '2026-12-17', Role::Customer, ['request_person'], ['change_date:past_cutoff']],
    'row 2, pro' => ['scheduled', '2026-12-19', Role::Pro, [], []],
    'row 12, customer' => ['scheduled', '2026-12-16', Role::Customer, ['request_person'], ['change_date:date_passed']],
    'row 12, pro' => ['scheduled', '2026-12-16', Role::Pro, [], []],
    'row 13 completed, customer' => ['completed', '2026-12-10', Role::Customer, [], []],
    'row 13 completed, pro' => ['completed', '2026-12-10', Role::Pro, [], []],
    'row 13 cancelled, customer' => ['cancelled', '2026-12-23', Role::Customer, [], []],
    'row 13 cancelled, pro' => ['cancelled', '2026-12-23', Role::Pro, [], []],
    'looking for a pro, customer' => ['needs_pro', '2026-12-23', Role::Customer, ['request_person'], []],
]);
