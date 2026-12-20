<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Notifications\VisitNotice;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Reminds the customer once, halfway to the deadline, that the pro's dates wait for an answer
 * (#18, design section 8). The reminder is marked with UPDATE ... SET reminded_at = now WHERE
 * reminded_at IS NULL AND status = 'pending' AND expires_at > now, so two runs never send two,
 * and a late proposal gets none. The notice is queued once the transaction commits. Section 12
 * has no event for it: `reminded_at` is the record.
 */
final class RemindProposal
{
    /** @return bool whether this run sent the reminder */
    public function handle(RescheduleProposal $proposal): bool
    {
        return DB::transaction(function () use ($proposal) {
            $now = CarbonImmutable::now();
            $proposal = RescheduleProposal::query()
                ->with(['pro', 'options.proDay', 'visit.customer', 'visit.property'])
                ->findOrFail($proposal->id);

            if ($now->lessThan($proposal->halfway())) {
                return false;
            }

            if (RescheduleProposal::query()->whereKey($proposal->id)->whereNull('reminded_at')->openAt($now)
                ->update(['reminded_at' => $now]) !== 1) {
                return false;
            }

            $visit = $proposal->visit;
            $visit->customer->notify(VisitNotice::answerReminder(
                $visit,
                $proposal->pro,
                $proposal->options
                    ->map(fn (ProposalOption $option) => $option->proDay->date)
                    ->sortBy(fn (CarbonImmutable $date) => $date->toDateString())
                    ->values()
                    ->all(),
                $proposal->expires_at->setTimezone($visit->property->timezone),
            ));

            return true;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
