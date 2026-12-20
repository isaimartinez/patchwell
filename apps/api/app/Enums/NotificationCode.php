<?php

declare(strict_types=1);

namespace App\Enums;

// What a stored notice is about (#17, #18). The first six go to the customer, the last three to the pro.
enum NotificationCode: string
{
    case DatesOffered = 'dates_offered';
    case MovedByPro = 'moved_by_pro';
    case ProKeptDate = 'pro_kept_date';
    case AnswerReminder = 'answer_reminder';
    case TimeRanOut = 'time_ran_out';
    case ProAssigned = 'pro_assigned';
    case CustomerPicked = 'customer_picked';
    case CustomerDeclined = 'customer_declined';
    case NoAnswer = 'no_answer';
}
