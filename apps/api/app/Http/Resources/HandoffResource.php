<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Handoff;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Handoff */
final class HandoffResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'visit_id' => $this->visit_id,
            'reason' => $this->reason->value,
            'created_at' => $this->created_at?->toIso8601ZuluString(),
        ];
    }
}
