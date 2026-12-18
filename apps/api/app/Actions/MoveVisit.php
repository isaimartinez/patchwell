<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\VisitAction;
use App\Exceptions\OptionUnavailable;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitNotMovable;
use App\Http\Resources\VisitResource;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Visits\MoveOptions;
use App\Visits\ProDays;
use App\Visits\VisitActions;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Moves a visit to an option from MoveOptions (rules 1, 10, 11 and 12, row 4). A `po_` id answers
 * the visit's open proposal through AcceptProposal. A `pd_` id moves the visit to a day its pro
 * has room, in one transaction: the rules are checked on a fresh read, the new day is taken and
 * the old one released, and then the visit moves at its version, so a lost race on the day or on
 * the visit rolls everything back. On a deadlock it is tried again up to
 * `transaction_attempts` times, as AcceptProposal is.
 *
 * #16 confirms an assistant's draft through here with `via: "assistant"` and the version the draft
 * was made at; #17 lets the pro move with a reason and a note.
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
     */
    public function handle(Visit $visit, User $user, string $optionId, string $via = 'buttons', ?int $expectedVersion = null): Visit
    {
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
        // The original date follows the visit until the pro's first attempt (design, section 6).
        $original = RescheduleProposal::query()->where('visit_id', $visit->id)->exists() ? $visit->original_date : $to;

        // Days first, in id order, then the visit: the order ProposeDates takes them in, so a move
        // and a proposal on the same visit never wait on each other in a circle (section 6).
        if (! $this->days->swap($day->id, $oldDay?->id)) {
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
            'inside_window' => $to->betweenIncluded($visit->window_start, $visit->window_end),
            'reason' => null,
            'via' => $via,
        ]);

        return $visit->fresh(VisitResource::WITH) ?? $visit;
    }
}
