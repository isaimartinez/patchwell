<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Assistant\Conversation;
use App\Models\AssistantMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * GET /visits/{visit}/assistant/messages: the last messages, the draft the customer can still
 * confirm, and whether a person was asked for.
 *
 * @property Conversation $resource
 */
final class ConversationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $draft = $this->resource->draft;

        return [
            'messages' => $this->resource->messages->map(fn (AssistantMessage $message) => (new AssistantMessageResource($message))->resolve($request))->all(),
            'draft' => $draft === null ? null : (new ChangeDraftResource($draft))->resolve($request),
            'handed_off' => $this->resource->handedOff,
        ];
    }
}
