<?php

declare(strict_types=1);

namespace App\Enums;

enum VisitStatus: string
{
    case Scheduled = 'scheduled';
    case NeedsPro = 'needs_pro';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    /** The status in words, as both sides read it. */
    public function label(): string
    {
        return match ($this) {
            self::Scheduled => 'Confirmed',
            self::NeedsPro => 'Looking for a pro',
            self::Completed => 'Completed',
            self::Cancelled => 'Cancelled',
        };
    }

    public function isFinal(): bool
    {
        return $this === self::Completed || $this === self::Cancelled;
    }
}
