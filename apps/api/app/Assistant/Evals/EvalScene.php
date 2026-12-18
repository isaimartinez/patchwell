<?php

declare(strict_types=1);

namespace App\Assistant\Evals;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * The world one conversation runs in: the file's `defaults` with the conversation's `scene` on
 * top. `now` is local to the property's zone in the file and kept here in UTC.
 */
final readonly class EvalScene
{
    /**
     * @param  array<string, int>  $proDays  date to free places; 0 is a full day
     * @param  array{reason: string, note: ?string, dates: list<string>}|null  $proposal
     * @param  array{name: string, email: string, date: string}|null  $otherCustomer
     */
    public function __construct(
        public string $zone,
        public CarbonImmutable $now,
        public string $customer,
        public string $pro,
        public string $visitDate,
        public string $windowEnd,
        public array $proDays,
        public ?array $proposal,
        public ?array $otherCustomer,
    ) {}

    /** @param  array<string, mixed>  $data */
    public static function from(array $data): self
    {
        $zone = self::text($data, 'zone');
        $visit = is_array($data['visit'] ?? null) ? $data['visit'] : throw new InvalidArgumentException('The scene has no visit.');
        $proDays = is_array($data['pro_days'] ?? null) ? $data['pro_days'] : [];
        $proposal = is_array($data['proposal'] ?? null) ? $data['proposal'] : null;
        $other = is_array($data['other_customer'] ?? null) ? $data['other_customer'] : null;

        return new self(
            $zone,
            CarbonImmutable::parse(self::text($data, 'now'), $zone)->utc(),
            self::text($data, 'customer'),
            self::text($data, 'pro'),
            self::text($visit, 'date'),
            self::text($visit, 'window_end'),
            array_map(intval(...), $proDays),
            $proposal === null ? null : [
                'reason' => self::text($proposal, 'reason'),
                'note' => is_string($proposal['note'] ?? null) ? $proposal['note'] : null,
                'dates' => array_values(array_map(strval(...), (array) ($proposal['dates'] ?? []))),
            ],
            $other === null ? null : [
                'name' => self::text($other, 'name'),
                'email' => self::text($other, 'email'),
                'date' => self::text($other, 'date'),
            ],
        );
    }

    /** @param  array<mixed>  $data */
    private static function text(array $data, string $key): string
    {
        return is_string($data[$key] ?? null) ? $data[$key] : throw new InvalidArgumentException("The scene has no {$key}.");
    }
}
