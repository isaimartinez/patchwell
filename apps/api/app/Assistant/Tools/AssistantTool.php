<?php

declare(strict_types=1);

namespace App\Assistant\Tools;

use App\Assistant\AssistantRun;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\JsonSchema\Types\Type;

/**
 * A tool the assistant can call, as a plain class (design, section 9, rule 8). It reads the visit
 * and the customer from the run, never from its input. `ModelTool` connects it to the model.
 */
interface AssistantTool
{
    /** The name the model calls it by. */
    public function name(): string;

    public function description(): string;

    /** @return array<string, Type> Never a user or visit id. */
    public function schema(JsonSchema $schema): array;

    /**
     * @param  array<string, mixed>  $input  as the model sent it, unchecked
     * @return array<string, mixed> data for the model, or a `ToolError` result
     */
    public function call(AssistantRun $run, array $input): array;
}
