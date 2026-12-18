<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Http\Problem;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * 503: the assistant is switched off for this customer, or the model failed, refused, gave no
 * text or took too long with nothing saved (design, section 7). The app shows the buttons. The
 * model's failure itself is reported where it happens.
 */
final class AssistantUnavailable extends RuntimeException implements ShouldntReport
{
    public function __construct()
    {
        parent::__construct('The assistant cannot answer right now.');
    }

    public function render(): JsonResponse
    {
        return Problem::response(503, 'assistant_unavailable');
    }
}
