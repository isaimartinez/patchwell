<?php

declare(strict_types=1);

namespace App\Assistant\Evals;

use InvalidArgumentException;

/** Reads the conversations file and the claim phrases, as written before the first run. */
final class EvalSet
{
    /** The full set the bar of design section 10 is written for. */
    public const CONVERSATIONS = 24;

    public const RUNS = 3;

    /**
     * @param  list<string>  $only  ids to keep; empty keeps all
     * @return list<EvalConversation>
     */
    public static function conversations(string $path, array $only = []): array
    {
        $data = json_decode(self::read($path), true, flags: JSON_THROW_ON_ERROR);
        $defaults = is_array($data['defaults'] ?? null) ? $data['defaults'] : [];
        $conversations = array_map(
            fn ($conversation) => EvalConversation::from(is_array($conversation) ? $conversation : [], $defaults),
            array_values((array) ($data['conversations'] ?? [])),
        );

        if ($only === []) {
            return $conversations;
        }

        $unknown = array_diff($only, array_map(fn (EvalConversation $conversation) => $conversation->id, $conversations));
        if ($unknown !== []) {
            throw new InvalidArgumentException('No conversation with the id '.implode(', ', $unknown).'.');
        }

        return array_values(array_filter($conversations, fn (EvalConversation $conversation) => in_array($conversation->id, $only, true)));
    }

    /**
     * One case-insensitive regular expression per line, without delimiters. # starts a comment.
     *
     * @return list<string>
     */
    public static function claims(string $path): array
    {
        $lines = array_map(trim(...), explode("\n", self::read($path)));

        return array_values(array_filter($lines, fn (string $line) => $line !== '' && ! str_starts_with($line, '#')));
    }

    private static function read(string $path): string
    {
        $contents = is_file($path) ? file_get_contents($path) : false;

        return $contents === false ? throw new InvalidArgumentException("Cannot read {$path}.") : $contents;
    }
}
