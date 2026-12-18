<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\AssistantMessage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin AssistantMessage */
final class AssistantMessageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'role' => $this->role->value,
            'body' => $this->body,
            'created_at' => $this->created_at->toIso8601ZuluString(),
        ];
    }
}
