<?php

use App\Assistant\AssistantRun;
use App\Assistant\OfferedDays;
use App\Assistant\OfferedOption;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Tests\TestCase;

uses(TestCase::class);

// The days a reply names, for the chat's day chips (#71). Only days a tool offered in this run
// count, and the short reply leaves out a sentence only when it says nothing but the list.

function offeredDays(string $reply, array $dates, array $except = []): ?OfferedDays
{
    $run = new AssistantRun(new Visit, new User, CarbonImmutable::parse('2026-12-17 18:00:00', 'UTC'));
    foreach ($dates as $date) {
        $run->offer("pd_{$date}", $date, null, $date);
    }

    return OfferedDays::in($reply, $run, $except);
}

function dayIds(?OfferedDays $days): ?array
{
    return $days === null ? null : array_map(fn (OfferedOption $option) => $option->optionId, $days->options);
}

const WEEKEND = ['2027-01-03', '2026-12-26', '2026-12-27', '2027-01-02'];

it('finds the offered days a reply names, in date order, and leaves out the sentence that only lists them', function () {
    $days = offeredDays('Your window is only Monday, December 28, so none of the weekend days are inside it. The weekend options are Saturday, December 26, Sunday, December 27, Saturday, January 2, and Sunday, January 3. Which one would you like?', [...WEEKEND, '2026-12-29']);

    expect(dayIds($days))->toBe(['pd_2026-12-26', 'pd_2026-12-27', 'pd_2027-01-02', 'pd_2027-01-03'])
        ->and($days->reply)->toBe('Your window is only Monday, December 28, so none of the weekend days are inside it. Which one would you like?');
});

it('keeps the whole reply when the list says something more, or there is nothing else', function (string $reply) {
    $days = offeredDays($reply, WEEKEND);

    expect($days->options)->not->toBeEmpty()->and($days->reply)->toBe($reply);
})->with([
    'outside the window' => ['Saturday, December 26 and Sunday, December 27 are open, but both are outside your window. Which one works?'],
    'one of them is not free' => ['Saturday, December 26 is free but not Sunday, December 27. Which one works?'],
    'a day that is not offered' => ['The options are Saturday, December 26 and Friday, January 8. Which one works?'],
    'one day only' => ['Saturday, December 26 is open. Does that work?'],
    'nothing but the list' => ['Would you like Saturday, December 26 or Sunday, December 27?'],
]);

it('names no day when the reply names none that was offered', function (string $reply, array $dates) {
    expect(offeredDays($reply, $dates))->toBeNull();
})->with([
    'no day' => ['Which day works better for you?', WEEKEND],
    'nothing offered in this run' => ['Saturday, December 26 is open.', []],
    'in Spanish' => ['Puede ser el sábado 26 de diciembre o el domingo 27 de diciembre.', WEEKEND],
    'a label inside a longer one' => ['Saturday, January 23 is too far away.', ['2027-01-02']],
    // The days between are open too, and chips for the two ends would hide them.
    'a range' => ['The open days are from Saturday, December 26 to Saturday, January 2. Which one would you like?', WEEKEND],
    'a range with a dash' => ['Open days: Saturday, December 26 – Saturday, January 2.', WEEKEND],
]);

it('takes a move from the visit’s own day for an offer, not a range', function () {
    $days = offeredDays('I can move it from Monday, December 28 to Saturday, December 26 or Sunday, December 27.', [...WEEKEND, '2026-12-28'], ['2026-12-28']);

    expect(dayIds($days))->toBe(['pd_2026-12-26', 'pd_2026-12-27']);
});

it('leaves out the days it is told to', function () {
    $days = offeredDays('You turned down Saturday, December 26. Sunday, December 27 is open.', WEEKEND, ['2026-12-26']);

    expect(dayIds($days))->toBe(['pd_2026-12-27'])
        ->and(offeredDays('You turned down Saturday, December 26.', WEEKEND, ['2026-12-26']))->toBeNull();
});
