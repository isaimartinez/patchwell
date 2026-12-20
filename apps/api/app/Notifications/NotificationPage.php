<?php

declare(strict_types=1);

namespace App\Notifications;

use Illuminate\Notifications\DatabaseNotification;

final readonly class NotificationPage
{
    /** @param  list<DatabaseNotification>  $notices */
    public function __construct(
        public array $notices,
        public ?NotificationCursor $next,
    ) {}
}
