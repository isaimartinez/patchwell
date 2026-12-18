<?php

declare(strict_types=1);

namespace App\Assistant;

use App\Models\ChangeDraft;
use Laravel\Ai\Responses\Data\TextUsage;

/** The answer to one customer message. `usage` is the model's tokens, for the eval report; null when the run failed. */
final readonly class AssistantAnswer
{
    public function __construct(
        public string $reply,
        public ?ChangeDraft $draft,
        public bool $handedOff,
        public ?TextUsage $usage = null,
    ) {}
}
