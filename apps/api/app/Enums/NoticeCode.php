<?php

declare(strict_types=1);

namespace App\Enums;

// What the visit screen says about a visit that will not happen as scheduled, or that waits for
// the customer's answer.
enum NoticeCode: string
{
    case DatePassed = 'date_passed';
    case Completed = 'completed';
    case Cancelled = 'cancelled';
    case AnswerNeeded = 'answer_needed';
    case LookingForPro = 'looking_for_pro';
    // Row 9: the pro withdrew the dates and the visit stands on its date (#17).
    case ProKeptDate = 'pro_kept_date';
    // Row 10: another pro took the visit on the date it kept (#18).
    case ProAssigned = 'pro_assigned';
}
