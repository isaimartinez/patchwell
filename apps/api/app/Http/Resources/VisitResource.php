<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\VisitAction;
use App\Models\User;
use App\Models\Visit;
use App\Visits\BlockedAction;
use App\Visits\DateLabels;
use App\Visits\VisitActions;
use App\Visits\VisitNotice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A visit as the person asking sees it. Needs `property`, `customer` and `pro` loaded.
 *
 * @mixin Visit
 */
final class VisitResource extends JsonResource
{
    /** @return array<int|string, mixed> `mergeWhen` entries have int keys until they are merged */
    public function toArray(Request $request): array
    {
        /** @var User $viewer */
        $viewer = $request->user();
        $now = now();
        $actions = app(VisitActions::class)->for($this->resource, $viewer, $now);

        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'service' => $this->service,
            'scheduled_date' => [
                'date' => $this->scheduled_date->toDateString(),
                'label' => DateLabels::day($this->scheduled_date),
            ],
            'window' => [
                'start' => $this->window_start->toDateString(),
                'end' => $this->window_end->toDateString(),
                'label' => DateLabels::window($this->window_start, $this->window_end),
            ],
            // Each side sees the other person's name.
            $this->mergeWhen(! $viewer->isPro(), fn () => ['pro' => $this->pro === null ? null : ['name' => $this->pro->name]]),
            $this->mergeWhen($viewer->isPro(), fn () => ['customer' => ['name' => $this->customer->name]]),
            'notice' => app(VisitNotice::class)->for($this->resource, $viewer, $now),
            'last_move' => null, // Moves arrive with #13 and #15
            'proposal' => null,
            'allowed_actions' => array_map(fn (VisitAction $action) => $action->value, $actions->allowed),
            'blocked_actions' => array_map(fn (BlockedAction $blocked) => [
                'action' => $blocked->action->value,
                'code' => $blocked->reason->value,
                'label' => $blocked->label,
            ], $actions->blocked),
        ];
    }
}
