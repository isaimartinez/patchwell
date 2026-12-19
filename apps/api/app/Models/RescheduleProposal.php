<?php

namespace App\Models;

use App\Enums\ProposalStatus;
use App\Enums\RescheduleReason;
use App\Policies\ProposalPolicy;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UsePolicy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A pro's offer of other dates (design, sections 4 and 6). Its options hold their days while it
 * is pending. It is closed once, by a conditional update on `status`.
 *
 * @property ProposalStatus $status
 * @property CarbonImmutable $missed_date
 * @property RescheduleReason $reason
 * @property CarbonImmutable|null $accepted_date
 * @property CarbonImmutable $expires_at
 * @property CarbonImmutable|null $closed_at
 * @property CarbonImmutable $created_at
 */
#[Fillable(['visit_id', 'pro_id', 'missed_date', 'reason', 'note', 'status', 'accepted_date', 'expires_at', 'reminded_at', 'closed_at'])]
#[UsePolicy(ProposalPolicy::class)]
class RescheduleProposal extends Model
{
    use HasUlids;

    protected function casts(): array
    {
        return [
            'status' => ProposalStatus::class,
            'reason' => RescheduleReason::class,
            'missed_date' => 'immutable_date:Y-m-d',
            'accepted_date' => 'immutable_date:Y-m-d',
            'expires_at' => 'immutable_datetime',
            'reminded_at' => 'immutable_datetime',
            'closed_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Visit, $this> */
    public function visit(): BelongsTo
    {
        return $this->belongsTo(Visit::class);
    }

    /** @return BelongsTo<User, $this> */
    public function pro(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pro_id');
    }

    /** @return HasMany<ProposalOption, $this> */
    public function options(): HasMany
    {
        return $this->hasMany(ProposalOption::class, 'proposal_id');
    }

    /**
     * The condition every close runs with (design, section 6): UPDATE ... WHERE status =
     * 'pending' AND expires_at > now. A proposal is closed once.
     *
     * @param  Builder<self>  $query
     */
    public function scopeOpenAt(Builder $query, CarbonInterface $now): void
    {
        $query->where('status', ProposalStatus::Pending)->where('expires_at', '>', $now);
    }

    /**
     * The condition the expiry runs with (#18): UPDATE ... WHERE status = 'pending' AND
     * expires_at <= now. The opposite deadline of `openAt`, so at any instant only one of them holds.
     *
     * @param  Builder<self>  $query
     */
    public function scopeLateAt(Builder $query, CarbonInterface $now): void
    {
        $query->where('status', ProposalStatus::Pending)->where('expires_at', '<=', $now);
    }

    /** Pending and before its deadline: the customer can still answer it. */
    public function isOpenAt(CarbonInterface $now): bool
    {
        return $this->status === ProposalStatus::Pending && $this->expires_at->greaterThan($now);
    }

    /** Pending and past its deadline: it still holds its days until it expires (row 8). */
    public function isLateAt(CarbonInterface $now): bool
    {
        return $this->status === ProposalStatus::Pending && $this->expires_at->lessThanOrEqualTo($now);
    }

    /** Halfway from when it was made to its deadline: when the customer is reminded (#18). */
    public function halfway(): CarbonImmutable
    {
        return $this->created_at->addSeconds((int) floor($this->created_at->diffInSeconds($this->expires_at) / 2));
    }
}
