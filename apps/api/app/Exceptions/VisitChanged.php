<?php

declare(strict_types=1);

namespace App\Exceptions;

/** 409: the visit's version changed during this request (design, section 6). */
final class VisitChanged extends VisitConflict
{
    public function problemCode(): string
    {
        return 'visit_changed';
    }
}
