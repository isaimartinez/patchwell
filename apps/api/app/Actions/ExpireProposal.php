<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\ProposalStatus;
use App\Enums\VisitStatus;
use App\Exceptions\VisitChanged;
use App\Http\Resources\VisitResource;
use App\Models\RescheduleProposal;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\ProDays;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Nobody answered by the deadline (row 8, #18). In one transaction: the proposal closes as
 * `expired` if it is still pending and late, the visit keeps its date, loses its pro and needs
 * one, its version goes up, every held day and the pro's original day are released, and both
 * sides are told after the commit. Nobody acts, so the event has no user. Run by the scheduler
 * and before a request on the visit, each time in a transaction of its own; on a deadlock it is
 * tried again up to `transaction_attempts` times.
 */
final class ExpireProposal
{
    public function __construct(
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    /** @return Visit|null the visit looking for a pro, or null when the proposal was not pending and late */
    public function handle(RescheduleProposal $proposal): ?Visit
    {
        return DB::transaction(function () use ($proposal) {
            $now = CarbonImmutable::now();
            $proposal = RescheduleProposal::query()->with(['options', 'pro'])->findOrFail($proposal->id);
            $visit = Visit::query()->with('customer')->findOrFail($proposal->visit_id);

            // Answered, withdrawn or expired by someone else, or not late yet: nothing to do.
            if (! $proposal->isLateAt($now)) {
                return null;
            }

            $oldDay = $this->days->of($visit);

            if (RescheduleProposal::query()->whereKey($proposal->id)->lateAt($now)->update([
                'status' => ProposalStatus::Expired,
                'closed_at' => $now,
            ]) !== 1) {
                return null; // closed by an answer since it was read
            }

            if (! $this->version->bump($visit, ['status' => VisitStatus::NeedsPro->value, 'pro_id' => null])) {
                throw new VisitChanged($visit, 'The visit changed during the expiry.');
            }

            $this->days->release([
                ...($oldDay === null ? [] : [$oldDay->id]),
                ...$proposal->options->pluck('pro_day_id')->all(),
            ]);

            $this->analytics->recordForBrand('Reschedule Expired', $visit->brand, [
                'visit_id' => $visit->id,
                'minutes_open' => (int) $proposal->created_at->diffInMinutes($now),
            ]);

            // The released pro can no longer read the visit, so the notice is how they learn
            // (design, section 7, "Access"). Both are queued once the transaction commits.
            $visit->customer->notify(VisitNotice::timeRanOut($visit, $proposal->missed_date));
            $proposal->pro->notify(VisitNotice::noAnswer($visit, $visit->customer, $proposal->missed_date));

            return $visit->fresh(VisitResource::WITH) ?? $visit;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
