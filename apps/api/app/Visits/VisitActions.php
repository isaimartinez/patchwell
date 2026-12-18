<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\BlockedReason;
use App\Enums\ProposalStatus;
use App\Enums\VisitAction;
use App\Enums\VisitStatus;
use App\Features\CustomerMove;
use App\Features\RescheduleHandshake;
use App\Features\SchedulingAssistant;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Laravel\Pennant\Feature;

/**
 * The one place that decides what each side can do with a visit right now, and why the rest is
 * blocked (docs/system-design.md, section 4). The app draws what this returns and holds no rules.
 * So far: rows 1, 2, 5, 6, 7, 9, 12 and 13. Pro actions arrive with #17. Needs the visit's
 * `property`, `pro` and `proposal.pro` loaded. "Change the date" exists only while the customer has
 * `customer-move`; without it, it is in neither list.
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

        // Row 12: only "Ask for a person". The notice `date_passed` says why, so no button is greyed.
        if ($this->datePassed($visit, $now)) {
            return new ActionSet([VisitAction::RequestPerson]);
        }

        // Rows 1, 2, 5, 7 and 9. Asked only here, so rows 12 and 13 never read the flags.
        $allowed = $this->assistantOn($visit, $viewer)
            ? [VisitAction::MessageAssistant, VisitAction::RequestPerson]
            : [VisitAction::RequestPerson];

        if ($visit->status === VisitStatus::NeedsPro) { // Row 7, and row 8 with #18
            return new ActionSet($allowed, $this->changeDateBlocked(
                $viewer,
                BlockedReason::LookingForPro,
                'We’re looking for another pro. You can change the date once one takes the visit.',
            ));
        }

        // Row 5. Its dates are the only ones the customer can pick (rule 11), and the customer
        // cutoff does not apply to answering (rule 10).
        if (($proposal = $this->openProposal($visit, $now)) !== null) {
            return new ActionSet(
                [VisitAction::AcceptProposal, VisitAction::DeclineProposal, ...$allowed],
                $this->changeDateBlocked($viewer, BlockedReason::ProposalOpen, "Answer {$proposal->pro->firstName()}’s dates first"),
            );
        }

        // A pending proposal past its deadline still holds its days, and expiring it releases the
        // pro (row 8). Until #18 expires it, the date cannot change either, so nothing is shown.
        if ($visit->proposal?->status === ProposalStatus::Pending) {
            return new ActionSet($allowed);
        }

        if ($now->greaterThanOrEqualTo($cutoff = $this->customerCutoff($visit))) { // Row 2
            $hours = config()->integer('patchwell.customer_cutoff_hours');

            return new ActionSet($allowed, $this->changeDateBlocked(
                $viewer,
                BlockedReason::PastCutoff,
                sprintf(
                    'Changes closed on %s at %s, %s before the visit. A person can still help.',
                    DateLabels::day($cutoff), DateLabels::time($cutoff), DateLabels::duration($hours),
                ),
            ));
        }

        // Row 1: any day the pro has room (rule 10), listed by MoveOptions.
        return new ActionSet($this->customerMoves($viewer) ? [VisitAction::ChangeDate, ...$allowed] : $allowed);
    }

    /**
     * The proposal the customer can still answer: pending and before its deadline. One past its
     * deadline lists no answer, even before #18 marks it expired.
     */
    public function openProposal(Visit $visit, CarbonInterface $now): ?RescheduleProposal
    {
        $proposal = $visit->proposal;

        return $visit->status === VisitStatus::Scheduled && $proposal !== null && $proposal->isOpenAt($now) ? $proposal : null;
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

    /**
     * The customer's `scheduling-assistant` (which also checks both switches) and, when the visit
     * has a pro, that pro's `reschedule-handshake` (design, section 13). With no pro (row 7) the
     * assistant can still answer and hand off, and it has no days to offer.
     */
    private function assistantOn(Visit $visit, User $customer): bool
    {
        if (! Feature::for($customer)->active(SchedulingAssistant::class)) {
            return false;
        }

        return $visit->pro === null || Feature::for($visit->pro)->active(RescheduleHandshake::class);
    }

    private function customerMoves(User $customer): bool
    {
        return Feature::for($customer)->active(CustomerMove::class);
    }

    /** @return list<BlockedAction> "Change the date" greyed with why, or nothing while it does not exist. */
    private function changeDateBlocked(User $customer, BlockedReason $reason, string $label): array
    {
        return $this->customerMoves($customer) ? [new BlockedAction(VisitAction::ChangeDate, $reason, $label)] : [];
    }

    private function zone(Visit $visit): string
    {
        return $visit->property->timezone;
    }
}
