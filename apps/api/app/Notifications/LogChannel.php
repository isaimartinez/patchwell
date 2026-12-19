<?php

declare(strict_types=1);

namespace App\Notifications;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;

/**
 * Where push, SMS and email would go: one line in the log per notice (design, section 5). Only
 * codes and ids, never the title or body, which hold names and the pro's free-text note.
 */
final class LogChannel
{
    public function send(object $notifiable, Notification $notification): void
    {
        if (! $notification instanceof VisitNotice) {
            return;
        }

        Log::info('Notice sent', [
            'notice_id' => $notification->id,
            'code' => $notification->code->value,
            'user_id' => $notifiable instanceof Model ? $notifiable->getKey() : null,
            'visit_id' => $notification->visitId,
        ]);
    }
}
