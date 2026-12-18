<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\ProposalStatus;
use App\Enums\RescheduleReason;
use App\Enums\VisitStatus;
use App\Exceptions\ProposalRefused;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitNotMovable;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Visits\Deadline;
use App\Visits\ProDays;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * A pro offers other dates (rules 4 to 9). The offered days are held while the proposal is open,
 * the visit's version goes up, and the last move stays as it is. #17 puts this behind
 * `POST /visits/{visit}/proposals`; in #13 only the seed calls it.
 */
final class ProposeDates
{
    public function __construct(
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    /** @param  list<string>  $proDayIds */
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
        $visit = Visit::query()->with('property')->findOrFail($visitId);
        $zone = $visit->property->timezone;

        $cutoff = CarbonImmutable::parse($visit->scheduled_date->toDateString().' '.config()->string('patchwell.proposal.pro_cutoff'), $zone);
        if (! $visit->isPro($pro) || $visit->status !== VisitStatus::Scheduled || $now->greaterThanOrEqualTo($cutoff)) {
            throw new VisitNotMovable($visit);
        }

        $proposals = RescheduleProposal::query()->where('visit_id', $visit->id);
        if ((clone $proposals)->where('status', ProposalStatus::Pending)->exists()) {
            throw new ProposalRefused($visit, ProposalRefused::ALREADY_OPEN);
        }
        if ((clone $proposals)->where('pro_id', $pro->id)->count() >= config()->integer('patchwell.proposal.per_pro')) {
            throw new ProposalRefused($visit, ProposalRefused::LIMIT_REACHED);
        }

        // Rules 2 and 6: this pro's days, tomorrow or later, not the visit's date, and at most
        // `days_ahead` after it.
        $tomorrow = $now->setTimezone($zone)->addDay()->toDateString();
        $last = $visit->scheduled_date->addDays(config()->integer('patchwell.proposal.days_ahead'))->toDateString();
        $days = ProDay::query()->whereKey($proDayIds)->where('pro_id', $pro->id)->orderBy('date')->get();
        $valid = $days->filter(fn (ProDay $day) => $day->date->toDateString() >= $tomorrow
            && $day->date->toDateString() <= $last
            && ! $day->date->isSameDay($visit->scheduled_date));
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
        if (! $this->version->bump($visit)) {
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

        return $proposal->load('options');
    }
}
