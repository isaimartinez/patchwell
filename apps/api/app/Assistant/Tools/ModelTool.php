<?php

declare(strict_types=1);

namespace App\Assistant\Tools;

use App\Assistant\AssistantRun;
use App\Assistant\ToolError;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Throwable;

/**
 * The thin adapter between one of our tools and laravel/ai (design, section 9, rule 8). It holds
 * the two guards every tool shares: once the run's time is up nothing runs, and any exception
 * becomes `temporary_problem`, so the model never sees an error message (rule 6).
 */
final class ModelTool implements Tool
{
    public function __construct(
        private readonly AssistantTool $tool,
        private readonly AssistantRun $run,
    ) {}

    public function name(): string
    {
        return $this->tool->name();
    }

    public function description(): string
    {
        return $this->tool->description();
    }

    public function schema(JsonSchema $schema): array
    {
        return $this->tool->schema($schema);
    }

    public function handle(Request $request): string
    {
        if ($this->run->pastDeadline()) {
            return self::encode(ToolError::TemporaryProblem->result());
        }

        try {
            return self::encode($this->tool->call($this->run, $request->all()));
        } catch (Throwable $e) {
            report($e);

            return self::encode(ToolError::TemporaryProblem->result());
        }
    }

    /** @param  array<string, mixed>  $result */
    private static function encode(array $result): string
    {
        return json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
}
