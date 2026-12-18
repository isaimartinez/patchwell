<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ConfirmChangeDraft;
use App\Actions\DiscardChangeDraft;
use App\Http\Resources\ChangeDraftResource;
use App\Http\Resources\VisitResource;
use App\Models\ChangeDraft;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;

// The customer's answer to a draft. Authorized by the routes, before the idempotency check.
final class ChangeDraftController extends Controller
{
    public function confirm(ChangeDraft $draft, #[CurrentUser] User $user, ConfirmChangeDraft $confirm): VisitResource
    {
        return new VisitResource($confirm->handle($draft, $user));
    }

    public function discard(ChangeDraft $draft, #[CurrentUser] User $user, DiscardChangeDraft $discard): ChangeDraftResource
    {
        return new ChangeDraftResource($discard->handle($draft, $user));
    }
}
