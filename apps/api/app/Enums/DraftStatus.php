<?php

declare(strict_types=1);

namespace App\Enums;

// Design, section 4, "Draft made by the assistant". Only `pending` can change, and only once.
enum DraftStatus: string
{
    case Pending = 'pending';
    case Confirmed = 'confirmed';
    case Discarded = 'discarded';
    case Expired = 'expired';
}
