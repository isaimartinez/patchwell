<?php

declare(strict_types=1);

namespace App\Assistant;

use App\Models\AssistantMessage;
use App\Models\ChangeDraft;
use Illuminate\Support\Collection;

/** A visit's conversation as the customer sees it. */
final readonly class Conversation
{
    /** @param  Collection<int, AssistantMessage>  $messages  oldest first */
    public function __construct(
        public Collection $messages,
        public ?ChangeDraft $draft,
        public bool $handedOff,
    ) {}
}
