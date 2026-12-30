<?php

declare(strict_types=1);

namespace App\Http;

use Illuminate\Http\JsonResponse;

/**
 * Builds error responses as application/problem+json (RFC 9457) with a stable `code`.
 * The codes are the ones in docs/system-design.md, section 7, "Errors".
 */
final class Problem
{
    private const TITLES = [
        'idempotency_key_required' => 'The Idempotency-Key header is required.',
        'idempotency_key_reused' => 'This Idempotency-Key was already used for a different request.',
        'unauthenticated' => 'Sign in to continue.',
        'wrong_role' => 'This is not available to you.',
        'not_found' => 'Not found.',
        'method_not_allowed' => 'This method is not allowed here.',
        'visit_not_movable' => 'This visit can no longer be changed.',
        'visit_changed' => 'This visit changed while you were saving, so nothing moved.',
        'proposal_closed' => 'These dates are closed, so nothing moved.',
        'proposal_already_open' => 'This visit already has dates waiting for an answer.',
        'proposal_limit_reached' => 'You already offered dates twice for this visit.',
        'option_unavailable' => 'That day is not available.',
        'approval_required' => 'This day is outside the customer’s window, so it needs their answer.',
        'draft_closed' => 'This change is closed, so nothing moved.',
        'assistant_unavailable' => 'The assistant can’t answer right now. Nothing has changed.',
        'validation_failed' => 'Some of the data is not valid.',
        'rate_limited' => 'Too many requests. Try again in a minute.',
        'bad_request' => 'This request cannot be handled.',
        'server_error' => 'Something went wrong on our side.',
    ];

    /**
     * @param  array<string, mixed>  $extra  Members added to the body, such as `errors` or `visit`.
     * @param  array<string, string>  $headers
     */
    public static function response(int $status, string $code, array $extra = [], array $headers = []): JsonResponse
    {
        $body = [
            'type' => 'urn:patchwell:problem:'.$code,
            'title' => self::TITLES[$code] ?? $code,
            'status' => $status,
            'code' => $code,
        ] + $extra;

        // The name of a field comes from the request, so it may not be UTF-8 (#104).
        return new JsonResponse($body, $status, ['Content-Type' => 'application/problem+json'] + $headers, JSON_INVALID_UTF8_SUBSTITUTE);
    }
}
