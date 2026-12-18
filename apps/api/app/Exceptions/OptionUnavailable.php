<?php

declare(strict_types=1);

namespace App\Exceptions;

/** 409: the day filled up, or it is not one this visit can move to now (design, section 7). */
final class OptionUnavailable extends VisitConflict
{
    public function problemCode(): string
    {
        return 'option_unavailable';
    }
}
