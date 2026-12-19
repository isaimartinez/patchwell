<?php

declare(strict_types=1);

namespace App\Notifications;

/**
 * Where a page of notices ends: the time and id of the last one, newest first. The time is a plain
 * `Y-m-d H:i:s` string in UTC, as the column holds it. Opaque to the app, like VisitCursor.
 */
final readonly class NotificationCursor
{
    public function __construct(
        public string $createdAt,
        public string $id,
    ) {}

    public function encode(): string
    {
        return rtrim(strtr(base64_encode((string) json_encode(['c' => $this->createdAt, 'i' => $this->id])), '+/', '-_'), '=');
    }

    public static function decode(string $cursor): ?self
    {
        $json = base64_decode(strtr($cursor, '-_', '+/'), true);
        $data = $json === false ? null : json_decode($json, true);

        if (! is_array($data)
            || ! is_string($data['c'] ?? null) || preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $data['c']) !== 1
            || ! is_string($data['i'] ?? null) || preg_match('/^[0-9a-f-]{36}$/i', $data['i']) !== 1) {
            return null;
        }

        return new self($data['c'], $data['i']);
    }
}
