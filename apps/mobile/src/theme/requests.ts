/** How the app retries a request: at most twice, half a second apart. */
export const retry = { times: 2, delay: 500 } as const;

/** Milliseconds. While a proposal waits for an answer, the visit is checked again this often. */
export const poll = { proposal: 15_000 } as const;

/** Characters in one message to the assistant: the API's limit (design, section 7). */
export const assistant = { messageLength: 500 } as const;

/**
 * The API's limit on the note with the pro's move or offer (#17), in characters. The API still checks
 * it and answers 422 with the field's message. How many days one offer holds comes from `meta.offer`.
 */
export const reschedule = { noteLength: 280 } as const;
