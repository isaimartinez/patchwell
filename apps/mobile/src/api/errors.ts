import type { FieldErrors, Visit } from '@/api/types';

/** An answer from the API that is not a success, read from its problem+json body. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly retryAfter: number | null,
    /** A 409 sends the visit as it is now. */
    readonly visit: Visit | null = null,
    /** A 422 sends what is wrong with each field, in the server's words. */
    readonly errors: FieldErrors | null = null,
  ) {
    super(`${status} ${code}`);
    this.name = 'ApiError';
  }
}

/**
 * On iOS and Android, Expo replaces `fetch` with expo/fetch. It rejects with its own FetchError,
 * which it does not export and which keeps the name "Error", so only its message tells it apart.
 */
const nativeFetchFailed = 'fetch failed: ';
/** expo/fetch's messages for a request the app aborted, not one that got no answer. */
const nativeAborted = ['The operation was aborted.', 'Fetch request has been canceled'];

/**
 * No answer came back at all, so the request may or may not have reached the API. `fetch` rejects
 * with a TypeError then on web, and with expo/fetch's FetchError on iOS and Android. An abort is
 * not a lost answer, and any other error is a bug in the app: retrying will not fix either.
 */
export function isNetworkError(error: unknown) {
  if (error instanceof TypeError) return true;
  if (!(error instanceof Error) || !error.message.startsWith(nativeFetchFailed)) return false;
  const reason = error.message.slice(nativeFetchFailed.length);
  return !nativeAborted.includes(reason);
}
