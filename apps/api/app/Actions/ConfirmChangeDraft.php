<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\DraftStatus;
use App\Exceptions\DraftClosed;
use App\Models\ChangeDraft;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * The customer confirms an assistant's draft (design, section 9, rule 5): the only way a draft
 * moves a visit. In one transaction the draft closes once, by UPDATE ... WHERE status = 'pending'
 * AND expires_at > now (else 409 `draft_closed`), and the visit moves through #15's MoveVisit at
 * the version the draft was made at (else 409 `visit_changed`). Any 409 rolls the whole
 * transaction back, so the draft stays pending. No flag is checked: a draft made before the
 * assistant was switched off still confirms until it expires (section 13).
 */
final class ConfirmChangeDraft
{
    public function __construct(
        private readonly MoveVisit $move,
        private readonly Analytics $analytics,
    ) {}

    public function handle(ChangeDraft $draft, User $customer): Visit
    {
        return DB::transaction(function () use ($draft, $customer) {
            $now = CarbonImmutable::now();

            if (ChangeDraft::query()->whereKey($draft->id)->openAt($now)->update(['status' => DraftStatus::Confirmed, 'updated_at' => $now]) !== 1) {
                throw new DraftClosed($draft->visit, 'The draft was closed, or its time ran out.');
            }

            $visit = $this->move->handle($draft->visit, $customer, $draft->option_id, via: 'assistant', expectedVersion: $draft->visit_version);

            $this->analytics->record('Change Draft Confirmed', $customer, ['visit_id' => $draft->visit_id, 'draft_id' => $draft->id]);

            return $visit;
        }, config()->integer('patchwell.transaction_attempts'));
    }
}
