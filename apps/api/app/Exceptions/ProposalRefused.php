<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Models\Visit;

/** 409: a proposal cannot be opened: one is open, the pro used two, or a day is not available. */
final class ProposalRefused extends VisitConflict
{
    public const ALREADY_OPEN = 'proposal_already_open';

    public const LIMIT_REACHED = 'proposal_limit_reached';

    public const OPTION_UNAVAILABLE = 'option_unavailable';

    public function __construct(Visit $visit, private readonly string $problem)
    {
        parent::__construct($visit, "The proposal was refused: {$problem}.");
    }

    public function problemCode(): string
    {
        return $this->problem;
    }
}
