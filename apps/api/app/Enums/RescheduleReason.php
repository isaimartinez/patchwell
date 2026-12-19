<?php

declare(strict_types=1);

namespace App\Enums;

// Why a pro cannot make a date (rule 5). The labels are the ones in design section 7.
enum RescheduleReason: string
{
    case Weather = 'weather';
    case Equipment = 'equipment';
    case Health = 'health';
    case RunningBehind = 'running_behind';
    case NoAccess = 'no_access';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Weather => 'Bad weather',
            self::Equipment => 'Equipment problem',
            self::Health => 'Health',
            self::RunningBehind => 'Running behind',
            self::NoAccess => 'Can’t get in',
            self::Other => 'Other',
        };
    }

    /** Rule 5: the note is optional, except for "other". The one place that says so. */
    public function noteRequired(): bool
    {
        return $this === self::Other;
    }

    /**
     * The fixed list as the app shows it, in this order, so the app types no label and no rule (#17).
     *
     * @return list<array{code: string, label: string, note_required: bool}>
     */
    public static function options(): array
    {
        return array_map(fn (self $reason) => [
            'code' => $reason->value,
            'label' => $reason->label(),
            'note_required' => $reason->noteRequired(),
        ], self::cases());
    }
}
