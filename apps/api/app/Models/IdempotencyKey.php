<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** The saved response of a request that succeeded, kept for retries (design, section 7). */
#[Fillable(['user_id', 'key', 'fingerprint', 'status_code', 'body', 'created_at'])]
class IdempotencyKey extends Model
{
    use Prunable;

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'status_code' => 'integer',
            'created_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @param  Builder<self>  $query */
    public function scopeExpired(Builder $query): void
    {
        $query->where('created_at', '<=', now()->subHours(config()->integer('patchwell.idempotency_key_hours')));
    }

    /** @return Builder<static> */
    public function prunable(): Builder
    {
        return static::query()->expired();
    }
}
