<?php

declare(strict_types=1);

namespace App\Actions;

use App\Http\Resources\VisitResource;
use App\Models\Visit;

final class ShowVisit
{
    /** The visit with what its resource needs. */
    public function handle(Visit $visit): Visit
    {
        return $visit->load(VisitResource::WITH);
    }
}
