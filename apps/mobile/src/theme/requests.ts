/** How the app retries a request: at most twice, half a second apart. */
export const retry = { times: 2, delay: 500 } as const;

/** Milliseconds. While a proposal waits for an answer, the visit is checked again this often. */
export const poll = { proposal: 15_000 } as const;

/** Characters in one message to the assistant: the API's limit (design, section 7). */
export const assistant = { messageLength: 500 } as const;

/**
 * Characters in the pro's note with a move or an offer: the API's limit (#17). The API still checks
 * it and answers 422 with the field's message.
 */
export const reschedule = { noteLength: 280 } as const;
