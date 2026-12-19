<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Enums\NotificationCode;
use App\Enums\RescheduleReason;
use App\Models\User;
use App\Models\Visit;
use App\Visits\DateLabels;
use Carbon\CarbonImmutable;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;

/**
 * Tells one side what the other did to a visit (design, sections 5 and 8). Push, SMS and email
 * are simulated: the notice is stored for `GET /notifications` and written to the log. Sent from
 * inside the change's transaction and queued only after it commits, so a change that rolls back
 * tells nobody. The words are written when the notice is made, so a later change to the visit
 * does not rewrite what was said.
 */
final class VisitNotice extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public readonly NotificationCode $code,
        public readonly string $title,
        public readonly string $body,
        public readonly string $visitId,
    ) {
        $this->afterCommit();
        // A UUIDv7 grows with the time it was made, so notices written in the same second (a
        // worker draining its queue) still list newest first by id. Laravel only fills in a
        // random one when none is set.
        $this->id = Str::uuid7()->toString();
    }

    /** To the customer: the pro moved the visit inside the window (row 3). */
    public static function movedByPro(Visit $visit, User $pro, CarbonImmutable $to, RescheduleReason $reason, ?string $note): self
    {
        return new self(
            NotificationCode::MovedByPro,
            "{$pro->firstName()} moved your visit to ".DateLabels::day($to),
            'It’s still inside your window. '.$reason->label().($note === null ? '.' : ": “{$note}”"),
            $visit->id,
        );
    }

    /** To the pro: the customer picked one of the offered dates (row 6). */
    public static function customerPicked(Visit $visit, User $customer, CarbonImmutable $picked, CarbonImmutable $missed): self
    {
        return new self(
            NotificationCode::CustomerPicked,
            "{$customer->firstName()} picked ".DateLabels::day($picked),
            DateLabels::day($missed).' is off your list.',
            $visit->id,
        );
    }

    /** To the released pro, who can no longer read the visit (row 7). */
    public static function customerDeclined(Visit $visit, User $customer, CarbonImmutable $day): self
    {
        return new self(
            NotificationCode::CustomerDeclined,
            "{$customer->firstName()} chose another pro",
            DateLabels::day($day).'’s visit left your list, and the day is free again.',
            $visit->id,
        );
    }

    /** @return list<string|class-string> */
    public function via(object $notifiable): array
    {
        return ['database', LogChannel::class];
    }

    /** @return array{code: string, title: string, body: string, visit_id: string} */
    public function toDatabase(object $notifiable): array
    {
        return [
            'code' => $this->code->value,
            'title' => $this->title,
            'body' => $this->body,
            'visit_id' => $this->visitId,
        ];
    }
}
