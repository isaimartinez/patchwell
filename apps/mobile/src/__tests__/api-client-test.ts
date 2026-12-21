import { api, ApiError, newIdempotencyKey } from '@/api/client';
import { brand } from '@/brand';
import { getSession, setSession } from '@/session';
import * as sessionModule from '@/session';
import {
  changeDraft,
  chatMessage,
  conversation,
  dana,
  fakeApi,
  morgan,
  movedByPro,
  notification,
  problem,
  offerLimit,
  proDays,
  proposal,
  proVisit,
  reasons,
  visit,
} from '@/testing/fake-api';

// The client adds the token and the key, reads problem+json and ends the session on a 401.

it("signs in with an email and the build's brand, and keeps the token in memory", async () => {
  const { calls } = fakeApi({
    'POST /auth/token': { status: 201, body: { data: { token: 'tok-1', user: morgan } } },
  });

  const session = await api.signIn('morgan@patchwell.test');

  expect(calls[0]?.body).toEqual({ email: 'morgan@patchwell.test', brand: brand.id });
  expect(session).toEqual({ token: 'tok-1', user: morgan });
  expect(getSession()).toEqual({ token: 'tok-1', user: morgan });
});

it('sends the token on every request after sign-in', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const { calls } = fakeApi({
    'GET /visits': { status: 200, body: { data: [visit()], meta: { next_cursor: null } } },
  });

  await api.listVisits();

  expect(calls[0]?.headers.Authorization).toBe('Bearer tok-1');
});

it('asks for the next page with the cursor the API sent', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const { calls } = fakeApi({
    'GET /visits': { status: 200, body: { data: [], meta: { next_cursor: null } } },
  });

  await api.listVisits('abc==');

  expect(calls[0]?.path).toBe('/visits?cursor=abc%3D%3D');
});

it('sends the Idempotency-Key it is given with a handoff', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const { calls } = fakeApi({ 'POST /visits/v1/handoff': { status: 201, body: { data: {} } } });

  await api.requestPerson('v1', 'key-1');

  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(calls[0]?.body).toEqual({ reason: 'asked_for_person' });
});

it('makes a new key each time', () => {
  const first = newIdempotencyKey();
  const second = newIdempotencyKey();

  expect(first).toMatch(/^[0-9a-f-]{36}$/);
  expect(second).not.toBe(first);
});

it('turns problem+json into an error with its status, code and title', async () => {
  setSession({ token: 'tok-1', user: morgan });
  fakeApi({
    'GET /visits/v9': problem(429, 'rate_limited', 'Too many requests', { 'retry-after': '30' }),
  });

  const error = await api.getVisit('v9').catch((e: unknown) => e);

  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    status: 429,
    code: 'rate_limited',
    title: 'Too many requests',
    retryAfter: 30,
  });
});

it('keeps the current visit that a 409 sends', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const now = visit({ status: 'cancelled', notice: { code: 'cancelled', label: 'Cancelled' } });
  fakeApi({
    'POST /visits/v1/handoff': {
      ...problem(409, 'visit_changed', 'This visit changed'),
      body: { title: 'This visit changed', status: 409, code: 'visit_changed', visit: now },
    },
  });

  const error = await api.requestPerson('v1', 'key-1').catch((e: unknown) => e);

  expect(error).toMatchObject({ status: 409, code: 'visit_changed', visit: now });
});

it('ends the session on a 401', async () => {
  setSession({ token: 'expired', user: morgan });
  fakeApi({ 'GET /visits': problem(401, 'unauthenticated', 'Unauthenticated') });

  await expect(api.listVisits()).rejects.toMatchObject({ code: 'unauthenticated' });
  expect(getSession()).toBeNull();
});

it('signs out with DELETE and forgets the token', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const { calls } = fakeApi({ 'DELETE /auth/token': { status: 204 } });

  await api.signOut();

  expect(calls[0]?.method).toBe('DELETE');
  expect(getSession()).toBeNull();
});

it('forgets the tab’s copy of the session before it asks the API to sign out (#71)', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const { calls } = fakeApi({ 'DELETE /auth/token': { status: 204 } });
  let callsThen = -1;
  const forget = jest.spyOn(sessionModule, 'forgetInTab').mockImplementation(() => {
    callsThen = calls.length;
  });

  await api.signOut();

  expect(callsThen).toBe(0);
  forget.mockRestore();
});

it('asks for the days a visit can move to, as the API sends them', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const options = [
    {
      id: 'pd_19',
      date: '2027-01-19',
      label: 'Tuesday, January 19',
      parts: { weekday: 'Tue', day: '19', month: 'January' },
      inside_window: false,
    },
  ];
  const { calls } = fakeApi({
    'GET /visits/v1/move-options': { status: 200, body: { data: options } },
  });

  const days = await api.moveOptions('v1');

  expect(calls[0]).toMatchObject({ method: 'GET', path: '/visits/v1/move-options' });
  expect(days).toEqual(options);
});

it('moves a visit to the option it is given, with the Idempotency-Key, and returns the moved visit', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const moved = visit({ scheduled_date: { date: '2027-01-19', label: 'Tuesday, January 19' } });
  const { calls } = fakeApi({ 'POST /visits/v1/move': { status: 200, body: { data: moved } } });

  const result = await api.moveVisit('v1', 'pd_19', 'key-1');

  expect(calls[0]).toMatchObject({
    method: 'POST',
    path: '/visits/v1/move',
    body: { option_id: 'pd_19' },
  });
  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(result).toEqual(moved);
});

it('asks for the pro’s days and the reasons to pick from, as the API sends them', async () => {
  setSession({ token: 'tok-1', user: dana });
  const { calls } = fakeApi({
    'GET /visits/v1/move-options': {
      status: 200,
      body: { data: proDays(), meta: { reasons: reasons(), offer: offerLimit() } },
    },
  });

  const result = await api.rescheduleOptions('v1');

  expect(calls[0]).toMatchObject({ method: 'GET', path: '/visits/v1/move-options' });
  expect(result).toEqual({ options: proDays(), reasons: reasons(), offer: offerLimit() });
});

it('moves a visit for the pro with the reason and the note, and the customer’s move with neither', async () => {
  setSession({ token: 'tok-1', user: dana });
  const moved = movedByPro('pro');
  const { calls } = fakeApi({ 'POST /visits/v1/move': { status: 200, body: { data: moved } } });

  const result = await api.moveVisit('v1', 'pd_15', 'key-1', {
    reason: 'weather',
    note: 'Heavy rain all Thursday.',
  });
  await api.moveVisit('v1', 'pd_15', 'key-2');

  expect(calls[0]?.body).toEqual({
    option_id: 'pd_15',
    reason: 'weather',
    note: 'Heavy rain all Thursday.',
  });
  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(calls[1]?.body).toEqual({ option_id: 'pd_15' });
  expect(result).toEqual(moved);
});

it('offers dates with the Idempotency-Key, and returns the visit with its new proposal', async () => {
  setSession({ token: 'tok-1', user: dana });
  const now = proVisit({ proposal: proposal() });
  const { calls } = fakeApi({ 'POST /visits/v1/proposals': { status: 201, body: { data: now } } });

  const result = await api.proposeDates(
    'v1',
    { option_ids: ['pd_16', 'pd_18'], reason: 'equipment', note: null },
    'key-1',
  );

  expect(calls[0]).toMatchObject({
    method: 'POST',
    path: '/visits/v1/proposals',
    body: { option_ids: ['pd_16', 'pd_18'], reason: 'equipment', note: null },
  });
  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(result).toEqual(now);
});

it('withdraws a proposal with the Idempotency-Key, and returns the visit', async () => {
  setSession({ token: 'tok-1', user: dana });
  const now = proVisit({ proposal: proposal({ status: 'withdrawn' }) });
  const { calls } = fakeApi({
    'POST /proposals/p1/withdraw': { status: 200, body: { data: now } },
  });

  const result = await api.withdrawProposal('p1', 'key-1');

  expect(calls[0]).toMatchObject({ method: 'POST', path: '/proposals/p1/withdraw' });
  expect(calls[0]?.body).toBeUndefined();
  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(result).toEqual(now);
});

it('reads the first page of notices, and the next one with the cursor', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const first = { data: [notification()], meta: { next_cursor: 'n==' } };
  const { calls } = fakeApi({
    'GET /notifications': { status: 200, body: first },
    'GET /notifications?cursor=n%3D%3D': {
      status: 200,
      body: { data: [], meta: { next_cursor: null } },
    },
  });

  const page = await api.listNotifications();
  await api.listNotifications('n==');

  expect(page).toEqual(first);
  expect(calls.map((call) => call.path)).toEqual([
    '/notifications',
    '/notifications?cursor=n%3D%3D',
  ]);
});

it('keeps the field errors of a 422', async () => {
  setSession({ token: 'tok-1', user: dana });
  const errors = { note: ['Add a note of 280 characters or fewer.'] };
  fakeApi({
    'POST /visits/v1/move': {
      ...problem(422, 'validation_failed', 'Some of the data is not valid.'),
      body: {
        title: 'Some of the data is not valid.',
        status: 422,
        code: 'validation_failed',
        errors,
      },
    },
  });

  const error = await api
    .moveVisit('v1', 'pd_15', 'key-1', { reason: 'other', note: 'x' })
    .catch((e: unknown) => e);

  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 422, code: 'validation_failed', errors });
});

it('reads the assistant chat of a visit, as the API sends it', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const chat = conversation({
    messages: [chatMessage(1, 'customer', 'The weekend is better.')],
    draft: changeDraft(),
  });
  const { calls } = fakeApi({
    'GET /visits/v1/assistant/messages': { status: 200, body: { data: chat } },
  });

  const result = await api.assistantMessages('v1');

  expect(calls[0]).toMatchObject({ method: 'GET', path: '/visits/v1/assistant/messages' });
  expect(result).toEqual(chat);
});

it('sends a message to the assistant with no Idempotency-Key, and returns the reply', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const reply = { reply: 'Saturday works for Dana.', draft: changeDraft(), handed_off: false };
  const { calls } = fakeApi({
    'POST /visits/v1/assistant/messages': { status: 200, body: { data: reply } },
  });

  const result = await api.sendAssistantMessage('v1', 'The weekend is better.');

  expect(calls[0]).toMatchObject({
    method: 'POST',
    path: '/visits/v1/assistant/messages',
    body: { body: 'The weekend is better.' },
  });
  expect(calls[0]?.headers).not.toHaveProperty('Idempotency-Key');
  expect(result).toEqual(reply);
});

it('reads the wait of a 429 from the assistant', async () => {
  setSession({ token: 'tok-1', user: morgan });
  fakeApi({
    'POST /visits/v1/assistant/messages': problem(429, 'rate_limited', 'Too many requests', {
      'retry-after': '40',
    }),
  });

  const error = await api.sendAssistantMessage('v1', 'Hi').catch((e: unknown) => e);

  expect(error).toMatchObject({ status: 429, code: 'rate_limited', retryAfter: 40 });
});

it('confirms a draft with the Idempotency-Key, and returns the moved visit', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const moved = visit({ scheduled_date: { date: '2027-01-16', label: 'Saturday, January 16' } });
  const { calls } = fakeApi({
    'POST /change-drafts/d1/confirm': { status: 200, body: { data: moved } },
  });

  const result = await api.confirmDraft('d1', 'key-1');

  expect(calls[0]).toMatchObject({ method: 'POST', path: '/change-drafts/d1/confirm' });
  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(result).toEqual(moved);
});

it('discards a draft with the Idempotency-Key, and returns the draft', async () => {
  setSession({ token: 'tok-1', user: morgan });
  const discarded = changeDraft({ status: 'discarded' });
  const { calls } = fakeApi({
    'POST /change-drafts/d1/discard': { status: 200, body: { data: discarded } },
  });

  const result = await api.discardDraft('d1', 'key-1');

  expect(calls[0]).toMatchObject({ method: 'POST', path: '/change-drafts/d1/discard' });
  expect(calls[0]?.headers['Idempotency-Key']).toBe('key-1');
  expect(result).toEqual(discarded);
});
