<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\ProposalStatus;
use App\Enums\VisitAction;
use App\Exceptions\ProposalClosed;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitNotMovable;
use App\Http\Resources\VisitResource;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\ProDays;
use App\Visits\VisitActions;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * The pro can make the date after all (row 9). In one transaction: the proposal closes if it is
 * still pending and in time, the visit keeps its date and its pro, its version goes up, the held
 * days are released, and the customer is told after the commit. A late proposal waits for its
 * expiry (#18), so the pro cannot keep a visit the customer has already lost. Rows are taken in the
 * order accept and decline take them (the proposal, the visit, then the days in id order), and
 * it is tried again on a deadlock up to `transaction_attempts` times, as DeclineProposal is.
 * `pro-move` is the policy's, so it is not checked here.
 */
final class WithdrawProposal
{
    public function __construct(
        private readonly VisitActions $actions,
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    public function handle(RescheduleProposal $proposal, User $pro): Visit
    {
        return DB::transaction(function () use ($proposal, $pro) {
            $now = CarbonImmutable::now();
            $proposal = RescheduleProposal::query()->with('options')->findOrFail($proposal->id);
            $visit = Visit::query()->with(VisitResource::WITH)->findOrFail($proposal->visit_id);

            if (! $proposal->isOpenAt($now)) {
                throw new ProposalClosed($visit, ProposalClosed::WHEN_READ);
            }
            // The same answer the visit's "I can make … after all" shows: the visit's pro, row 5.
            // Judged on the proposal as read above: if someone closes it in the meantime, the
            // conditional update below says so with `proposal_closed`.
            $visit->setRelation('proposal', $proposal);
            if (! $this->actions->forProByRules($visit, $pro, $now)->allows(VisitAction::WithdrawProposal)) {
                throw new VisitNotMovable($visit);
            }

            if (RescheduleProposal::query()->whereKey($proposal->id)->openAt($now)->update([
                'status' => ProposalStatus::Withdrawn,
                'closed_at' => $now,
            ]) !== 1) {
                throw new ProposalClosed($visit, ProposalClosed::WHEN_WRITTEN);
            }

            if (! $this->version->bump($visit)) {
                throw new VisitChanged($visit, 'The visit changed during this request.');
            }

            // The visit's own day stays booked: only the offered days go back.
            $this->days->release($proposal->options->pluck('pro_day_id')->all());

            $this->analytics->record('Reschedule Withdrawn', $pro, [
                'visit_id' => $visit->id,
                'minutes_open' => (int) $proposal->created_at->diffInMinutes($now),
            ]);

            // Queued once the transaction commits, so a rollback tells nobody (row 9).
            $visit->customer->notify(VisitNotice::proKeptDate($visit, $pro, $proposal->missed_date));

            return $visit->fresh(VisitResource::WITH) ?? $visit;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
