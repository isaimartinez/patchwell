<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\ProposalStatus;
use App\Enums\VisitStatus;
use App\Exceptions\ProposalClosed;
use App\Exceptions\VisitChanged;
use App\Http\Resources\VisitResource;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\ProDays;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * The customer asks for another pro (row 7). In one transaction: the proposal closes if it is
 * still pending and in time, the visit keeps its date, loses its pro and needs one, its version
 * goes up, every held day and the pro's original day are released, and the pro is told after the
 * commit. On a deadlock it is tried
 * again up to `transaction_attempts` times: here when the Action runs on its own (the race
 * tests), and over HTTP by the Idempotency middleware, whose transaction this one is nested in.
 */
final class DeclineProposal
{
    public function __construct(
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    public function handle(RescheduleProposal $proposal, User $customer): Visit
    {
        return DB::transaction(function () use ($proposal, $customer) {
            $now = CarbonImmutable::now();
            $proposal = RescheduleProposal::query()->with(['options', 'pro'])->findOrFail($proposal->id);
            $visit = Visit::query()->findOrFail($proposal->visit_id);

            if (! $proposal->isOpenAt($now)) {
                throw new ProposalClosed($visit, ProposalClosed::WHEN_READ);
            }

            $oldDay = $this->days->of($visit);

            if (RescheduleProposal::query()->whereKey($proposal->id)->openAt($now)->update([
                'status' => ProposalStatus::Declined,
                'closed_at' => $now,
            ]) !== 1) {
                throw new ProposalClosed($visit, ProposalClosed::WHEN_WRITTEN);
            }

            if (! $this->version->bump($visit, ['status' => VisitStatus::NeedsPro->value, 'pro_id' => null])) {
                throw new VisitChanged($visit, 'The visit changed during this request.');
            }

            $this->days->release([
                ...($oldDay === null ? [] : [$oldDay->id]),
                ...$proposal->options->pluck('pro_day_id')->all(),
            ]);

            $this->analytics->record('Reschedule Declined', $customer, [
                'visit_id' => $visit->id,
                'minutes_open' => (int) $proposal->created_at->diffInMinutes($now),
            ]);

            // The released pro can no longer read the visit, so this notice is how they learn
            // (design, section 7, "Access"). Queued once the transaction commits.
            $proposal->pro->notify(VisitNotice::customerDeclined($visit, $customer, $visit->scheduled_date));

            return $visit->fresh(VisitResource::WITH) ?? $visit;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
