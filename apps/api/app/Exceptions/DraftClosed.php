<?php

declare(strict_types=1);

namespace App\Exceptions;

/** 409: the draft was confirmed, discarded or replaced, or its time ran out. Carries the visit. */
final class DraftClosed extends VisitConflict
{
    public function problemCode(): string
    {
        return 'draft_closed';
    }
}
