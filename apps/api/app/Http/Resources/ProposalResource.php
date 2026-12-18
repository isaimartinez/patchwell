<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\ProposalStatus;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Visits\DateLabels;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A visit's latest proposal, with every label written by the server (design, section 7, "The
 * proposal in a visit"). Needs `visit` (with `property`), `pro` and `options.proDay` loaded.
 *
 * @mixin RescheduleProposal
 */
final class ProposalResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $visit = $this->visit;
        $zone = $visit->property->timezone;
        $day = DateLabels::day($this->missedDate());
        $pro = $this->pro->firstName();
        $expires = $this->expires_at->setTimezone($zone);

        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'title' => "{$pro} can’t make {$day}",
            'reason' => ['code' => $this->reason->value, 'label' => $this->reason->label()],
            'note' => $this->note,
            'expires_at' => $this->expires_at->toIso8601ZuluString(),
            'expires_label' => 'Answer by '.DateLabels::day($expires).', '.DateLabels::time($expires).'.',
            'no_answer_label' => "With no answer, {$day} stays booked and we look for another pro.",
            'decline_label' => "{$day} stays booked. {$pro} leaves this visit and we look for someone else. We can’t be sure we’ll find one for that day.",
            'options' => $this->options
                ->sortBy(fn (ProposalOption $option) => $option->proDay->date->toDateString())
                ->values()
                ->map(fn (ProposalOption $option) => [
                    'id' => $option->publicId(),
                    'date' => $option->proDay->date->toDateString(),
                    'label' => DateLabels::day($option->proDay->date),
                    'parts' => DateLabels::parts($option->proDay->date),
                ])
                ->all(),
        ];
    }

    /**
     * The date the pro could not make. While the proposal is open the visit cannot move (rule 11),
     * so it is the visit's date. Once accepted, it is where the accepted move started.
     */
    private function missedDate(): CarbonImmutable
    {
        $move = $this->visit->last_move;

        return $this->status === ProposalStatus::Accepted && $move !== null && $move['to'] === $this->accepted_date?->toDateString()
            ? CarbonImmutable::parse($move['from'])
            : $this->visit->scheduled_date;
    }
}
