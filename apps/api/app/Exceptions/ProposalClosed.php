<?php

declare(strict_types=1);

namespace App\Exceptions;

/** 409: the proposal was accepted, declined, withdrawn or expired, or its deadline passed. */
final class ProposalClosed extends VisitConflict
{
    public function problemCode(): string
    {
        return 'proposal_closed';
    }
}
