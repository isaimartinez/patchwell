<?php

declare(strict_types=1);

namespace App\Exceptions;

/** 409: a pro tried to move a visit outside the customer's window without a proposal (rule 4). */
final class ApprovalRequired extends VisitConflict
{
    public function problemCode(): string
    {
        return 'approval_required';
    }
}
