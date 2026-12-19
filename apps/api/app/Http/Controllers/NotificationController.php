<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ListNotifications;
use App\Http\Requests\ListNotificationsRequest;
use App\Http\Resources\NotificationResource;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

// Only the signed-in user's own notices exist here, so there is nothing else to authorize.
final class NotificationController extends Controller
{
    public function index(ListNotificationsRequest $request, #[CurrentUser] User $user, ListNotifications $list): AnonymousResourceCollection
    {
        $page = $list->handle($user, $request->cursor());

        return NotificationResource::collection($page->notices)
            ->additional(['meta' => ['next_cursor' => $page->next?->encode()]]);
    }
}
