<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\BlockedReason;
use App\Enums\ProposalStatus;
use App\Enums\VisitAction;
use App\Enums\VisitStatus;
use App\Features\CustomerMove;
use App\Features\ProMove;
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
 * blocked (docs/system-design.md, section 4). The app draws what this returns and holds no rules,
 * and the Actions ask it before they change anything. So far: rows 1, 2, 5 to 9, 11, 12 and
 * 13, for both sides. Needs the visit's `property`, `pro` and `proposal.pro` loaded, and for its
 * pro also `customer` and `proposals`. "Change the date" exists only while the customer has
 * `customer-move`; without it, it is in neither list. The pro's actions exist only while the pro
 * has `pro-move`, and "Offer other dates" only while the pro also has `reschedule-handshake`.
 */
final class VisitActions
{
    public function for(Visit $visit, User $viewer, CarbonInterface $now): ActionSet
    {
        $now = CarbonImmutable::instance($now);

        if ($visit->status->isFinal()) { // Row 13
            return new ActionSet;
        }

        if ($viewer->isPro()) {
            return $this->forPro($visit, $viewer, $now);
        }

        // Row 12: only "Ask for a person". The notice `date_passed` says why, so no button is greyed.
        if ($this->datePassed($visit, $now)) {
            return new ActionSet([VisitAction::RequestPerson]);
        }

        // Rows 1, 2, 5, 7, 8 and 9. Asked only here, so rows 12 and 13 never read the flags.
        $allowed = $this->assistantOn($visit, $viewer)
            ? [VisitAction::MessageAssistant, VisitAction::RequestPerson]
            : [VisitAction::RequestPerson];

        if ($visit->status === VisitStatus::NeedsPro) { // Rows 7 and 8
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
        // pro (row 8). Until it expires, the date cannot change either, so nothing is shown. This
        // is the rule while the expiry switch is off. With it on, a request expires the proposal
        // first (#18), so it gets here only when that expiry failed, or when the deadline passed
        // after the check.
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
     * Whether the visit's pro has `pro-move`. What the pro's side adds to the visit (the notice
     * `pro_kept_date`) shows only then, so an app that predates it never gets a code it cannot draw.
     */
    public function proMoveOn(Visit $visit): bool
    {
        return $visit->pro !== null && Feature::for($visit->pro)->active(ProMove::class);
    }

    /** The visit's pro, while the pro has `pro-move`: the rows below. Without it, nothing. */
    private function forPro(Visit $visit, User $pro, CarbonImmutable $now): ActionSet
    {
        return Feature::for($pro)->active(ProMove::class) ? $this->forProByRules($visit, $pro, $now) : new ActionSet;
    }

    /**
     * The visit's pro by the rules alone, `pro-move` aside: rows 1 to 4, 6, 9 and 11 move inside
     * the window and offer dates until 12:00 on the visit day (rules 3, 4 and 8), row 5 only
     * withdraws (rule 11), and rows 12 and 13 and a late proposal give nothing. Anyone else,
     * including a released pro, gets nothing. The Actions ask this, so the flag stays the policy's
     * and the seed can offer dates with it off (#17).
     */
    public function forProByRules(Visit $visit, User $pro, CarbonInterface $now): ActionSet
    {
        $now = CarbonImmutable::instance($now);

        if ($visit->status !== VisitStatus::Scheduled
            || ! $visit->isPro($pro)
            || $this->datePassed($visit, $now)) {
            return new ActionSet;
        }

        // "Offer other dates" exists only with the pro's handshake; with it off it is in neither list.
        $offers = Feature::for($pro)->active(RescheduleHandshake::class);
        // "Move inside the window" exists only when the window has a day besides the visit's own:
        // in a window of one day every move needs a proposal (design, section 4).
        $inside = ! $visit->window_start->isSameDay($visit->window_end);
        $customer = $visit->customer->firstName();

        if ($this->openProposal($visit, $now) !== null) { // Row 5
            return new ActionSet([VisitAction::WithdrawProposal], $this->proBlocked(
                $offers,
                $inside,
                BlockedReason::ProposalOpen,
                "Your dates are waiting for {$customer}",
            ));
        }

        // A late proposal: its expiry releases the pro (row 8), so nothing is shown. This is the
        // rule while the expiry switch is off. With it on, the request expires the proposal first
        // (#18), so it gets here only when that expiry failed, or when the deadline passed after.
        if ($visit->proposal?->status === ProposalStatus::Pending) {
            return new ActionSet;
        }

        if ($now->greaterThanOrEqualTo($cutoff = $this->proCutoff($visit))) {
            return new ActionSet([], $this->proBlocked($offers, $inside, BlockedReason::PastCutoff, sprintf(
                'Changes closed at %s on %s. Support can still help.',
                DateLabels::time($cutoff), DateLabels::day($visit->scheduled_date),
            )));
        }

        $move = $inside ? [VisitAction::MoveInsideWindow] : [];
        if (! $offers) {
            return new ActionSet($move);
        }

        $limit = config()->integer('patchwell.proposal.per_pro');
        if ($visit->proposals->where('pro_id', $pro->id)->count() >= $limit) { // Row 11
            $times = match ($limit) {
                1 => 'once',
                2 => 'twice',
                default => "{$limit} times",
            };

            return new ActionSet($move, [new BlockedAction(
                VisitAction::ProposeDates,
                BlockedReason::ProposalLimitReached,
                $inside
                    ? "You’ve offered dates {$times} for this visit. You can still move it inside {$customer}’s window."
                    : "You’ve offered dates {$times} for this visit.",
            )]);
        }

        return new ActionSet([...$move, VisitAction::ProposeDates]);
    }

    /** Rule 8: a pro can move or offer dates until 12:00 on the visit day, in the property's zone. */
    public function proCutoff(Visit $visit): CarbonImmutable
    {
        return CarbonImmutable::parse(
            $visit->scheduled_date->toDateString().' '.config()->string('patchwell.proposal.pro_cutoff'),
            $this->zone($visit),
        );
    }

    /** @return list<BlockedAction> both pro actions greyed with why, "Offer other dates" only when it exists */
    private function proBlocked(bool $offers, bool $inside, BlockedReason $reason, string $label): array
    {
        return array_map(
            fn (VisitAction $action) => new BlockedAction($action, $reason, $label),
            array_merge($inside ? [VisitAction::MoveInsideWindow] : [], $offers ? [VisitAction::ProposeDates] : []),
        );
    }

    /**
     * The proposal the customer can still answer: pending and before its deadline. One past its
     * deadline lists no answer, even before it is marked expired (while the expiry switch is off).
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
