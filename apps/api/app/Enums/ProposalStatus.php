<?php

declare(strict_types=1);

namespace App\Enums;

// Design, section 4, "Proposal". Only `pending` can change, and only once.
enum ProposalStatus: string
{
    case Pending = 'pending';
    case Accepted = 'accepted';
    case Declined = 'declined';
    case Expired = 'expired';
    case Withdrawn = 'withdrawn';
}
