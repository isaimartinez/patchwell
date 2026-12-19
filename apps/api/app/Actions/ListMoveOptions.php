<?php

declare(strict_types=1);

namespace App\Actions;

use App\Http\Resources\VisitResource;
use App\Models\User;
use App\Models\Visit;
use App\Visits\MoveOption;
use App\Visits\MoveOptions;

final class ListMoveOptions
{
    public function __construct(private readonly MoveOptions $options) {}

    /**
     * The days this user can move the visit to now: the customer's, or the visit's pro's marked
     * inside or outside the window (#17). 409 `visit_not_movable` when there are none to choose
     * from because the date cannot change.
     *
     * @return list<MoveOption>
     */
    public function handle(Visit $visit, User $user): array
    {
        // Everything VisitActions reads for either side, and the 409's visit.
        $visit->load(VisitResource::WITH);

        return $this->options->for($visit, $user, now());
    }
}
