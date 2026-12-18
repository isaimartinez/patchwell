<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Assistant\OfferedOption;
use App\Enums\DraftStatus;
use App\Models\ChangeDraft;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Saves the assistant's draft (design, sections 4 and 8). In one transaction: the visit's
 * pending draft closes first, as `expired` if its time ran out or `discarded` if not, so the
 * unique pending index never blocks; then the new draft is saved at the visit's current version
 * and the event is written. The draft holds no day: the confirm checks the day and the version.
 */
final class CreateChangeDraft
{
    public function __construct(private readonly Analytics $analytics) {}

    public function handle(Visit $visit, User $customer, OfferedOption $option): ChangeDraft
    {
        return DB::transaction(function () use ($visit, $customer, $option) {
            $now = CarbonImmutable::now();
            $this->closePending($visit, $customer, $now);

            $draft = ChangeDraft::query()->create([
                'visit_id' => $visit->id,
                'pro_day_id' => $option->proDayId,
                'proposal_option_id' => $option->proposalOptionId,
                'option_id' => $option->optionId,
                'visit_version' => $visit->version,
                'status' => DraftStatus::Pending,
                'expires_at' => $now->addMinutes(config()->integer('patchwell.assistant.draft_minutes')),
            ]);

            $this->analytics->record('Change Draft Created', $customer, ['visit_id' => $visit->id, 'draft_id' => $draft->id]);

            return $draft;
        }, config()->integer('patchwell.transaction_attempts'));
    }

    private function closePending(Visit $visit, User $customer, CarbonImmutable $now): void
    {
        $older = ChangeDraft::query()->where('visit_id', $visit->id)->where('status', DraftStatus::Pending)->first();
        if ($older === null) {
            return;
        }

        $late = $older->expires_at->lessThanOrEqualTo($now);
        $closed = ChangeDraft::query()->whereKey($older->id)->where('status', DraftStatus::Pending)
            ->update(['status' => $late ? DraftStatus::Expired : DraftStatus::Discarded, 'updated_at' => $now]);

        // Only a draft the customer could still have confirmed counts as discarded.
        if ($closed === 1 && ! $late) {
            $this->analytics->record('Change Draft Discarded', $customer, ['visit_id' => $visit->id, 'draft_id' => $older->id]);
        }
    }
}
