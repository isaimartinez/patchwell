<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Assistant\Tools\DraftMove;
use App\Models\ChangeDraft;
use App\Visits\DateLabels;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The draft card: the visit's date now, the new one, the pro, and the server's line that nothing
 * has changed yet (design, section 9, rule 7). "From" is the visit's date as it is now: if the
 * visit moved since the draft was made, the confirm fails with `visit_changed`.
 *
 * @mixin ChangeDraft
 */
final class ChangeDraftResource extends JsonResource
{
    /** What this resource reads. */
    public const WITH = ['visit', 'proDay.pro'];

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $to = $this->proDay->date;

        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'from' => self::day($this->visit->scheduled_date),
            'to' => self::day($to),
            'pro' => ['name' => $this->proDay->pro->name, 'first_name' => $this->proDay->pro->firstName()],
            'line' => DraftMove::LINE,
            'confirm_label' => 'Move to '.$to->format('l'),
            'expires_at' => $this->expires_at->toIso8601ZuluString(),
        ];
    }

    /** @return array{date: string, label: string, parts: array{weekday: string, day: string, month: string}} */
    private static function day(CarbonImmutable $date): array
    {
        return ['date' => $date->toDateString(), 'label' => DateLabels::day($date), 'parts' => DateLabels::parts($date)];
    }
}
