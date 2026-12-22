/** How the app retries a request: at most twice, half a second apart. */
export const retry = { times: 2, delay: 500 } as const;

/**
 * Milliseconds. What is in view is asked for again `every` so often, so a change made on another
 * device shows on its own (#71). The API allows 60 reads a minute per person, on all their devices:
 * a wide window takes 18. A failed check says nothing until the rows are older than `quiet`.
 */
export const poll = { every: 10_000, quiet: 60_000 } as const;

/** Characters in one message to the assistant: the API's limit (design, section 7). */
export const assistant = { messageLength: 500 } as const;

/**
 * The API's limit on the note with the pro's move or offer (#17), in characters. The API still checks
 * it and answers 422 with the field's message. How many days one offer holds comes from `meta.offer`.
 */
export const reschedule = { noteLength: 280 } as const;
