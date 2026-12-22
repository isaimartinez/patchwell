<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\BlockedReason;
use App\Enums\ProposalStatus;
use App\Enums\RescheduleReason;
use App\Enums\VisitAction;
use App\Exceptions\ProposalRefused;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitNotMovable;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\Deadline;
use App\Visits\ProDays;
use App\Visits\VisitActions;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * A pro offers other dates (rules 4 to 9, row 5). In one transaction: the rules are checked on a
 * fresh read through VisitActions, the same answer the visit's "Offer other dates" shows, the
 * offered days are held while the proposal is open, the visit's version goes up, its last move
 * stays as it is, and the customer is told after the commit. `POST /visits/{visit}/proposals`
 * calls it (#17), and so do the seed and the race tests. `pro-move` is the policy's, so it is not
 * checked here.
 */
final class ProposeDates
{
    public function __construct(
        private readonly VisitActions $actions,
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    /** @param  list<string>  $proDayIds  the pro's days, without their `pd_` prefix */
    public function handle(Visit $visit, User $pro, array $proDayIds, RescheduleReason $reason, ?string $note): RescheduleProposal
    {
        $count = count($proDayIds);
        if ($count === 0 || $count > config()->integer('patchwell.proposal.max_options') || count(array_unique($proDayIds)) !== $count) {
            throw new InvalidArgumentException('Offer one to three different days.');
        }

        try {
            return DB::transaction(fn () => $this->open($visit->id, $pro, $proDayIds, $reason, $note), config()->integer('patchwell.transaction_attempts'));
        } catch (UniqueConstraintViolationException) {
            // Another proposal opened between the check and the insert.
            throw new ProposalRefused($visit, ProposalRefused::ALREADY_OPEN);
        }
    }

    /** @param  list<string>  $proDayIds */
    private function open(string $visitId, User $pro, array $proDayIds, RescheduleReason $reason, ?string $note): RescheduleProposal
    {
        $now = CarbonImmutable::now();
        $visit = Visit::query()->with(['property', 'customer', 'pro', 'proposal', 'proposals'])->findOrFail($visitId);
        $zone = $visit->property->timezone;

        // Rules 8, 9 and 11: an open proposal, the pro's two, the cutoff, the handshake, the visit's
        // pro and its state, as the visit screen draws them.
        $actions = $this->actions->forProByRules($visit, $pro, $now);
        if (! $actions->allows(VisitAction::ProposeDates)) {
            throw match ($actions->blockedReason(VisitAction::ProposeDates)) {
                BlockedReason::ProposalOpen => new ProposalRefused($visit, ProposalRefused::ALREADY_OPEN),
                BlockedReason::ProposalLimitReached => new ProposalRefused($visit, ProposalRefused::LIMIT_REACHED),
                default => new VisitNotMovable($visit),
            };
        }

        // Rules 2, 4 and 6: this pro's days, tomorrow or later, not the visit's date, outside the
        // customer's window (a day inside it is a move), and at most `days_ahead` after the date.
        $tomorrow = $now->setTimezone($zone)->addDay()->toDateString();
        $last = $visit->scheduled_date->addDays(config()->integer('patchwell.proposal.days_ahead'))->toDateString();
        $days = ProDay::query()->whereKey($proDayIds)->where('pro_id', $pro->id)->orderBy('date')->get();
        $valid = $days->filter(fn (ProDay $day) => $day->date->toDateString() >= $tomorrow
            && $day->date->toDateString() <= $last
            && ! $day->date->isSameDay($visit->scheduled_date)
            && ! $day->date->betweenIncluded($visit->window_start, $visit->window_end));
        if ($valid->count() !== count($proDayIds)) {
            throw new ProposalRefused($visit, ProposalRefused::OPTION_UNAVAILABLE);
        }

        $proposal = RescheduleProposal::query()->create([
            'visit_id' => $visit->id,
            'pro_id' => $pro->id,
            'missed_date' => $visit->scheduled_date->toDateString(),
            'reason' => $reason,
            'note' => $note,
            'status' => ProposalStatus::Pending,
            'expires_at' => Deadline::for($now, $visit->scheduled_date, $valid->firstOrFail()->date, $zone),
        ]);
        foreach ($valid as $day) {
            ProposalOption::query()->create(['proposal_id' => $proposal->id, 'pro_day_id' => $day->id]);
        }

        if (! $this->days->hold($valid->modelKeys())) {
            throw new ProposalRefused($visit, ProposalRefused::OPTION_UNAVAILABLE);
        }
        if (! $this->version->bump($visit, [
            // The pro's first attempt fixes `original_date` from now on (design, section 6).
            'pro_tried_at' => ($visit->pro_tried_at ?? $now)->toDateTimeString(),
            // Offering a day says the pro can make it, whichever the customer picks (rule 2). The
            // visit's own day is given up only once the customer picks: until then it stands.
            'refused_dates' => $visit->refusedAfter($valid->map(fn (ProDay $day) => $day->date)->values()->all()),
        ])) {
            throw new VisitChanged($visit, 'The visit changed while the dates were being offered.');
        }

        $this->analytics->record('Reschedule Proposed', $pro, [
            'visit_id' => $visit->id,
            'original_date' => $visit->original_date->toDateString(),
            'reason' => $reason->value,
            'options_count' => $valid->count(),
            'hours_to_visit' => (int) $now->diffInHours(CarbonImmutable::parse(
                $visit->scheduled_date->toDateString().' '.config()->string('patchwell.day_starts_at'),
                $zone,
            )),
        ]);

        // Queued once the transaction commits, so a rollback tells nobody (row 5).
        $visit->customer->notify(VisitNotice::datesOffered(
            $visit,
            $pro,
            $valid->map(fn (ProDay $day) => $day->date)->values()->all(),
            $proposal->expires_at->setTimezone($zone),
        ));

        return $proposal->load('options');
    }
}
