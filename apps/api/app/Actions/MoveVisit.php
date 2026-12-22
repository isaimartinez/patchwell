<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\RescheduleReason;
use App\Enums\VisitAction;
use App\Exceptions\ApprovalRequired;
use App\Exceptions\OptionUnavailable;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitNotMovable;
use App\Http\Resources\VisitResource;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\MoveOptions;
use App\Visits\ProDays;
use App\Visits\VisitActions;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use LogicException;

/**
 * Moves a visit to an option from MoveOptions (rules 1, 10, 11 and 12, row 4). A `po_` id answers
 * the visit's open proposal through AcceptProposal. A `pd_` id moves the visit to a day its pro
 * has room, in one transaction: the rules are checked on a fresh read, the new day is taken and
 * the old one released, and then the visit moves at its version, so a lost race on the day or on
 * the visit rolls everything back. On a deadlock it is tried again up to
 * `transaction_attempts` times, as AcceptProposal is.
 *
 * #16 confirms an assistant's draft through here with `via: "assistant"` and the version the draft
 * was made at. The visit's pro (#17) moves it the same way, inside the window only and with a
 * reason, and the customer is told after the commit (rule 3, row 3).
 */
final class MoveVisit
{
    public function __construct(
        private readonly AcceptProposal $accept,
        private readonly MoveOptions $options,
        private readonly VisitActions $actions,
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    /**
     * @param  ?int  $expectedVersion  the version the caller saw, as an assistant's draft keeps it:
     *                                 any other on the fresh read is 409 `visit_changed`
     * @param  ?RescheduleReason  $reason  the pro's, required from a pro; a customer's move has none
     * @param  ?string  $note  the pro's note, if any
     */
    public function handle(
        Visit $visit,
        User $user,
        string $optionId,
        string $via = 'buttons',
        ?int $expectedVersion = null,
        ?RescheduleReason $reason = null,
        ?string $note = null,
    ): Visit {
        if ($user->isPro()) {
            $reason ?? throw new InvalidArgumentException('A pro moves a visit with a reason.');

            return DB::transaction(
                fn () => $this->moveByPro($visit->id, $user, $optionId, $reason, $note, $via),
                config()->integer('patchwell.transaction_attempts'),
            );
        }

        if (str_starts_with($optionId, ProposalOption::PREFIX)) {
            return $this->answer($visit, $user, substr($optionId, strlen(ProposalOption::PREFIX)), $via, $expectedVersion);
        }

        if (str_starts_with($optionId, ProDay::PREFIX)) {
            $proDayId = substr($optionId, strlen(ProDay::PREFIX));

            return DB::transaction(
                fn () => $this->moveToDay($visit->id, $user, $proDayId, $via, $expectedVersion),
                config()->integer('patchwell.transaction_attempts'),
            );
        }

        throw new OptionUnavailable($visit, 'The option id is not one MoveOptions gives.');
    }

    /** One of the latest proposal's dates. Accept answers 409 `proposal_closed` once it closed. */
    private function answer(Visit $visit, User $customer, string $optionId, string $via, ?int $expectedVersion): Visit
    {
        // Before the lookup: a newer proposal would make the option "unavailable" when it is the
        // visit that changed.
        if ($expectedVersion !== null && ($current = Visit::query()->findOrFail($visit->id))->version !== $expectedVersion) {
            throw new VisitChanged($current, 'The visit changed after the change was prepared.');
        }

        $proposal = $visit->proposal()->with('options')->first();
        $option = $proposal?->options->first(fn (ProposalOption $option) => $option->id === $optionId);

        if ($proposal === null || $option === null) {
            throw new OptionUnavailable($visit, 'The date is not one of this visit\'s proposal.');
        }

        return $this->accept->handle($proposal, $option, $customer, $via, $expectedVersion);
    }

    private function moveToDay(string $visitId, User $customer, string $proDayId, string $via, ?int $expectedVersion): Visit
    {
        $now = CarbonImmutable::now();
        $visit = Visit::query()->with(['property', 'proposal.pro'])->findOrFail($visitId);

        // Before the rules: a draft made before a proposal or a move is stale, whatever they say now.
        if ($expectedVersion !== null && $visit->version !== $expectedVersion) {
            throw new VisitChanged($visit, 'The visit changed after the change was prepared.');
        }

        // Rule 11: while a proposal is open, only its dates.
        if ($this->actions->openProposal($visit, $now) !== null) {
            throw new OptionUnavailable($visit, 'A proposal is open, so only its dates can be picked.');
        }
        // Rule 10 and its cutoff, the same answer the visit's "Change the date" shows.
        if (! $this->actions->for($visit, $customer, $now)->allows(VisitAction::ChangeDate)) {
            throw new VisitNotMovable($visit);
        }
        // A day the list would show, room aside: the room is checked only by the swap below.
        $day = $this->options->day($visit, $proDayId, $now)
            ?? throw new OptionUnavailable($visit, 'The day is not one this visit can move to.');

        $from = $visit->scheduled_date;
        $to = $day->date;
        $oldDay = $this->days->of($visit);
        // The original date follows the visit until the pro's first attempt (design, section 6): a
        // move of the pro's, or a proposal.
        $proTried = $visit->pro_tried_at !== null || RescheduleProposal::query()->where('visit_id', $visit->id)->exists();
        $original = $proTried ? $visit->original_date : $to;
        // Read before the window becomes the new day.
        $inside = $to->betweenIncluded($visit->window_start, $visit->window_end);

        // Days first, in id order, then the visit: the order ProposeDates takes them in, so a move
        // and a proposal on the same visit never wait on each other in a circle (section 6).
        if (! $this->swap($visit, $day->id, $oldDay?->id)) {
            throw new OptionUnavailable($visit, 'The day filled up during this request.');
        }

        if (! $this->version->bump($visit, [
            'scheduled_date' => $to->toDateString(),
            'window_start' => $to->toDateString(),
            'window_end' => $to->toDateString(),
            'original_date' => $original->toDateString(),
            'last_move' => json_encode([
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'by' => 'customer',
                'reason' => null,
                'note' => null,
                'inside_window' => $inside,
                'picked_offer' => false,
                'at' => $now->toIso8601ZuluString(),
            ]),
        ])) {
            throw new VisitChanged($visit, 'The visit changed during this request.');
        }

        $this->analytics->record('Visit Moved', $customer, [
            'visit_id' => $visit->id,
            'original_date' => $original->toDateString(),
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'initiated_by' => 'customer',
            'inside_window' => $inside,
            'reason' => null,
            'via' => $via,
        ]);

        return $visit->fresh(VisitResource::WITH) ?? $visit;
    }

    /**
     * The visit's pro moves it to a day inside the customer's window (rule 3, row 3). The window
     * stays, so the new date is still inside it; `original_date` stays where it is and
     * `pro_tried_at` marks that it no longer follows the visit. Outside the window is a proposal's
     * job: 409 `approval_required` while the pro can offer dates.
     */
    private function moveByPro(string $visitId, User $pro, string $optionId, RescheduleReason $reason, ?string $note, string $via): Visit
    {
        $now = CarbonImmutable::now();
        $visit = Visit::query()->with(VisitResource::WITH)->findOrFail($visitId);

        // Offered dates are the customer's to pick (rule 11).
        if (! str_starts_with($optionId, ProDay::PREFIX)) {
            throw new OptionUnavailable($visit, 'A pro moves a visit only to a day of their own.');
        }
        // The same answer the visit's "Move inside the window" shows: the flag, the cutoff, an open proposal.
        $actions = $this->actions->for($visit, $pro, $now);
        if (! $actions->allows(VisitAction::MoveInsideWindow)) {
            throw new VisitNotMovable($visit);
        }
        // A day the pro's list could show, room aside: the room is checked only by the swap below.
        $day = $this->options->proDay($visit, substr($optionId, strlen(ProDay::PREFIX)), $now)
            ?? throw new OptionUnavailable($visit, 'The day is not one this visit can move to.');
        if (! $day->date->betweenIncluded($visit->window_start, $visit->window_end)) {
            // Rule 4. With no way to offer dates, the list never showed the day.
            throw $actions->allows(VisitAction::ProposeDates)
                ? new ApprovalRequired($visit, 'The day is outside the customer\'s window.')
                : new OptionUnavailable($visit, 'The day is outside the customer\'s window.');
        }

        $from = $visit->scheduled_date;
        $to = $day->date;
        $oldDay = $this->days->of($visit);

        // Days first, in id order, then the visit, as the customer's move does (section 6).
        if (! $this->swap($visit, $day->id, $oldDay?->id)) {
            throw new OptionUnavailable($visit, 'The day filled up during this request.');
        }

        if (! $this->version->bump($visit, [
            'scheduled_date' => $to->toDateString(),
            // The first attempt only: a later move keeps when the pro first tried.
            'pro_tried_at' => ($visit->pro_tried_at ?? $now)->toDateTimeString(),
            'refused_dates' => $visit->refusedAfter([$to], $from),
            'last_move' => json_encode([
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'by' => 'pro',
                'reason' => $reason->value,
                'note' => $note,
                'inside_window' => true,
                'picked_offer' => false,
                'at' => $now->toIso8601ZuluString(),
            ]),
        ])) {
            throw new VisitChanged($visit, 'The visit changed during this request.');
        }

        $this->analytics->record('Visit Moved', $pro, [
            'visit_id' => $visit->id,
            'original_date' => $visit->original_date->toDateString(),
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'initiated_by' => 'pro',
            'inside_window' => true,
            'reason' => $reason->value,
            'via' => $via,
        ]);

        // Queued once the transaction commits, so a rollback tells nobody.
        $visit->customer->notify(VisitNotice::movedByPro($visit, $pro, $to, $reason, $note));

        return $visit->fresh(VisitResource::WITH) ?? $visit;
    }

    /**
     * ProDays::swap, for a visit read at `$visit->version`. When two changes move the same visit at
     * once, both give back its old day. On PostgreSQL the loser waits on that row and, once the
     * winner commits, may find nothing left to give back, which ProDays reports as a broken
     * counter. If the visit's version moved meanwhile, that is the lost race the version guard
     * would have reported a moment later: 409 `visit_changed`, not a 500.
     */
    private function swap(Visit $visit, string $take, ?string $release): bool
    {
        try {
            return $this->days->swap($take, $release);
        } catch (LogicException $broken) {
            if (Visit::query()->whereKey($visit->id)->value('version') !== $visit->version) {
                throw new VisitChanged($visit, 'The visit changed during this request.');
            }

            throw $broken;
        }
    }
}
