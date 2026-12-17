<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ListVisits;
use App\Actions\ShowVisit;
use App\Http\Requests\ListVisitsRequest;
use App\Http\Resources\VisitResource;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

final class VisitController extends Controller
{
    public function index(ListVisitsRequest $request, #[CurrentUser] User $user, ListVisits $list): AnonymousResourceCollection
    {
        $page = $list->handle($user, $request->cursor());

        return VisitResource::collection($page->visits)
            ->additional(['meta' => ['next_cursor' => $page->next?->encode()]]);
    }

    public function show(Visit $visit, ShowVisit $show): VisitResource
    {
        Gate::authorize('view', $visit);

        return new VisitResource($show->handle($visit));
    }
}
