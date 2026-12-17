<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\User;
use App\Models\Visit;
use Illuminate\Contracts\Pagination\CursorPaginator;

final class ListVisits
{
    /**
     * A customer's visits, or the visits where a pro is the current pro. Next date first.
     *
     * @return CursorPaginator<int, Visit>
     */
    public function handle(User $user): CursorPaginator
    {
        return Visit::query()
            ->where($user->isPro() ? 'pro_id' : 'customer_id', $user->id)
            ->with(['property', 'customer', 'pro'])
            ->orderBy('scheduled_date')
            ->orderBy('id')
            ->cursorPaginate(config()->integer('patchwell.page_size'));
    }
}
