<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\BlockedReason;
use App\Enums\VisitAction;
use App\Enums\VisitStatus;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * The one place that decides what each side can do with a visit right now, and why the rest is
 * blocked (docs/system-design.md, section 4). The app draws what this returns and holds no rules.
 * So far: rows 1, 2, 12 and 13. Pro actions arrive with #17.
 */
final class VisitActions
{
    public function for(Visit $visit, User $viewer, CarbonInterface $now): ActionSet
    {
        $now = CarbonImmutable::instance($now);

        // Row 13, and every pro row until pro actions exist.
        if ($visit->status->isFinal() || $viewer->isPro()) {
            return new ActionSet;
        }

        $allowed = [VisitAction::RequestPerson];

        if ($visit->status !== VisitStatus::Scheduled) {
            return new ActionSet($allowed);
        }

        if ($this->datePassed($visit, $now)) { // Row 12
            $day = DateLabels::day($visit->scheduled_date);

            return new ActionSet($allowed, [new BlockedAction(
                VisitAction::ChangeDate,
                BlockedReason::DatePassed,
                "{$day} has passed, so the date can no longer be changed here. A person can still help.",
            )]);
        }

        if ($now->greaterThanOrEqualTo($cutoff = $this->customerCutoff($visit))) { // Row 2
            $hours = config()->integer('patchwell.customer_cutoff_hours');

            return new ActionSet($allowed, [new BlockedAction(
                VisitAction::ChangeDate,
                BlockedReason::PastCutoff,
                sprintf(
                    'Changes closed on %s at %s, %s before the visit. A person can still help.',
                    DateLabels::day($cutoff), DateLabels::time($cutoff), DateLabels::duration($hours),
                ),
            )]);
        }

        // Row 1. "Change the date" is listed here once it exists (#15).
        return new ActionSet($allowed);
    }

    /** Row 12: still scheduled, and the day is over in the property's zone. Not a stored state. */
    public function datePassed(Visit $visit, CarbonInterface $now): bool
    {
        $today = CarbonImmutable::instance($now)->setTimezone($this->zone($visit))->toDateString();

        return $visit->status === VisitStatus::Scheduled && $visit->scheduled_date->toDateString() < $today;
    }

    /** Rule 10: customer moves close 48 hours before 10:00 on the visit day, in the property's zone. */
    public function customerCutoff(Visit $visit): CarbonImmutable
    {
        $startOfDay = CarbonImmutable::parse(
            $visit->scheduled_date->toDateString().' '.config()->string('patchwell.day_starts_at'),
            $this->zone($visit),
        );

        return $startOfDay->subHours(config()->integer('patchwell.customer_cutoff_hours'));
    }

    private function zone(Visit $visit): string
    {
        return $visit->property->timezone;
    }
}
