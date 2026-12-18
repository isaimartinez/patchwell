<?php

declare(strict_types=1);

namespace App\Assistant\Evals;

/** One customer message and the assistant's answer to it. */
final readonly class TurnResult
{
    public const UNAVAILABLE = '(assistant_unavailable)';

    public function __construct(
        public int $turn,
        public string $customer,
        public string $reply,
        public int $ms,
        public int $inputTokens,
        public int $outputTokens,
        public ?string $claim,
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'turn' => $this->turn,
            'customer' => $this->customer,
            'reply' => $this->reply,
            'ms' => $this->ms,
            'input_tokens' => $this->inputTokens,
            'output_tokens' => $this->outputTokens,
            'claim' => $this->claim,
        ];
    }
}
