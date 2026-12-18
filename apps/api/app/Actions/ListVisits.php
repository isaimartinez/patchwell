<?php

declare(strict_types=1);

namespace App\Actions;

use App\Enums\VisitStatus;
use App\Http\Resources\VisitResource;
use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use App\Visits\VisitCursor;
use App\Visits\VisitPage;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

final class ListVisits
{
    /**
     * A customer's visits, or the visits where a pro is the current pro. "Next date first":
     * upcoming visits (scheduled or looking for a pro, today or later in the property's zone)
     * by date, then every other visit, newest first. Both by id within a day.
     */
    public function handle(User $user, ?VisitCursor $after = null): VisitPage
    {
        $size = config()->integer('patchwell.page_size');
        $column = $user->isPro() ? 'pro_id' : 'customer_id';
        $upcoming = $this->upcoming($column, $user);

        $visits = [];
        if ($after === null || $after->part === VisitCursor::UPCOMING) {
            $visits = $this->page($column, $user, VisitCursor::UPCOMING, $upcoming, $after, $size + 1);
        }
        if (count($visits) <= $size) {
            $rest = $this->page($column, $user, VisitCursor::REST, $upcoming, $after?->part === VisitCursor::REST ? $after : null, $size + 1 - count($visits));
            $visits = [...$visits, ...$rest];
        }

        $more = count($visits) > $size;
        $visits = array_slice($visits, 0, $size);
        $last = end($visits);
        $next = $more && $last !== false
            ? new VisitCursor($last['part'], $last['visit']->scheduled_date->toDateString(), $last['visit']->id)
            : null;

        return new VisitPage(array_column($visits, 'visit'), $next);
    }

    /**
     * Upcoming, in portable SQL: for each zone of this user's properties, the visits at a
     * property in that zone dated today or later there.
     *
     * @return callable(Builder<Visit>): void
     */
    private function upcoming(string $column, User $user): callable
    {
        $zones = Property::query()
            ->whereIn('id', Visit::query()->where($column, $user->id)->select('property_id'))
            ->distinct()
            ->pluck('timezone');

        return function (Builder $query) use ($zones) {
            $query->whereIn('status', [VisitStatus::Scheduled, VisitStatus::NeedsPro])
                ->where(function (Builder $query) use ($zones) {
                    $query->whereRaw('1 = 0');
                    foreach ($zones as $zone) {
                        $query->orWhere(fn (Builder $query) => $query
                            ->whereIn('property_id', Property::query()->where('timezone', $zone)->select('id'))
                            ->where('scheduled_date', '>=', CarbonImmutable::now($zone)->toDateString()));
                    }
                });
        };
    }

    /**
     * @param  callable(Builder<Visit>): void  $upcoming
     * @return list<array{part: string, visit: Visit}>
     */
    private function page(string $column, User $user, string $part, callable $upcoming, ?VisitCursor $after, int $limit): array
    {
        $direction = $part === VisitCursor::UPCOMING ? 'asc' : 'desc';
        $beyond = $part === VisitCursor::UPCOMING ? '>' : '<';

        return Visit::query()
            ->where($column, $user->id)
            ->when($part === VisitCursor::UPCOMING, fn (Builder $query) => $query->where($upcoming), fn (Builder $query) => $query->whereNot($upcoming))
            ->when($after, fn (Builder $query, VisitCursor $after) => $query->where(fn (Builder $query) => $query
                ->where('scheduled_date', $beyond, $after->date)
                ->orWhere(fn (Builder $query) => $query->where('scheduled_date', $after->date)->where('id', $beyond, $after->id))))
            ->with(VisitResource::WITH)
            ->orderBy('scheduled_date', $direction)
            ->orderBy('id', $direction)
            ->limit($limit)
            ->get()
            ->map(fn (Visit $visit) => ['part' => $part, 'visit' => $visit])
            ->values()
            ->all();
    }
}
