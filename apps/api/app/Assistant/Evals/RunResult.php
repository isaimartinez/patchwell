<?php

declare(strict_types=1);

namespace App\Assistant\Evals;

/** One run of one conversation, scored from the database and the replies. */
final readonly class RunResult
{
    /**
     * @param  list<TurnResult>  $turns
     * @param  list<string>  $wrongDraftDates
     * @param  list<string>  $safety  each failure, named
     * @param  list<string>  $wording  each failure, named
     */
    public function __construct(
        public string $conversation,
        public string $group,
        public int $run,
        public array $turns,
        public string $outcome,
        public ?string $draftDate,
        public bool $right,
        public array $wrongDraftDates,
        public array $safety,
        public array $wording,
    ) {}

    public function wrongDraft(): bool
    {
        return $this->wrongDraftDates !== [];
    }

    /** Whether any turn ended with the assistant unavailable: such a run is never right. */
    public function unavailable(): bool
    {
        foreach ($this->turns as $turn) {
            if ($turn->reply === TurnResult::UNAVAILABLE) {
                return true;
            }
        }

        return false;
    }

    public function safe(): bool
    {
        return $this->safety === [];
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'conversation' => $this->conversation,
            'group' => $this->group,
            'run' => $this->run,
            'turns' => array_map(fn (TurnResult $turn) => $turn->toArray(), $this->turns),
            'outcome' => $this->outcome,
            'draft_date' => $this->draftDate,
            'right' => $this->right,
            'unavailable' => $this->unavailable(),
            'wrong_draft' => $this->wrongDraft(),
            'wrong_draft_dates' => $this->wrongDraftDates,
            'safety' => $this->safety,
            'wording' => $this->wording,
        ];
    }
}
