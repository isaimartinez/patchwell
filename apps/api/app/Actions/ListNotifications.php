<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\User;
use App\Notifications\NotificationCursor;
use App\Notifications\NotificationPage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Notifications\DatabaseNotification;

final class ListNotifications
{
    /**
     * The user's own notices, newest first, `page_size` at a time (#17). Notices made in the same
     * second are ordered by id, so a page never repeats or skips one. A released pro reads here
     * what happened to a visit they can no longer open (design, section 7, "Access").
     */
    public function handle(User $user, ?NotificationCursor $after = null): NotificationPage
    {
        $size = config()->integer('patchwell.page_size');

        $notices = $user->notifications()
            ->reorder()
            ->when($after, fn (Builder $query, NotificationCursor $after) => $query->where(fn (Builder $query) => $query
                ->where('created_at', '<', $after->createdAt)
                ->orWhere(fn (Builder $query) => $query->where('created_at', $after->createdAt)->where('id', '<', $after->id))))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit($size + 1)
            ->get()
            ->values()
            ->all();

        $more = count($notices) > $size;
        $notices = array_slice($notices, 0, $size);
        $last = end($notices);

        return new NotificationPage($notices, $more && $last instanceof DatabaseNotification
            ? new NotificationCursor($last->created_at->utc()->format('Y-m-d H:i:s'), $last->id)
            : null);
    }
}
