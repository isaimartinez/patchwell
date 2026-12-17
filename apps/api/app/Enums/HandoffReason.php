<?php

declare(strict_types=1);

namespace App\Enums;

enum HandoffReason: string
{
    case AskedForPerson = 'asked_for_person';
    case CannotChangeHere = 'cannot_change_here';
    case NoDateFits = 'no_date_fits';
    case Complaint = 'complaint';
    case Other = 'other';
}
