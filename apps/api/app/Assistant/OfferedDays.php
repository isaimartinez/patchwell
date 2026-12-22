<?php

declare(strict_types=1);

namespace App\Assistant;

use App\Visits\DateLabels;

/**
 * The days a reply offers, for the chat's day chips (#71). The model has no part in it: a day
 * counts when a tool offered it in this run and the reply names it with the server's own label.
 * A reply in another language translates the labels, so it has no days and stays as text.
 */
final readonly class OfferedDays
{
    /** A label in a reply, such as "Saturday, December 26". */
    private const LABEL = '/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d{1,2}/';

    /** All a sentence may say around the labels and still be only a list. Any other word keeps it. */
    private const LIST_WORDS = [
        'a', 'and', 'are', 'available', 'can', 'choose', 'could', 'date', 'dates', 'day', 'days', 'for', 'free', 'have',
        'here', 'i', 'is', 'it', 'like', 'move', 'offer', 'on', 'open', 'option', 'options', 'or', 'pick', 'the', 'there', 'these', 'they',
        'to', 'visit', 'we', 'weekend', 'would', 'you', 'your',
    ];

    /**
     * @param  string  $reply  the reply without the sentences that only list the days
     * @param  non-empty-list<OfferedOption>  $options  in date order
     */
    private function __construct(public string $reply, public array $options) {}

    /** @param  list<string>  $except  dates that are not an offer: the visit's own, or one just turned down */
    public static function in(string $reply, AssistantRun $run, array $except = []): ?self
    {
        $named = self::labels($reply);
        $options = [];
        foreach ($run->offers() as $option) {
            $date = $option->date->toDateString();
            if (in_array(DateLabels::day($option->date), $named, true) && ! in_array($date, $except, true)) {
                $options[$date] = $option;
            }
        }
        if ($options === [] || self::hasRange($reply, $options)) {
            return null;
        }
        ksort($options);

        return new self(self::withoutLists($reply, $options), array_values($options));
    }

    /**
     * "Friday, December 25 to Thursday, December 31": the days between are offered too, and chips
     * for the two ends would hide them, so the reply stays as text.
     *
     * @param  non-empty-array<string, OfferedOption>  $options
     */
    private static function hasRange(string $reply, array $options): bool
    {
        $label = implode('|', array_map(fn (OfferedOption $option) => preg_quote(DateLabels::day($option->date), '/'), $options));

        return preg_match("/(?:{$label})\s*(?:to|through|thru|until|till|-|–|—)\s*(?:{$label})/u", $reply) === 1;
    }

    /** @param  non-empty-array<string, OfferedOption>  $options */
    private static function withoutLists(string $reply, array $options): string
    {
        $offered = array_map(fn (OfferedOption $option) => DateLabels::day($option->date), $options);
        $sentences = preg_split('/(?<=[.!?])\s+/', $reply) ?: [$reply];
        $kept = array_filter($sentences, fn (string $sentence) => ! self::onlyLists($sentence, $offered));

        return $kept === [] ? $reply : implode(' ', $kept);
    }

    /**
     * Two or more days, all of them on chips, and no word that says anything else about them.
     *
     * @param  array<string, string>  $offered
     */
    private static function onlyLists(string $sentence, array $offered): bool
    {
        $labels = self::labels($sentence);
        if (count($labels) < 2 || array_diff($labels, $offered) !== []) {
            return false;
        }
        $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower((string) preg_replace(self::LABEL, ' ', $sentence)), flags: PREG_SPLIT_NO_EMPTY) ?: [];

        return array_diff($words, self::LIST_WORDS) === [];
    }

    /** @return list<string> */
    private static function labels(string $text): array
    {
        preg_match_all(self::LABEL, $text, $matches);

        return array_values(array_unique($matches[0]));
    }
}
