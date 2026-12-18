<?php

declare(strict_types=1);

namespace App\Enums;

// What the visit screen says about a visit that will not happen as scheduled.
enum NoticeCode: string
{
    case DatePassed = 'date_passed';
    case Completed = 'completed';
    case Cancelled = 'cancelled';
}
