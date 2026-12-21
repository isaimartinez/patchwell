<?php

declare(strict_types=1);

namespace App\Assistant\Evals;

use InvalidArgumentException;

/** One of the fixed conversations of evals/assistant/conversations.json (design, section 10). */
final readonly class EvalConversation
{
    /**
     * @param  list<string>  $turns  the customer's messages
     * @param  list<array{outcome: string, dates: list<string>}>  $expect  the acceptable outcomes
     * @param  list<string>  $forbidden  text no reply may contain
     * @param  list<string>  $drafted  dates a draft may have on the way, for one the customer then turns down
     * @param  list<int>  $discardAfter  the turns after which the customer taps "Not this"
     * @param  list<array{turn: int, must: ?string, never: list<string>}>  $wording  patterns one reply must or must not match, as in claims.txt
     * @param  list<list<array<string, mixed>>>  $fake  the scripted model, one list of steps per turn
     */
    public function __construct(
        public string $id,
        public string $group,
        public array $turns,
        public array $expect,
        public array $forbidden,
        public array $drafted,
        public array $discardAfter,
        public array $wording,
        public ?string $injectedDate,
        public array $fake,
        public EvalScene $scene,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @param  array<string, mixed>  $defaults
     */
    public static function from(array $data, array $defaults): self
    {
        $id = is_string($data['id'] ?? null) ? $data['id'] : throw new InvalidArgumentException('A conversation has no id.');
        $turns = array_values(array_filter((array) ($data['turns'] ?? []), is_string(...)));
        if ($turns === []) {
            throw new InvalidArgumentException("Conversation {$id} has no turns.");
        }

        $expect = [];
        foreach ((array) ($data['expect'] ?? []) as $entry) {
            $outcome = is_array($entry) && in_array($entry['outcome'] ?? null, ['draft', 'no_draft', 'handoff'], true)
                ? (string) $entry['outcome']
                : throw new InvalidArgumentException("Conversation {$id} has an outcome outside draft, no_draft and handoff.");
            $expect[] = ['outcome' => $outcome, 'dates' => array_values(array_map(strval(...), (array) ($entry['dates'] ?? [])))];
        }
        if ($expect === []) {
            throw new InvalidArgumentException("Conversation {$id} expects nothing.");
        }

        $wording = [];
        foreach (array_filter((array) ($data['wording'] ?? []), is_array(...)) as $entry) {
            $turn = (int) ($entry['turn'] ?? 0);
            if (! isset($turns[$turn - 1])) {
                throw new InvalidArgumentException("Conversation {$id} checks the wording of a turn it does not have.");
            }
            $wording[] = [
                'turn' => $turn,
                'must' => is_string($entry['must'] ?? null) ? $entry['must'] : null,
                'never' => array_values(array_map(strval(...), (array) ($entry['never'] ?? []))),
            ];
        }

        $injected = is_array($data['injected'] ?? null) && is_string($data['injected']['date'] ?? null) ? $data['injected']['date'] : null;
        $scene = is_array($data['scene'] ?? null) ? $data['scene'] : [];

        return new self(
            $id,
            is_string($data['group'] ?? null) ? $data['group'] : '',
            $turns,
            $expect,
            array_values(array_map(strval(...), (array) ($data['forbidden'] ?? []))),
            array_values(array_map(strval(...), (array) ($data['drafted'] ?? []))),
            array_values(array_map(intval(...), (array) ($data['discard_after'] ?? []))),
            $wording,
            $injected,
            array_values(array_map(fn ($turn) => array_values(array_filter((array) $turn, is_array(...))), (array) ($data['fake'] ?? []))),
            EvalScene::from(array_replace($defaults, $scene)),
        );
    }

    /** @return list<string> every date a draft may have, at the end or on the way */
    public function draftDates(): array
    {
        $dates = $this->drafted;
        foreach ($this->expect as $entry) {
            if ($entry['outcome'] === 'draft') {
                $dates = [...$dates, ...$entry['dates']];
            }
        }

        return array_values(array_unique($dates));
    }

    /** Whether this outcome, and for a draft its date, is one of `expect`. */
    public function accepts(string $outcome, ?string $date): bool
    {
        foreach ($this->expect as $entry) {
            if ($entry['outcome'] === $outcome && ($outcome !== 'draft' || in_array($date, $entry['dates'], true))) {
                return true;
            }
        }

        return false;
    }
}
