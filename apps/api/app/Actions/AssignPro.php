<?php

declare(strict_types=1);

namespace App\Actions;

use App\Analytics\Analytics;
use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Exceptions\AssignRefused;
use App\Exceptions\VisitChanged;
use App\Http\Resources\VisitResource;
use App\Models\ProDay;
use App\Models\User;
use App\Models\Visit;
use App\Notifications\VisitNotice;
use App\Visits\DateLabels;
use App\Visits\ProDays;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Another pro takes a visit that needs one, on the same date (row 10, #18). The demo has no pro
 * matching, so a person runs `patchwell:assign-pro`. In one transaction, on a fresh read: the rules
 * below, a place on the new pro's day with the conditional hold, then the visit gets its pro and
 * `scheduled` at its version and only while it still needs a pro, and `Visit Assigned` is written
 * for the new pro. The customer is told after the commit, only while the expiry switch is on, since
 * the app learns `pro_assigned` in #18's last PR. A lost race rolls everything back. On a deadlock
 * it is tried again up to `transaction_attempts` times.
 */
final class AssignPro
{
    public function __construct(
        private readonly ProDays $days,
        private readonly Analytics $analytics,
    ) {}

    /**
     * @param  User|null  $pro  null picks the brand's first pro with room on the date, other than the released one
     * @return Visit the visit, scheduled with its new pro
     *
     * @throws AssignRefused when the visit or the pro breaks a rule, with why
     * @throws VisitChanged when the visit changed between its read and its update
     */
    public function handle(Visit $visit, ?User $pro = null): Visit
    {
        return DB::transaction(function () use ($visit, $pro) {
            $visit = Visit::query()->with(['property', 'customer', 'proposal'])->findOrFail($visit->id);
            $date = DateLabels::day($visit->scheduled_date);

            if ($visit->status !== VisitStatus::NeedsPro) {
                throw new AssignRefused("The visit is {$visit->status->value}. Only a visit that needs a pro can be given to another one.");
            }
            if ($visit->scheduled_date->toDateString() < CarbonImmutable::now($visit->property->timezone)->toDateString()) {
                throw new AssignRefused("{$date} has passed.");
            }

            // The pro of the latest proposal left the visit by its decline or expiry (rows 7 and 8).
            $released = $visit->proposal?->pro_id;
            $pro ??= $this->firstWithRoom($visit, $released)
                ?? throw new AssignRefused("No other pro of {$visit->brand} has room on {$date}.");
            $day = $this->dayOf($visit, $pro, $released, $date);

            if (! $this->days->hold([$day->id])) {
                throw new AssignRefused("{$pro->name} has no room on {$date}.");
            }

            if (Visit::query()
                ->whereKey($visit->id)
                ->where('version', $visit->version)
                ->where('status', VisitStatus::NeedsPro)
                // The released pro's last move and refused dates go too: they are not the new pro's (row 10 is row 1).
                ->increment('version', 1, ['status' => VisitStatus::Scheduled->value, 'pro_id' => $pro->id, 'last_move' => null, 'refused_dates' => null]) !== 1) {
                throw new VisitChanged($visit, 'The visit changed during the assignment.');
            }

            $this->analytics->record('Visit Assigned', $pro, [
                'visit_id' => $visit->id,
                'original_date' => $visit->original_date->toDateString(),
            ]);

            if (config()->boolean('patchwell.flags.proposal_expiry')) {
                $visit->customer->notify(VisitNotice::proAssigned($visit, $pro, $visit->scheduled_date));
            }

            return $visit->fresh(VisitResource::WITH) ?? $visit;
        }, config()->integer('patchwell.transaction_attempts'));
    }

    /** The brand's first pro, by id, with room on the visit's date, other than the released one. */
    private function firstWithRoom(Visit $visit, ?int $released): ?User
    {
        return User::query()
            ->where('role', Role::Pro)
            ->where('brand', $visit->brand)
            ->when($released !== null, fn ($query) => $query->whereKeyNot($released))
            ->whereIn('id', ProDay::query()->select('pro_id')
                ->where('date', $visit->scheduled_date->toDateString())
                ->whereColumn('booked', '<', 'capacity'))
            ->orderBy('id')
            ->first();
    }

    /** The pro's day on the visit's date, once the pro may take the visit. Room is left to the hold. */
    private function dayOf(Visit $visit, User $pro, ?int $released, string $date): ProDay
    {
        if (! $pro->isPro()) {
            throw new AssignRefused("{$pro->name} is not a pro.");
        }
        if ($pro->brand !== $visit->brand) {
            throw new AssignRefused("{$pro->name} is a pro of {$pro->brand}, and the visit is {$visit->brand}’s.");
        }
        if ($pro->id === $released) {
            throw new AssignRefused("{$pro->name} was released from this visit. Pick another pro.");
        }

        return ProDay::query()->where('pro_id', $pro->id)->where('date', $visit->scheduled_date->toDateString())->first()
            ?? throw new AssignRefused("{$pro->name} does not work on {$date}.");
    }
}
