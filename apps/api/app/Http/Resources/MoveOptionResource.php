<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Visits\DateLabels;
use App\Visits\MoveOption;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A day the visit can move to, with labels written by the server. The id is opaque: the app sends
 * it back to `move` and never builds a date (design, section 7).
 *
 * @property MoveOption $resource
 */
final class MoveOptionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $date = $this->resource->date;

        return [
            'id' => $this->resource->id,
            'date' => $date->toDateString(),
            'label' => DateLabels::day($date),
            'parts' => DateLabels::parts($date),
            'inside_window' => $this->resource->insideWindow,
        ];
    }
}
