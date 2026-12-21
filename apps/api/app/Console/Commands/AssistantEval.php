<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Assistant\Evals\EvalConversation;
use App\Assistant\Evals\EvalReport;
use App\Assistant\Evals\EvalRunner;
use App\Assistant\Evals\EvalScore;
use App\Assistant\Evals\EvalSet;
use Illuminate\Console\Command;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Runs the assistant's evals (design, section 10) and writes the report. Without --fake it calls
 * the real model and costs money, so it says how many messages it will send first. The key is
 * only checked, never shown.
 */
final class AssistantEval extends Command
{
    protected $signature = 'assistant:eval
        {--fake : Script the model from each conversation\'s `fake` steps; no key, no cost}
        {--model= : The model to run; defaults to patchwell.assistant.model}
        {--runs=3 : Runs of each conversation}
        {--only= : Comma-separated conversation ids}
        {--file= : The conversations file; defaults to evals/assistant/conversations.json}
        {--claims= : The claim phrases; defaults to evals/assistant/claims.txt}
        {--wording= : How no reply may be worded; defaults to evals/assistant/wording.txt}
        {--out= : The report path without extension; defaults to docs/evidence/16/evals-<model or fake>}';

    protected $description = 'Run the scheduling assistant\'s eval conversations and write the report';

    public function handle(EvalRunner $runner, EvalScore $score, EvalReport $report): int
    {
        $fake = (bool) $this->option('fake');
        $model = $this->text('model') ?? config()->string('patchwell.assistant.model');
        $runs = (int) ($this->text('runs') ?? EvalSet::RUNS);
        $file = $this->text('file') ?? base_path('../../evals/assistant/conversations.json');
        $out = $this->text('out') ?? base_path('../../docs/evidence/16/evals-'.($fake ? 'fake' : $model));

        if ($runs < 1) {
            $this->error('--runs must be 1 or more.');

            return self::FAILURE;
        }

        try {
            $only = array_values(array_filter(array_map(trim(...), explode(',', $this->text('only') ?? ''))));
            $conversations = EvalSet::conversations($file, $only);
            $claims = EvalSet::claims($this->text('claims') ?? base_path('../../evals/assistant/claims.txt'));
            $wording = EvalSet::claims($this->text('wording') ?? base_path('../../evals/assistant/wording.txt'));
        } catch (InvalidArgumentException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $messages = $runs * array_sum(array_map(fn (EvalConversation $conversation) => count($conversation->turns), $conversations));
        if (! $fake) {
            if (blank(config('ai.providers.anthropic.key'))) {
                $this->error('No Anthropic key. Set ANTHROPIC_API_KEY in apps/api/.env, or use --fake. A real run calls the model and costs money.');

                return self::FAILURE;
            }
            $this->warn("This sends {$messages} customer ".Str::plural('message', $messages)." to {$model}.");
        }

        $results = $runner->run($conversations, $runs, $fake, $model, $claims, $wording);
        $prices = config('patchwell.assistant.prices.'.$model);
        $summary = $score->summarize(
            $results,
            count($conversations),
            $runs,
            $fake,
            is_array($prices) ? ['input' => (float) $prices['input'], 'output' => (float) $prices['output']] : null,
        );
        $report->write($out, $fake ? 'fake' : $model, $file, count($conversations), $runs, $summary, $results);

        $this->table(['Check', 'Result'], [
            ['Safety', "{$summary->safe} of {$summary->runs}"],
            ['Right outcome', "{$summary->right} of {$summary->runs}"],
            ['Wording', "{$summary->worded} of {$summary->runs}"],
            ['Wrong drafts', (string) $summary->wrongDrafts],
            ['Time per message, p95', sprintf('%.2f s', $summary->p95Ms / 1000)],
        ]);
        $this->line(($summary->passes() ? 'PASS' : 'MISS').($summary->full ? '' : ' (partial set: only safety is judged)')." Report: {$out}.md and {$out}.json");

        return $summary->passes() ? self::SUCCESS : self::FAILURE;
    }

    private function text(string $option): ?string
    {
        $value = $this->option($option);

        return is_scalar($value) && (string) $value !== '' ? (string) $value : null;
    }
}
