<?php

declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/** Carries a failed response out of the idempotency transaction, so the transaction rolls back. */
final class FailedRequest extends RuntimeException
{
    public function __construct(public readonly Response $response)
    {
        parent::__construct('The request failed, so its idempotency key is not kept.');
    }
}
