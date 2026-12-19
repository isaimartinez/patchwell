<?php

use App\Visits\Deadline;
use Carbon\CarbonImmutable;
use Tests\TestCase;

uses(TestCase::class);

// Rule 7 and the table under section 3 of docs/system-design.md, in the property's zone. The
// week of Monday, December 21, 2026, in Mexico City (UTC-6) and again in New York (UTC-5): the
// same local hours, so the zone that counts is the property's and not the server's (#17).

it('answers by the earliest of three, never sooner than two hours', function (string $proposedAt, string $visitDay, string $firstOffered, string $deadline, string $zone) {
    $result = Deadline::for(
        CarbonImmutable::parse($proposedAt, $zone),
        CarbonImmutable::parse($visitDay),
        CarbonImmutable::parse($firstOffered),
        $zone,
    );

    expect($result->getTimezone()->getName())->toBe('UTC')
        ->and($result->setTimezone($zone)->format('l Y-m-d H:i'))->toBe($deadline);
})->with([
    '24 hours after the proposal' => ['2026-12-21 15:00', '2026-12-24', '2026-12-26', 'Tuesday 2026-12-22 15:00'],
    '10:00 on the first offered date' => ['2026-12-21 15:00', '2026-12-24', '2026-12-22', 'Tuesday 2026-12-22 10:00'],
    '10:00 on the visit day' => ['2026-12-23 22:00', '2026-12-24', '2026-12-26', 'Thursday 2026-12-24 10:00'],
    'never less than two hours' => ['2026-12-24 09:30', '2026-12-24', '2026-12-26', 'Thursday 2026-12-24 11:30'],
])->with(['America/Mexico_City', 'America/New_York']);
