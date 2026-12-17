<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ListVisits;
use App\Http\Resources\VisitResource;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

final class VisitController extends Controller
{
    public function index(#[CurrentUser] User $user, ListVisits $list): AnonymousResourceCollection
    {
        $page = $list->handle($user);

        return VisitResource::collection($page->items())
            ->additional(['meta' => ['next_cursor' => $page->nextCursor()?->encode()]]);
    }

    public function show(Visit $visit): VisitResource
    {
        Gate::authorize('view', $visit);

        return new VisitResource($visit->load(['property', 'customer', 'pro']));
    }
}
