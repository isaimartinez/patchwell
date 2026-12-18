<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\DraftStatus;
use App\Exceptions\DraftClosed;
use App\Http\Resources\ChangeDraftResource;
use App\Models\ChangeDraft;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * "Not this" (design, section 4). The draft closes once, by a conditional update: pending and
 * in time. Anything else is 409 `draft_closed` with the visit. No flag is checked, so a draft
 * made before the assistant was switched off can still be closed.
 */
final class DiscardChangeDraft
{
    public function __construct(private readonly Analytics $analytics) {}

    public function handle(ChangeDraft $draft, User $customer): ChangeDraft
    {
        return DB::transaction(function () use ($draft, $customer) {
            $now = CarbonImmutable::now();

            if (ChangeDraft::query()->whereKey($draft->id)->openAt($now)->update(['status' => DraftStatus::Discarded, 'updated_at' => $now]) !== 1) {
                throw new DraftClosed($draft->visit, 'The draft was closed, or its time ran out.');
            }

            $this->analytics->record('Change Draft Discarded', $customer, ['visit_id' => $draft->visit_id, 'draft_id' => $draft->id]);

            return $draft->fresh(ChangeDraftResource::WITH) ?? $draft;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
