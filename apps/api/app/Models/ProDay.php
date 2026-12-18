<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Database\Factories\ProDayFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A day a pro works. `booked` counts visits plus held offers and never passes `capacity`. The API
 * shows it as `pd_` and its id, a day a visit can move to (design, section 7).
 *
 * @property CarbonImmutable $date
 */
#[Fillable(['pro_id', 'date', 'capacity', 'booked'])]
class ProDay extends Model
{
    /** @use HasFactory<ProDayFactory> */
    use HasFactory, HasUlids;

    public const PREFIX = 'pd_';

    protected function casts(): array
    {
        return [
            'date' => 'immutable_date:Y-m-d',
            'capacity' => 'integer',
            'booked' => 'integer',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function pro(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pro_id');
    }

    public function publicId(): string
    {
        return self::PREFIX.$this->id;
    }
}
