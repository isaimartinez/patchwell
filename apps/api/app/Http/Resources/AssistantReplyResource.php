<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Assistant\AssistantAnswer;
use App\Assistant\OfferedDays;
use App\Assistant\OfferedOption;
use App\Visits\DateLabels;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * POST /visits/{visit}/assistant/messages: the reply, the draft card when there is one, whether a
 * person was asked for, and the days to pick from while that switch is on. The reply never proves
 * a change; only the confirm does.
 *
 * @property AssistantAnswer $resource
 */
final class AssistantReplyResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $draft = $this->resource->draft;

        return [
            'reply' => $this->resource->reply,
            'draft' => $draft === null ? null : (new ChangeDraftResource($draft))->resolve($request),
            'handed_off' => $this->resource->handedOff,
            ...(config()->boolean('patchwell.flags.assistant_days') ? ['offered_days' => $this->days($this->resource->days)] : []),
        ];
    }

    /** @return array{reply: string, options: list<array<string, mixed>>}|null */
    private function days(?OfferedDays $days): ?array
    {
        return $days === null ? null : [
            'reply' => $days->reply,
            'options' => array_map(fn (OfferedOption $option) => [
                'id' => $option->optionId,
                'date' => $option->date->toDateString(),
                'label' => DateLabels::day($option->date),
                'parts' => DateLabels::parts($option->date),
            ], $days->options),
        ];
    }
}
