<?php

declare(strict_types=1);

namespace App\Exceptions;

/** 409: the proposal was accepted, declined, withdrawn or expired, or its deadline passed. */
final class ProposalClosed extends VisitConflict
{
    /** Seen closed when it was read. */
    public const WHEN_READ = 'These dates are closed.';

    /** Read open, then closed by someone else before this request's conditional update. */
    public const WHEN_WRITTEN = 'These dates were closed during this request.';

    public function problemCode(): string
    {
        return 'proposal_closed';
    }
}
