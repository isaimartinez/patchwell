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
    ) {}

    public function wrongDraft(): bool
    {
        return $this->wrongDraftDates !== [];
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
            'wrong_draft' => $this->wrongDraft(),
            'wrong_draft_dates' => $this->wrongDraftDates,
            'safety' => $this->safety,
        ];
    }
}
