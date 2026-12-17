<?php

namespace App\Models;

use App\Enums\HandoffReason;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

/**
 * A customer asked for a person to look at a visit.
 *
 * @property HandoffReason $reason
 */
#[Fillable(['visit_id', 'user_id', 'reason', 'via'])]
class Handoff extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'reason' => HandoffReason::class,
        ];
    }
}
