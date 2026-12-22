<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\RescheduleReason;
use App\Enums\VisitAction;
use App\Models\User;
use App\Models\Visit;
use App\Visits\BlockedAction;
use App\Visits\DateLabels;
use App\Visits\VisitActions;
use App\Visits\VisitNotice;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A visit as the person asking sees it. Needs `property`, `customer` and `pro` loaded.
 *
 * @mixin Visit
 */
final class VisitResource extends JsonResource
{
    /** What this resource reads. Load it with the visit, so nothing is loaded one by one. */
    public const WITH = ['property', 'customer', 'pro', 'proposal.pro', 'proposal.options.proDay', 'proposals'];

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
            $this->mergeWhen(! $viewer->isPro(), fn () => ['pro' => $this->pro === null ? null : self::person($this->pro)]),
            $this->mergeWhen($viewer->isPro(), fn () => ['customer' => self::person($this->customer)]),
            'notice' => app(VisitNotice::class)->for($this->resource, $viewer, $now),
            'last_move' => $this->lastMove(),
            // A pro who took the visit from another (row 10, #18) sees row 1: not the other pro's proposal.
            'proposal' => $this->proposal === null || ($viewer->isPro() && $this->proposal->pro_id !== $viewer->id) ? null : (new ProposalResource($this->proposal->setRelation('visit', $this->resource)))->resolve($request),
            'allowed_actions' => array_map(fn (VisitAction $action) => $action->value, $actions->allowed),
            'blocked_actions' => array_map(fn (BlockedAction $blocked) => [
                'action' => $blocked->action->value,
                'code' => $blocked->reason->value,
                'label' => $blocked->label,
            ], $actions->blocked),
        ];
    }

    /** @return array{name: string, first_name: string} Both names, so the app never splits one. */
    private static function person(User $user): array
    {
        return ['name' => $user->name, 'first_name' => $user->firstName()];
    }

    /**
     * Rows 3, 4 and 6: who moved the visit last, from where and why, and whether the new date was
     * inside the window it had (#17). Moves saved before #17 have no `inside_window`: false.
     *
     * @return array<string, mixed>|null
     */
    private function lastMove(): ?array
    {
        $move = $this->last_move;
        if ($move === null) {
            return null;
        }

        $day = fn (string $date) => ['date' => $date, 'label' => DateLabels::day(CarbonImmutable::parse($date))];
        $reason = $move['reason'] === null ? null : RescheduleReason::from($move['reason']);

        return [
            'from' => $day($move['from']),
            // What the visit's row says instead of "Confirmed" (#71).
            'from_label' => 'Moved from '.DateLabels::short(CarbonImmutable::parse($move['from'])),
            'to' => $day($move['to']),
            'by' => $move['by'],
            'reason' => $reason === null ? null : ['code' => $reason->value, 'label' => $reason->label()],
            'note' => $move['note'],
            'inside_window' => $move['inside_window'] ?? false,
            // Whether the customer picked one of the pro's dates, so the pro reads "picked" and not
            // "moved". A move written before #17 has no key: only an accept gave the customer a reason.
            'picked_offer' => $move['picked_offer'] ?? ($move['by'] === 'customer' && $move['reason'] !== null),
            'at' => $move['at'],
        ];
    }
}
