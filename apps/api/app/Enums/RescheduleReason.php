<?php

declare(strict_types=1);

namespace App\Enums;

// Why a pro cannot make a date (rule 5). The labels are the ones in design section 7.
enum RescheduleReason: string
{
    case Weather = 'weather';
    case Equipment = 'equipment';
    case Health = 'health';
    case RunningBehind = 'running_behind';
    case NoAccess = 'no_access';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Weather => 'Bad weather',
            self::Equipment => 'Equipment problem',
            self::Health => 'Health',
            self::RunningBehind => 'Running behind',
            self::NoAccess => 'Can’t get in',
            self::Other => 'Other',
        };
    }
}
