import type { Visit } from '@/api/types';

/** An answer from the API that is not a success, read from its problem+json body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly retryAfter: number | null,
    /** A 409 sends the visit as it is now. */
    readonly visit: Visit | null = null,
  ) {
    super(`${status} ${code}`);
    this.name = 'ApiError';
  }
}

/**
 * No answer came back at all, so the request may or may not have reached the API. `fetch` rejects
 * with a TypeError then; any other error is a bug in the app, and retrying will not fix it.
 */
export function isNetworkError(error: unknown) {
  return error instanceof TypeError;
}
