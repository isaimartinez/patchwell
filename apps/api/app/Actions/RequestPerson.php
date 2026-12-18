<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\HandoffReason;
use App\Enums\VisitAction;
use App\Exceptions\VisitNotMovable;
use App\Models\Handoff;
use App\Models\User;
use App\Models\Visit;
use App\Visits\VisitActions;
use Illuminate\Support\Facades\DB;

final class RequestPerson
{
    public function __construct(
        private readonly VisitActions $actions,
        private readonly Analytics $analytics,
    ) {}

    /** Records that the customer wants a person to look at the visit. Nobody answers in the demo. */
    public function handle(Visit $visit, User $customer, HandoffReason $reason): Handoff
    {
        if (! $this->actions->for($visit, $customer, now())->allows(VisitAction::RequestPerson)) {
            throw new VisitNotMovable($visit);
        }

        return DB::transaction(function () use ($visit, $customer, $reason) {
            $handoff = Handoff::query()->create([
                'visit_id' => $visit->id,
                'user_id' => $customer->id,
                'reason' => $reason,
                'via' => 'buttons',
            ]);

            $this->analytics->record('Person Requested', $customer, [
                'visit_id' => $visit->id,
                'reason' => $reason->value,
                'via' => 'buttons',
            ]);

            return $handoff;
        });
    }
}
