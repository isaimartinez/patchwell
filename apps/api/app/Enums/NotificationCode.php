<?php

declare(strict_types=1);

namespace App\Enums;

// What a stored notice is about (#17). The first three go to the customer, the last two to the pro.
enum NotificationCode: string
{
    case DatesOffered = 'dates_offered';
    case MovedByPro = 'moved_by_pro';
    case ProKeptDate = 'pro_kept_date';
    case CustomerPicked = 'customer_picked';
    case CustomerDeclined = 'customer_declined';
}
