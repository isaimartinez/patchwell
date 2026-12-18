<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\VisitAction;
use App\Exceptions\VisitNotMovable;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;

/**
 * The one list of days a customer can pick now (rules 2, 10 and 11), for `move-options` and for
 * `move`. While a proposal is open, only its dates. Otherwise, when VisitActions allows "Change
 * the date", the visit's pro's days that are tomorrow or later in the property's zone, not the
 * visit's own date, with room. Needs the visit's `property`, `proposal.pro` and
 * `proposal.options.proDay` loaded.
 */
final class MoveOptions
{
    public function __construct(private readonly VisitActions $actions) {}

    /** @return list<MoveOption> sorted by date */
    public function for(Visit $visit, User $viewer, CarbonInterface $now): array
    {
        $actions = $this->actions->for($visit, $viewer, $now);

        if ($actions->allows(VisitAction::AcceptProposal) && ($proposal = $this->actions->openProposal($visit, $now)) !== null) {
            return $proposal->options
                ->map(fn (ProposalOption $option) => $this->option($visit, $option->publicId(), $option->proDay->date))
                ->sortBy(fn (MoveOption $option) => $option->date->toDateString())
                ->values()
                ->all();
        }

        if (! $actions->allows(VisitAction::ChangeDate)) {
            throw new VisitNotMovable($visit);
        }

        return $this->days($visit, $now)
            ->whereColumn('booked', '<', 'capacity')
            ->orderBy('date')
            ->get()
            ->map(fn (ProDay $day) => $this->option($visit, $day->publicId(), $day->date))
            ->values()
            ->all();
    }

    /**
     * Whether `for` lists this option id now: the one check behind saving an assistant's draft
     * and showing it again (#16). Throws VisitNotMovable as `for` does, when the date cannot
     * change at all.
     */
    public function lists(Visit $visit, User $viewer, string $optionId, CarbonInterface $now): bool
    {
        foreach ($this->for($visit, $viewer, $now) as $option) {
            if ($option->id === $optionId) {
                return true;
            }
        }

        return false;
    }

    /**
     * The day `for` would list for this id, whether or not it has room: the room is taken only by
     * the conditional update in ProDays, so two customers cannot both pass a read of it.
     */
    public function day(Visit $visit, string $proDayId, CarbonInterface $now): ?ProDay
    {
        return $this->days($visit, $now)->whereKey($proDayId)->first();
    }

    /** @return Builder<ProDay> the visit's pro's days from tomorrow in the property's zone, but its own date */
    private function days(Visit $visit, CarbonInterface $now): Builder
    {
        $tomorrow = CarbonImmutable::instance($now)->setTimezone($visit->property->timezone)->addDay()->toDateString();

        return ProDay::query()
            ->where('pro_id', $visit->pro_id)
            ->where('date', '>=', $tomorrow)
            ->where('date', '!=', $visit->scheduled_date->toDateString());
    }

    private function option(Visit $visit, string $id, CarbonImmutable $date): MoveOption
    {
        return new MoveOption($id, $date, $date->betweenIncluded($visit->window_start, $visit->window_end));
    }
}
