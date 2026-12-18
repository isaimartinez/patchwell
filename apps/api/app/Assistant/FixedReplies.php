<?php

declare(strict_types=1);

namespace App\Assistant;

/**
 * What the assistant says when the model gave no usable text but the run already saved something
 * (design, section 9, "Empty or failed runs"). With nothing saved the answer is a 503 instead.
 */
final class FixedReplies
{
    public const DRAFT = 'I prepared the change below. Nothing has changed yet.';

    public const HANDOFF = 'I asked a person to read this chat. You won’t have to repeat it.';
}
