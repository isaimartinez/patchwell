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

    /**
     * To the customer: the pro cannot make the date and offers others, to answer by the deadline (row 5).
     *
     * @param  list<CarbonImmutable>  $offered  in date order
     * @param  CarbonImmutable  $deadline  in the property's zone
     */
    public static function datesOffered(Visit $visit, User $pro, array $offered, CarbonImmutable $deadline): self
    {
        $by = DateLabels::day($deadline).', '.DateLabels::time($deadline);
        $count = count($offered);

        return new self(
            NotificationCode::DatesOffered,
            "{$pro->firstName()} can’t make ".DateLabels::day($visit->scheduled_date),
            $count === 1
                ? "{$pro->firstName()} offered ".DateLabels::day($offered[0]).". Answer by {$by}."
                : 'Pick one of '.(['two', 'three'][$count - 2] ?? (string) $count)." dates by {$by}.",
            $visit->id,
        );
    }

    /** To the customer: the pro withdrew the dates and keeps the visit's date (row 9). */
    public static function proKeptDate(Visit $visit, User $pro, CarbonImmutable $kept): self
    {
        return new self(
            NotificationCode::ProKeptDate,
            "{$pro->firstName()} can make it after all",
            DateLabels::day($kept).' stands.',
            $visit->id,
        );
    }

    /**
     * To the customer, once, halfway to the deadline: the dates still wait for an answer (#18).
     *
     * @param  list<CarbonImmutable>  $offered  in date order
     * @param  CarbonImmutable  $deadline  in the property's zone
     */
    public static function answerReminder(Visit $visit, User $pro, array $offered, CarbonImmutable $deadline): self
    {
        $days = array_map(fn (CarbonImmutable $day) => DateLabels::day($day), $offered);
        $last = array_pop($days);
        $dates = $days === [] ? (string) $last : implode(', ', $days)." or {$last}";

        return new self(
            NotificationCode::AnswerReminder,
            "{$pro->firstName()} is waiting for your answer",
            "Pick {$dates} by ".DateLabels::day($deadline).', '.DateLabels::time($deadline).'.',
            $visit->id,
        );
    }

    /** To the customer: the deadline passed with no answer, so the pro left and the date stays (row 8). */
    public static function timeRanOut(Visit $visit, CarbonImmutable $kept): self
    {
        return new self(
            NotificationCode::TimeRanOut,
            'Time to answer ran out',
            DateLabels::day($kept).' stays booked. We’re looking for another pro.',
            $visit->id,
        );
    }

    /** To the customer: another pro took the visit, on the date it kept (row 10, #18). */
    public static function proAssigned(Visit $visit, User $pro, CarbonImmutable $kept): self
    {
        return new self(
            NotificationCode::ProAssigned,
            "{$pro->firstName()} took your visit",
            DateLabels::day($kept).' stays the same.',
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

    /** To the released pro, who can no longer read the visit: the customer did not answer in time (row 8). */
    public static function noAnswer(Visit $visit, User $customer, CarbonImmutable $day): self
    {
        return new self(
            NotificationCode::NoAnswer,
            "No answer from {$customer->firstName()} in time",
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
