import type { Role, User, Visit } from '@/api/types';

// A stand-in for the API in tests. Only tests import this file.

export type Reply =
  { status: number; body?: unknown; headers?: Record<string, string> } | 'network' | 'never';

export type Call = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
};

/**
 * Replaces `fetch`. Keys are "METHOD /path" without the base URL; a key without "?" also matches
 * the path with any query. A list of replies is used in order, and the last one repeats.
 */
export function fakeApi(routes: Record<string, Reply | Reply[]>) {
  const calls: Call[] = [];
  const used: Record<string, number> = {};

  const fake = jest.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1/, '');
    const headers = (init.headers ?? {}) as Record<string, string>;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, headers, body });

    const key =
      `${method} ${path}` in routes ? `${method} ${path}` : `${method} ${path.split('?')[0]}`;
    const route = routes[key];
    if (route === undefined) throw new Error(`No fake reply for ${method} ${path}`);
    const list = Array.isArray(route) ? route : [route];
    const index = Math.min(used[key] ?? 0, list.length - 1);
    used[key] = (used[key] ?? 0) + 1;
    const reply = list[index] as Reply;

    if (reply === 'network') throw new TypeError('Network request failed');
    if (reply === 'never') return new Promise<never>(() => {});
    const replyHeaders = reply.headers ?? {};
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      headers: { get: (name: string) => replyHeaders[name.toLowerCase()] ?? null },
      json: async () => reply.body,
    };
  });

  globalThis.fetch = fake as unknown as typeof fetch;
  return { fetch: fake, calls };
}

export function problem(
  status: number,
  code: string,
  title: string,
  headers?: Record<string, string>,
) {
  return {
    status,
    headers: { 'content-type': 'application/problem+json', ...headers },
    body: { type: 'about:blank', title, status, code },
  };
}

export const morgan: User = { id: 1, name: 'Morgan', role: 'customer', brand: 'patchwell' };
export const dana: User = { id: 2, name: 'Dana', role: 'pro', brand: 'patchwell' };

/** Row 1 as the API would send it. */
export function visit(overrides: Partial<Visit> = {}, role: Role = 'customer'): Visit {
  return {
    id: 'v1',
    status: 'scheduled',
    status_label: 'Confirmed',
    service: 'Lawn mowing',
    scheduled_date: { date: '2027-01-14', label: 'Thursday, January 14' },
    window: { start: '2027-01-14', end: '2027-01-15', label: 'Jan 14 to 15' },
    ...(role === 'customer' ? { pro: { name: 'Dana R.' } } : { customer: { name: 'Morgan' } }),
    notice: null,
    last_move: null,
    proposal: null,
    allowed_actions: role === 'customer' ? ['request_person'] : [],
    blocked_actions: [],
    ...overrides,
  };
}
