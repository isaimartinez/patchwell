<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\ProposalStatus;
use App\Exceptions\ProposalClosed;
use App\Exceptions\VisitChanged;
use App\Http\Resources\VisitResource;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\ProDays;
use App\Visits\VisitVersion;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * The customer picks one of the pro's dates (row 6, rules 1, 11 and 12). In one transaction: the
 * proposal closes if it is still pending and in time, the visit moves at its version and its
 * window becomes that day, the hold on that day becomes the booking, and the old day and the
 * other held days are released, and the pro is told after the commit. On a deadlock it is tried again
 * up to `transaction_attempts` times: here when the Action runs on its own (the race tests), and
 * over HTTP by the Idempotency middleware, whose transaction this one is nested in.
 */
final class AcceptProposal
{
    public function __construct(
        private readonly ProDays $days,
        private readonly VisitVersion $version,
        private readonly Analytics $analytics,
    ) {}

    /** @param  ?int  $expectedVersion  the version the caller saw: any other on the fresh read is 409 `visit_changed` */
    public function handle(RescheduleProposal $proposal, ProposalOption $option, User $customer, string $via = 'buttons', ?int $expectedVersion = null): Visit
    {
        if ($option->proposal_id !== $proposal->id) {
            throw new InvalidArgumentException('The option is not one of this proposal\'s.');
        }

        return DB::transaction(function () use ($proposal, $option, $customer, $via, $expectedVersion) {
            $now = CarbonImmutable::now();
            $proposal = RescheduleProposal::query()->with(['options', 'pro'])->findOrFail($proposal->id);
            $visit = Visit::query()->findOrFail($proposal->visit_id);

            if ($expectedVersion !== null && $visit->version !== $expectedVersion) {
                throw new VisitChanged($visit, 'The visit changed after the change was prepared.');
            }

            if (! $proposal->isOpenAt($now)) {
                throw new ProposalClosed($visit, ProposalClosed::WHEN_READ);
            }

            $picked = ProDay::query()->findOrFail($option->pro_day_id);
            $from = $visit->scheduled_date;
            $to = $picked->date;
            $oldDay = $this->days->of($visit);

            if (RescheduleProposal::query()->whereKey($proposal->id)->openAt($now)->update([
                'status' => ProposalStatus::Accepted,
                'accepted_date' => $to->toDateString(),
                'closed_at' => $now,
            ]) !== 1) {
                throw new ProposalClosed($visit, ProposalClosed::WHEN_WRITTEN);
            }

            if (! $this->version->bump($visit, [
                'scheduled_date' => $to->toDateString(),
                'window_start' => $to->toDateString(),
                'window_end' => $to->toDateString(),
                'refused_dates' => $visit->refusedAfter([$to], $from),
                'last_move' => json_encode([
                    'from' => $from->toDateString(),
                    'to' => $to->toDateString(),
                    'by' => 'customer',
                    'reason' => $proposal->reason->value,
                    'note' => $proposal->note,
                    'inside_window' => $to->betweenIncluded($visit->window_start, $visit->window_end),
                    'picked_offer' => true,
                    'at' => $now->toIso8601ZuluString(),
                ]),
            ])) {
                throw new VisitChanged($visit, 'The visit changed during this request.');
            }

            // The picked day's hold is now the booking, so its counter stays as it is.
            $this->days->release([
                ...($oldDay === null ? [] : [$oldDay->id]),
                ...$proposal->options->where('pro_day_id', '!=', $picked->id)->pluck('pro_day_id')->all(),
            ]);

            $this->analytics->record('Reschedule Accepted', $customer, [
                'visit_id' => $visit->id,
                'new_date' => $to->toDateString(),
                'minutes_to_answer' => (int) $proposal->created_at->diffInMinutes($now),
                'via' => $via,
            ]);
            $this->analytics->record('Visit Moved', $customer, [
                'visit_id' => $visit->id,
                'original_date' => $visit->original_date->toDateString(),
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'initiated_by' => 'customer',
                'inside_window' => $to->betweenIncluded($visit->window_start, $visit->window_end),
                'reason' => $proposal->reason->value,
                'via' => $via,
            ]);

            // Queued once the transaction commits, so a rollback tells nobody (row 6).
            $proposal->pro->notify(VisitNotice::customerPicked($visit, $customer, $to, $from));

            return $visit->fresh(VisitResource::WITH) ?? $visit;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
