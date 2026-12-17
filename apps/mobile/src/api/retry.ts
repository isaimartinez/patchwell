import { ApiError, isNetworkError } from '@/api/errors';
import { retry } from '@/theme/requests';

/**
 * A read is retried when no answer came back or the server failed. An answer like 404 or 429 is
 * final: retrying it only delays the screen or adds to the limit.
 */
export function retryRead(failures: number, error: unknown) {
  if (failures >= retry.times) return false;
  return isNetworkError(error) || (error instanceof ApiError && error.status >= 500);
}

/**
 * A change is retried only when no answer came back, with the same Idempotency-Key, so the API
 * returns the saved response if the first try got through.
 */
export function retryChange(failures: number, error: unknown) {
  return failures < retry.times && isNetworkError(error);
}

export const retryDelay = retry.delay;
