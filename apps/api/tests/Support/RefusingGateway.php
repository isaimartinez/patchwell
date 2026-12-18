<?php

declare(strict_types=1);

namespace Tests\Support;

use Laravel\Ai\Contracts\Providers\TextProvider;
use Laravel\Ai\Gateway\FakeTextGateway;
use Laravel\Ai\Gateway\StepResponse;
use Laravel\Ai\Responses\Data\FinishReason;

/**
 * The library's fake model, except that every answer ends as a refusal, the way the Anthropic
 * gateway reports `stop_reason: refusal`. The fake has no way to script that on its own.
 */
final class RefusingGateway extends FakeTextGateway
{
    protected function toStepResponse(mixed $response, TextProvider $provider, string $model): StepResponse
    {
        $step = parent::toStepResponse($response, $provider, $model);

        return new StepResponse($step->text, $step->toolCalls, FinishReason::ContentFilter, $step->usage, $step->meta);
    }
}
