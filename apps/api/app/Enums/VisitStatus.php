<?php

declare(strict_types=1);

namespace App\Enums;

enum VisitStatus: string
{
    case Scheduled = 'scheduled';
    case NeedsPro = 'needs_pro';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    public function isFinal(): bool
    {
        return $this === self::Completed || $this === self::Cancelled;
    }
}
