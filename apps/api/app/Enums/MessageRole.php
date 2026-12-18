<?php

declare(strict_types=1);

namespace App\Enums;

// Who wrote a message in the assistant's conversation.
enum MessageRole: string
{
    case Customer = 'customer';
    case Assistant = 'assistant';
}
