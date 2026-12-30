<?php

declare(strict_types=1);

namespace App\Visits;

/**
 * Where a page of visits ends: the part of the list (upcoming or the rest), and the date and id
 * of the last visit. The date is a plain Y-m-d string, as the column holds it. Opaque to the app.
 */
final readonly class VisitCursor
{
    public const UPCOMING = 'upcoming';

    public const REST = 'rest';

    public function __construct(
        public string $part,
        public string $date,
        public string $id,
    ) {}

    public function encode(): string
    {
        return rtrim(strtr(base64_encode((string) json_encode(['p' => $this->part, 'd' => $this->date, 'i' => $this->id])), '+/', '-_'), '=');
    }

    public static function decode(string $cursor): ?self
    {
        $json = base64_decode(strtr($cursor, '-_', '+/'), true);
        $data = $json === false ? null : json_decode($json, true);

        if (! is_array($data)
            || ! in_array($data['p'] ?? null, [self::UPCOMING, self::REST], true)
            || ! is_string($data['d'] ?? null) || preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $data['d'], $date) !== 1
            // PostgreSQL fails on a date that is not on the calendar (#104).
            || ! checkdate((int) $date[2], (int) $date[3], (int) $date[1])
            || ! is_string($data['i'] ?? null) || preg_match('/^[0-9a-z]{26}$/iD', $data['i']) !== 1) {
            return null;
        }

        return new self($data['p'], $data['d'], $data['i']);
    }
}
