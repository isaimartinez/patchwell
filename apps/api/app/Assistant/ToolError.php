<?php

declare(strict_types=1);

namespace App\Assistant;

/**
 * The only errors a tool returns to the model, each with the next step it is given (design,
 * section 9). Tools catch every exception and answer with one of these, never its message.
 */
enum ToolError: string
{
    case OptionNotOffered = 'option_not_offered';
    case OptionUnavailable = 'option_unavailable';
    case VisitNotMovable = 'visit_not_movable';
    case TemporaryProblem = 'temporary_problem';

    public function nextStep(): string
    {
        return match ($this) {
            self::OptionNotOffered => 'Call list_move_options and use one of those ids.',
            self::OptionUnavailable => 'The day filled up. List the options again.',
            self::VisitNotMovable => 'Explain that it cannot be changed here and offer a person.',
            self::TemporaryProblem => 'Apologize and offer the buttons.',
        };
    }

    /** @return array{error: string, next_step: string} */
    public function result(): array
    {
        return ['error' => $this->value, 'next_step' => $this->nextStep()];
    }
}
