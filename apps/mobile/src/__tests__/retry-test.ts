import { ApiError, isNetworkError } from '@/api/errors';
import { retryChange, retryRead } from '@/api/retry';

const answered = (status: number) => new ApiError(status, 'code', 'Title', null);
const lost = new TypeError('Network request failed');

it('tells a lost answer from an answer the API sent', () => {
  expect(isNetworkError(lost)).toBe(true);
  expect(isNetworkError(answered(500))).toBe(false);
  expect(isNetworkError(new Error('A bug in the app'))).toBe(false);
});

it('retries a read with no answer or a server error, at most twice', () => {
  for (const error of [lost, answered(500), answered(503)]) {
    expect(retryRead(0, error)).toBe(true);
    expect(retryRead(1, error)).toBe(true);
    expect(retryRead(2, error)).toBe(false);
  }
});

it('does not retry a read the API refused, or a bug in the app', () => {
  for (const status of [400, 401, 403, 404, 422, 429])
    expect(retryRead(0, answered(status))).toBe(false);
  expect(retryRead(0, new Error('A bug in the app'))).toBe(false);
});

it('retries a change only when no answer came back, at most twice', () => {
  expect(retryChange(0, lost)).toBe(true);
  expect(retryChange(1, lost)).toBe(true);
  expect(retryChange(2, lost)).toBe(false);
  for (const status of [409, 422, 429, 500]) expect(retryChange(0, answered(status))).toBe(false);
});
