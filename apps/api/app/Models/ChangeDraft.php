<?php

namespace App\Models;

use App\Enums\DraftStatus;
use App\Policies\ChangeDraftPolicy;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UsePolicy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A date change the assistant prepared (design, sections 4 and 6). Nothing has moved until the
 * customer confirms it. It holds no day, lasts `draft_minutes`, and a visit has at most one
 * pending. It is closed once, by a conditional update on `status`.
 *
 * @property DraftStatus $status
 * @property string $option_id
 * @property int $visit_version
 * @property CarbonImmutable $expires_at
 * @property CarbonImmutable $created_at
 */
#[Fillable(['visit_id', 'pro_day_id', 'proposal_option_id', 'option_id', 'visit_version', 'status', 'expires_at'])]
#[UsePolicy(ChangeDraftPolicy::class)]
class ChangeDraft extends Model
{
    use HasUlids;

    protected function casts(): array
    {
        return [
            'status' => DraftStatus::class,
            'visit_version' => 'integer',
            'expires_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Visit, $this> */
    public function visit(): BelongsTo
    {
        return $this->belongsTo(Visit::class);
    }

    /** @return BelongsTo<ProDay, $this> */
    public function proDay(): BelongsTo
    {
        return $this->belongsTo(ProDay::class);
    }

    /**
     * The condition every close runs with: UPDATE ... WHERE status = 'pending' AND expires_at >
     * now. A late pending draft counts as closed even before anything marks it `expired`.
     *
     * @param  Builder<self>  $query
     */
    public function scopeOpenAt(Builder $query, CarbonInterface $now): void
    {
        $query->where('status', DraftStatus::Pending)->where('expires_at', '>', $now);
    }
}
