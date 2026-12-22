<?php

namespace App\Models;

use App\Enums\VisitStatus;
use Carbon\CarbonImmutable;
use Database\Factories\VisitFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Service days are calendar dates with no time zone. The property's zone turns them into instants.
 *
 * @property VisitStatus $status
 * @property CarbonImmutable $original_date
 * @property CarbonImmutable $scheduled_date
 * @property CarbonImmutable $window_start
 * @property CarbonImmutable $window_end
 * @property CarbonImmutable|null $completed_at
 * @property array{from: string, to: string, by: string, reason: string|null, note: string|null, inside_window?: bool, picked_offer?: bool, at: string}|null $last_move
 * @property CarbonImmutable|null $pro_tried_at when the pro first moved the visit or offered dates (#17)
 * @property list<string>|null $refused_dates the dates its pro said they cannot make (#71)
 * @property int $version
 * @property string $brand the customer's, and the pro's: the database refuses any other (#14)
 */
#[Fillable([
    'customer_id', 'pro_id', 'property_id', 'status', 'service', 'original_date', 'scheduled_date',
    'window_start', 'window_end', 'last_move', 'version', 'completed_at', 'brand',
])]
class Visit extends Model
{
    /** @use HasFactory<VisitFactory> */
    use HasFactory, HasUlids;

    protected static function booted(): void
    {
        // A visit takes its customer's brand. The composite foreign keys then refuse a pro of
        // another brand. The seeder runs without model events, so it sets the brand itself.
        static::creating(function (Visit $visit) {
            $visit->brand ??= User::query()->whereKey($visit->customer_id)->value('brand');
        });
    }

    protected function casts(): array
    {
        return [
            'status' => VisitStatus::class,
            'original_date' => 'immutable_date:Y-m-d',
            'scheduled_date' => 'immutable_date:Y-m-d',
            'window_start' => 'immutable_date:Y-m-d',
            'window_end' => 'immutable_date:Y-m-d',
            'last_move' => 'array',
            'version' => 'integer',
            'completed_at' => 'immutable_datetime',
            'pro_tried_at' => 'immutable_datetime',
            'refused_dates' => 'array',
        ];
    }

    /**
     * The raw `refused_dates` once its pro said more (rule 2, #71): a day they take or offer is one
     * they can make after all, and the day they `$missed` is one they cannot.
     *
     * @param  list<CarbonImmutable>  $canMake
     */
    public function refusedAfter(array $canMake, ?CarbonImmutable $missed = null): string
    {
        $can = array_map(fn (CarbonImmutable $date) => $date->toDateString(), $canMake);
        $dates = array_diff([...($this->refused_dates ?? []), ...($missed === null ? [] : [$missed->toDateString()])], $can);

        return json_encode(array_values(array_unique($dates)), JSON_THROW_ON_ERROR);
    }

    /** @return BelongsTo<User, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    /** @return BelongsTo<User, $this> */
    public function pro(): BelongsTo
    {
        return $this->belongsTo(User::class, 'pro_id');
    }

    /** @return BelongsTo<Property, $this> */
    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    /**
     * The visit's latest proposal, open or closed. At most one is pending (design, section 6), and
     * ids are ULIDs, so the latest has the highest id.
     *
     * @return HasOne<RescheduleProposal, $this>
     */
    public function proposal(): HasOne
    {
        return $this->hasOne(RescheduleProposal::class)->latestOfMany();
    }

    /**
     * Every proposal on the visit, whatever its status and pro: the limit of two per pro counts
     * withdrawn ones too (rule 9).
     *
     * @return HasMany<RescheduleProposal, $this>
     */
    public function proposals(): HasMany
    {
        return $this->hasMany(RescheduleProposal::class);
    }

    /** @return HasMany<ChangeDraft, $this> */
    public function changeDrafts(): HasMany
    {
        return $this->hasMany(ChangeDraft::class);
    }

    /** @return HasMany<AssistantMessage, $this> */
    public function assistantMessages(): HasMany
    {
        return $this->hasMany(AssistantMessage::class);
    }

    public function isCustomer(User $user): bool
    {
        return $this->customer_id === $user->id;
    }

    /** True only for the visit's current pro. A released pro is no longer one. */
    public function isPro(User $user): bool
    {
        return $this->pro_id !== null && $this->pro_id === $user->id;
    }
}
