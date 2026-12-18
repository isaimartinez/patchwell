<?php

declare(strict_types=1);

namespace App\Visits;

use Carbon\CarbonImmutable;

/** Rule 7: when a proposal stops waiting for the customer. All hours are local to the property. */
final class Deadline
{
    /**
     * The earliest of: `proposal.answer_hours` after the proposal, `day_starts_at` on the visit
     * day, and `day_starts_at` on the first offered date. Never less than
     * `proposal.min_answer_hours` after the proposal. Returned in UTC.
     */
    public static function for(CarbonImmutable $proposedAt, CarbonImmutable $visitDay, CarbonImmutable $firstOffered, string $zone): CarbonImmutable
    {
        $startOf = fn (CarbonImmutable $day) => CarbonImmutable::parse(
            $day->toDateString().' '.config()->string('patchwell.day_starts_at'),
            $zone,
        );

        $earliest = min(
            $proposedAt->addHours(config()->integer('patchwell.proposal.answer_hours')),
            $startOf($visitDay),
            $startOf($firstOffered),
        );

        return max($earliest, $proposedAt->addHours(config()->integer('patchwell.proposal.min_answer_hours')))->utc();
    }
}
