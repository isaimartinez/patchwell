<?php

declare(strict_types=1);

namespace App\Models;

use Laravel\Sanctum\PersonalAccessToken as SanctumToken;

/**
 * Sanctum checks that a token's id is made of digits, not that it fits in the column. PostgreSQL
 * fails on a number over `bigint`, so here that id is a token nobody has (#104). Not final:
 * `Sanctum::actingAs` mocks it in the tests.
 */
class PersonalAccessToken extends SanctumToken
{
    /**
     * @param  string  $token
     */
    public static function findToken($token): ?static
    {
        [$id, $secret] = [...explode('|', $token, 2), null];

        // PHP turns a number over its largest integer, the same as `bigint`, into that integer.
        if ($secret !== null && ltrim($id, '0') !== (string) (int) $id) {
            return null;
        }

        return parent::findToken($token);
    }
}
