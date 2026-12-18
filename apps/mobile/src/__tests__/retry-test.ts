import { FetchError } from 'expo/src/winter/fetch/FetchErrors';

import { ApiError, isNetworkError } from '@/api/errors';
import { retryChange, retryRead } from '@/api/retry';

const answered = (status: number) => new ApiError(status, 'code', 'Title', null);
/** On web, `fetch` rejects with a TypeError when no answer comes back. */
const lostOnWeb = new TypeError('Network request failed');
/** On iOS and Android, expo/fetch replaces `fetch` and rejects with its own FetchError. */
const lostOnNative = new FetchError('The network connection was lost.');
const lost = [lostOnWeb, lostOnNative];
const bug = new Error('A bug in the app');

it('tells a lost answer from an answer the API sent', () => {
  for (const error of lost) expect(isNetworkError(error)).toBe(true);
  expect(isNetworkError(answered(500))).toBe(false);
  expect(isNetworkError(bug)).toBe(false);
});

it('does not count a request the app aborted as a lost answer', () => {
  expect(isNetworkError(new FetchError('The operation was aborted.'))).toBe(false);
  expect(isNetworkError(new FetchError('Fetch request has been canceled'))).toBe(false);
  expect(isNetworkError(Object.assign(new Error('Aborted'), { name: 'AbortError' }))).toBe(false);
});

it('retries a read with no answer or a server error, at most twice', () => {
  for (const error of [...lost, answered(500), answered(503)]) {
    expect(retryRead(0, error)).toBe(true);
    expect(retryRead(1, error)).toBe(true);
    expect(retryRead(2, error)).toBe(false);
  }
});

it('does not retry a read the API refused, or a bug in the app', () => {
  for (const status of [400, 401, 403, 404, 422, 429])
    expect(retryRead(0, answered(status))).toBe(false);
  expect(retryRead(0, bug)).toBe(false);
});

it('retries a change only when no answer came back, at most twice', () => {
  for (const error of lost) {
    expect(retryChange(0, error)).toBe(true);
    expect(retryChange(1, error)).toBe(true);
    expect(retryChange(2, error)).toBe(false);
  }
  for (const status of [409, 422, 429, 500]) expect(retryChange(0, answered(status))).toBe(false);
  expect(retryChange(0, bug)).toBe(false);
});
