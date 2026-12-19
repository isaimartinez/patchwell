<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Notifications\DatabaseNotification;

/**
 * A stored notice, with the words written when it was made (#17). `visit_id` stays even when the
 * reader can no longer open the visit.
 *
 * @property DatabaseNotification $resource
 */
final class NotificationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var array{code: string, title: string, body: string, visit_id: string} $data */
        $data = $this->resource->data;

        return [
            'id' => $this->resource->id,
            'code' => $data['code'],
            'title' => $data['title'],
            'body' => $data['body'],
            'visit_id' => $data['visit_id'],
            'created_at' => $this->resource->created_at?->toIso8601ZuluString(),
        ];
    }
}
