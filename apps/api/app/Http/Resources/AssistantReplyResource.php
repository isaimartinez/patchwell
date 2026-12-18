<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Assistant\AssistantAnswer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * POST /visits/{visit}/assistant/messages: the reply, the draft card when there is one, and
 * whether a person was asked for. The reply never proves a change; only the confirm does.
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
        ];
    }
}
