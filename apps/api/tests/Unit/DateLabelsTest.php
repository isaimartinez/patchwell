<?php

use App\Visits\DateLabels;
use Carbon\CarbonImmutable;

// The parts of an offered date, for the date chips (design, section 7).

it('splits a date into a short weekday, the day without a leading zero and the full month', function (string $date, array $parts) {
    expect(DateLabels::parts(CarbonImmutable::parse($date)))->toBe($parts);
})->with([
    'Saturday, December 26' => ['2026-12-26', ['weekday' => 'Sat', 'day' => '26', 'month' => 'December']],
    'Friday, January 1' => ['2027-01-01', ['weekday' => 'Fri', 'day' => '1', 'month' => 'January']],
]);
