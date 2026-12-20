<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\NoticeCode;
use App\Enums\ProposalStatus;
use App\Enums\VisitStatus;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonInterface;

/**
 * What the visit screen says about a visit that will not happen as scheduled, that waits for an
 * answer, whose pro kept the date after offering others, or that another pro took. Needs
 * `property`, `customer`, `pro` and `proposal.pro` loaded.
 */
final class VisitNotice
{
    public function __construct(private readonly VisitActions $actions) {}

    /** @return array{code: string, label: string}|null */
    public function for(Visit $visit, User $viewer, CarbonInterface $now): ?array
    {
        $day = DateLabels::day($visit->scheduled_date);

        [$code, $label] = match (true) {
            $visit->status === VisitStatus::Completed => [NoticeCode::Completed, 'Completed on '.DateLabels::day(
                $visit->completed_at?->setTimezone($visit->property->timezone) ?? $visit->scheduled_date,
            )],
            $visit->status === VisitStatus::Cancelled => [NoticeCode::Cancelled, 'This visit was cancelled'],
            $this->actions->datePassed($visit, $now) => [NoticeCode::DatePassed, $viewer->isPro()
                ? "{$day} passed and the visit was not marked as done"
                : "Nobody came on {$day}"],
            $this->actions->openProposal($visit, $now) !== null => [NoticeCode::AnswerNeeded, $viewer->isPro()
                ? "Waiting for {$visit->customer->firstName()}"
                : 'Waiting for you'],
            // Row 9: the latest proposal was withdrawn and the visit is still on the date it missed.
            $this->keptDate($visit) => [NoticeCode::ProKeptDate, $viewer->isPro()
                ? "You kept {$day}. The dates you offered are closed."
                : "{$visit->proposal?->pro->firstName()} can make it after all. {$day} stands."],
            // Row 10 (#18): another pro took the visit on the date it kept. The new pro sees row 1.
            $this->assigned($visit, $viewer) => [
                NoticeCode::ProAssigned,
                "{$visit->pro?->firstName()} took your visit. The date is the same.",
            ],
            // Row 7. Only the customer can still read the visit.
            $visit->status === VisitStatus::NeedsPro && $visit->proposal?->status === ProposalStatus::Declined => [
                NoticeCode::LookingForPro,
                "You asked for another pro. {$day} stays booked while we look for one.",
            ],
            // Row 8 (#18): nobody answered in time. Only the customer can still read the visit.
            $visit->status === VisitStatus::NeedsPro && $visit->proposal?->status === ProposalStatus::Expired => [
                NoticeCode::LookingForPro,
                "Time to answer ran out, so we’re looking for another pro. {$day} stays booked.",
            ],
            default => [null, null],
        };

        return $code === null ? null : ['code' => $code->value, 'label' => $label];
    }

    private function keptDate(Visit $visit): bool
    {
        $proposal = $visit->proposal;

        return $visit->status === VisitStatus::Scheduled
            && $proposal?->status === ProposalStatus::Withdrawn
            && $proposal->missed_date->isSameDay($visit->scheduled_date)
            && $this->actions->proMoveOn($visit);
    }

    /**
     * Row 10, to the customer: the latest proposal was declined or expired, a pro other than its
     * own now has the visit, and the visit is still on the date the proposal missed. Only while
     * the expiry switch is on, since the app learns `pro_assigned` in #18's last PR.
     */
    private function assigned(Visit $visit, User $viewer): bool
    {
        $proposal = $visit->proposal;

        return ! $viewer->isPro()
            && config()->boolean('patchwell.flags.proposal_expiry')
            && $visit->status === VisitStatus::Scheduled
            && in_array($proposal?->status, [ProposalStatus::Declined, ProposalStatus::Expired], true)
            && $visit->pro_id !== null
            && $visit->pro_id !== $proposal->pro_id
            && $proposal->missed_date->isSameDay($visit->scheduled_date);
    }
}
