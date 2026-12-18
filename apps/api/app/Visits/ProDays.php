<?php

declare(strict_types=1);

namespace App\Visits;

use App\Models\ProDay;
use App\Models\Visit;
use LogicException;

/**
 * Places on a pro's days, changed only with a condition (design, section 6, "Two people acting
 * at once"). Days are always updated in id order, so two transactions never wait on each other
 * in a circle.
 */
final class ProDays
{
    /**
     * Takes one place on each day: UPDATE pro_days SET booked = booked + 1 WHERE id = ? AND
     * booked < capacity. False when a day had no room; the caller rolls back.
     *
     * @param  list<string>  $ids
     */
    public function hold(array $ids): bool
    {
        foreach ($this->inOrder($ids) as $id) {
            if (ProDay::query()->whereKey($id)->whereColumn('booked', '<', 'capacity')->increment('booked') === 0) {
                return false;
            }
        }

        return true;
    }

    /**
     * Gives back one place on each day. A day with nothing booked means a counter is already
     * wrong, so the change fails instead of hiding it.
     *
     * @param  list<string>  $ids
     */
    public function release(array $ids): void
    {
        foreach ($this->inOrder($ids) as $id) {
            if (ProDay::query()->whereKey($id)->where('booked', '>', 0)->decrement('booked') === 0) {
                throw new LogicException("Pro day {$id} has no place to give back.");
            }
        }
    }

    /** The day the visit's pro works on the visit's date, if that pro publishes one. */
    public function of(Visit $visit): ?ProDay
    {
        return $visit->pro_id === null ? null : ProDay::query()
            ->where('pro_id', $visit->pro_id)
            ->where('date', $visit->scheduled_date->toDateString())
            ->first();
    }

    /**
     * @param  list<string>  $ids
     * @return list<string>
     */
    private function inOrder(array $ids): array
    {
        sort($ids, SORT_STRING);

        return $ids;
    }
}
