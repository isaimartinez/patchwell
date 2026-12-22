<?php

declare(strict_types=1);

namespace App\Visits;

use Carbon\CarbonImmutable;

/** Labels written by the server, so the app never formats a date. English, as the product. */
final class DateLabels
{
    /** "Thursday, December 24". Visits have a day, not an arrival time. */
    public static function day(CarbonImmutable $date): string
    {
        return $date->format('l, F j');
    }

    /** "Thu 24", as a visit's row writes the day it left. */
    public static function short(CarbonImmutable $date): string
    {
        return $date->format('D j');
    }

    /**
     * The pieces of a day for the date chips: "Sat", "26", "December".
     *
     * @return array{weekday: string, day: string, month: string}
     */
    public static function parts(CarbonImmutable $date): array
    {
        return ['weekday' => $date->format('D'), 'day' => $date->format('j'), 'month' => $date->format('F')];
    }

    /** "Dec 24", "Dec 24 to 25" or "Dec 31 to Jan 2". */
    public static function window(CarbonImmutable $start, CarbonImmutable $end): string
    {
        return match (true) {
            $start->isSameDay($end) => $start->format('M j'),
            $start->isSameMonth($end) => $start->format('M j').' to '.$end->format('j'),
            default => $start->format('M j').' to '.$end->format('M j'),
        };
    }

    /** "10:00 am". Only for deadlines and cutoffs, never for a visit. */
    public static function time(CarbonImmutable $instant): string
    {
        return $instant->format('g:i a');
    }

    /** "two days" for 48 hours, "36 hours" when it is not whole days. */
    public static function duration(int $hours): string
    {
        $days = ['one day', 'two days', 'three days', 'four days', 'five days', 'six days', 'seven days'];

        return $hours % 24 === 0 && isset($days[$hours / 24 - 1]) ? $days[$hours / 24 - 1] : "{$hours} hours";
    }
}
