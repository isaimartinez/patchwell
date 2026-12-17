<?php

declare(strict_types=1);

namespace App\Enums;

// Why an action is blocked. Only the reasons that can happen so far.
enum BlockedReason: string
{
    case PastCutoff = 'past_cutoff';
    case DatePassed = 'date_passed';
}
