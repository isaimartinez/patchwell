<?php

namespace App\Models;

use App\Enums\MessageRole;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/**
 * One message of the conversation about a visit. Messages are free text and may hold personal
 * data, so they are deleted after `retention_days` (design, section 9, "Privacy").
 *
 * @property MessageRole $role
 * @property string $body
 * @property CarbonImmutable $created_at
 */
#[Fillable(['visit_id', 'role', 'body', 'created_at'])]
class AssistantMessage extends Model
{
    use HasUlids, Prunable;

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'role' => MessageRole::class,
            'created_at' => 'immutable_datetime',
        ];
    }

    /** @return Builder<static> */
    public function prunable(): Builder
    {
        return static::query()->where('created_at', '<=', now()->subDays(config()->integer('patchwell.assistant.retention_days')));
    }
}
