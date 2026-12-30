<?php

declare(strict_types=1);

namespace App\Actions;

use App\Enums\VisitStatus;
use App\Http\Resources\VisitResource;
use App\Models\Property;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Visits\VisitCursor;
use App\Visits\VisitPage;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Throwable;

final class ListVisits
{
    public function __construct(private readonly ExpireProposal $expire) {}

    /**
     * A customer's visits, or the visits where a pro is the current pro. "Next date first":
     * upcoming visits (scheduled or looking for a pro, today or later in the property's zone)
     * by date, then every other visit, newest first. Both by id within a day.
     */
    public function handle(User $user, ?VisitCursor $after = null): VisitPage
    {
        $size = config()->integer('patchwell.page_size');
        $column = $user->isPro() ? 'pro_id' : 'customer_id';
        // One instant for the whole list: midnight can pass while it is answered (#105).
        $now = CarbonImmutable::now();
        $this->expireLate($column, $user, $now);
        $upcoming = $this->upcoming($column, $user, $now);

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
     * A late proposal never looks open (#18): while the expiry switch is on, each of this user's
     * late proposals is expired first, each in a transaction of its own, so a released pro's
     * visit leaves the list. A failure is reported and the list still answers.
     */
    private function expireLate(string $column, User $user, CarbonImmutable $now): void
    {
        if (! config()->boolean('patchwell.flags.proposal_expiry')) {
            return;
        }

        $late = RescheduleProposal::query()
            ->whereIn('visit_id', Visit::query()->where($column, $user->id)->select('id'))
            ->lateAt($now)
            ->lazyById();

        foreach ($late as $proposal) {
            try {
                $this->expire->handle($proposal);
            } catch (Throwable $e) {
                report($e);
            }
        }
    }

    /**
     * Upcoming, in portable SQL. A date from `$everywhere` on is today or later in every zone, and
     * one before `$earliest` is over in all of them, so only the visits dated in between need
     * their property's zone (#105).
     *
     * @return callable(Builder<Visit>): void
     */
    private function upcoming(string $column, User $user, CarbonImmutable $now): callable
    {
        $earliest = $now->setTimezone('-12:00')->toDateString();
        $everywhere = $now->setTimezone('+14:00')->toDateString();
        $near = Property::query()
            ->whereIn('id', Visit::query()
                ->where($column, $user->id)
                ->where('scheduled_date', '>=', $earliest)
                ->where('scheduled_date', '<', $everywhere)
                ->select('property_id'))
            ->pluck('timezone', 'id')
            ->groupBy(fn (string $zone) => $zone, preserveKeys: true);

        return function (Builder $query) use ($near, $earliest, $everywhere, $now) {
            $query->whereIn('status', [VisitStatus::Scheduled, VisitStatus::NeedsPro])
                ->where('scheduled_date', '>=', $earliest)
                ->where(function (Builder $query) use ($near, $everywhere, $now) {
                    $query->where('scheduled_date', '>=', $everywhere);
                    foreach ($near as $zone => $properties) {
                        $query->orWhere(fn (Builder $query) => $query
                            ->whereIn('property_id', $properties->keys())
                            ->where('scheduled_date', '>=', $now->setTimezone($zone)->toDateString()));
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
