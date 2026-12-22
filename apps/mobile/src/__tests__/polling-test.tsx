import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import type { User } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import {
  type Call,
  conflict,
  dana,
  datesSent,
  fakeApi,
  morgan,
  movable,
  notification,
  openDays,
  openProposal,
  problem,
  proposal,
  type Reply,
  visit,
} from '@/testing/fake-api';
import { backToPhone, onWeb } from '@/testing/window';
import { poll } from '@/theme/requests';

// Between two devices, a change shows without a refresh: the app asks again on its own (#71).

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  backToPhone();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

const ok = (data: unknown) => ({ status: 200, body: { data } });
const page = (data: unknown[], next: string | null = null) => ({
  status: 200,
  body: { data, meta: { next_cursor: next } },
});
/** One check at a time, so each answer lands before the next one is due, as it does outside a test. */
const wait = async (ms: number) => {
  for (let left = ms; left > poll.every; left -= poll.every) {
    await act(async () => jest.advanceTimersByTime(poll.every));
  }
  await act(async () => jest.advanceTimersByTime(ms % poll.every || Math.min(ms, poll.every)));
};
/** How many times each address was read. */
const reads = (calls: Call[]) => {
  const count = (path: string) =>
    calls.filter((call) => call.method === 'GET' && call.path.split('?')[0] === path).length;
  return { visits: count('/visits'), notices: count('/notifications'), v1: count('/visits/v1') };
};

async function open(
  url: string,
  routes: Record<string, Reply | Reply[]> = {},
  user: User = morgan,
) {
  setSession({ token: 'tok', user });
  const api = fakeApi({
    'GET /visits': page([movable()]),
    'GET /notifications': page([]),
    'GET /visits/v1': ok(movable()),
    'GET /visits/v1/move-options': ok(openDays()),
    ...routes,
  });
  await renderRouter('./src/app', { initialUrl: url });
  await wait(0);
  return api;
}

it('asks every 10 seconds', () => {
  expect(poll.every).toBe(10_000);
});

describe('the list', () => {
  it('shows what the pro just offered, with nothing touched', async () => {
    await open('/visits', { 'GET /visits': [page([movable()]), page([openProposal()])] });
    expect(await screen.findByText('Confirmed')).toBeOnTheScreen();

    await wait(poll.every);

    expect(await screen.findByRole('button', { name: 'Choose a date' })).toBeOnTheScreen();
  });

  it('asks for the visits and the notices, once each time', async () => {
    const { calls } = await open('/visits');
    expect(reads(calls)).toEqual({ visits: 1, notices: 1, v1: 0 });

    await wait(poll.every - 1);
    expect(reads(calls)).toEqual({ visits: 1, notices: 1, v1: 0 });
    await wait(1);
    expect(reads(calls)).toEqual({ visits: 2, notices: 2, v1: 0 });
    await wait(poll.every * 2);
    expect(reads(calls)).toEqual({ visits: 4, notices: 4, v1: 0 });
  });

  it('shows no loading blocks while it asks', async () => {
    await open('/visits', { 'GET /visits': [page([movable()]), 'never'] });
    await screen.findByText('Confirmed');

    await wait(poll.every);

    expect(screen.queryByLabelText('Loading your visits')).toBeNull();
    expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  });

  it('says nothing of one failed check, and does once the rows are a minute old', async () => {
    await open('/visits', {
      'GET /visits': [page([movable()]), problem(429, 'too_many_requests', 'Slow down')],
    });
    await screen.findByText('Confirmed');

    await wait(poll.every);
    expect(screen.queryByText('We couldn’t refresh your visits.')).toBeNull();

    for (let asked = poll.every; asked < poll.quiet; asked += poll.every) await wait(poll.every);
    expect(await screen.findByText('We couldn’t refresh your visits.')).toBeOnTheScreen();
    expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  });

  it('keeps "Try again" under the rows when the next page failed', async () => {
    const first = page([movable()], 'next');
    const { calls } = await open('/visits', {
      'GET /visits': first,
      'GET /visits?cursor=next': problem(429, 'too_many_requests', 'Slow down'),
    });
    await screen.findByText('Confirmed');
    await fireEvent(screen.getByTestId('visit-list'), 'onEndReached');
    expect(await screen.findByText('We couldn’t load more visits.')).toBeOnTheScreen();
    const before = reads(calls).visits;

    await wait(poll.every);

    expect(screen.getByText('We couldn’t load more visits.')).toBeOnTheScreen();
    expect(reads(calls).visits).toBe(before);

    // Not for ever: once the rows are a minute old, they matter more.
    await wait(poll.quiet);
    expect(reads(calls).visits).toBeGreaterThan(before);
  });

  it('leaves a first load that failed as it is, with its "Try again"', async () => {
    const { calls } = await open('/visits', {
      'GET /visits': [problem(403, 'forbidden', 'No'), 'never'],
    });
    expect(await screen.findByText(/We couldn’t load your visits/)).toBeOnTheScreen();
    const before = reads(calls).visits;

    await wait(poll.every * 2);

    expect(screen.getByText(/We couldn’t load your visits/)).toBeOnTheScreen();
    expect(reads(calls).visits).toBe(before);
  });
});

describe('when the pro offers dates a second time', () => {
  const second = openProposal({
    proposal: proposal({
      id: 'p2',
      title: 'Dana can’t make it again',
      options: [
        {
          id: 'po_20',
          date: '2027-01-20',
          label: 'Wednesday, January 20',
          parts: { weekday: 'Wed', day: '20', month: 'January' },
        },
      ],
    }),
  });
  const pick = async (day: string) =>
    fireEvent.press(await screen.findByRole('radio', { name: day }));

  it('can be answered, after an answer to the first ones that was never heard back', async () => {
    const { posts } = await openAndCount([ok(openProposal()), ok(movable()), ok(second)]);
    await pick('Saturday, January 16');
    await fireEvent.press(screen.getByRole('button', { name: 'Move to Saturday, January 16' }));
    expect(await screen.findByText(/^We didn’t hear back/)).toBeOnTheScreen();

    await wait(poll.every * 2);

    expect(await screen.findByText('Dana can’t make it again')).toBeOnTheScreen();
    expect(screen.queryByText(/^We didn’t hear back/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Ask for another pro' })).toBeEnabled();
    await pick('Wednesday, January 20');
    await fireEvent.press(screen.getByRole('button', { name: 'Move to Wednesday, January 20' }));
    await wait(0);
    expect(posts().at(-1)).toMatchObject({ path: '/proposals/p2/accept' });
  });

  it('says nothing of the first ones being closed', async () => {
    const closed = 'These dates are closed, so nothing moved.';
    await open('/visits/v1', {
      'GET /visits/v1': [ok(openProposal()), ok(second)],
      'POST /proposals/p1/accept': conflict('proposal_closed', closed, movable()),
    });
    await pick('Saturday, January 16');
    await fireEvent.press(screen.getByRole('button', { name: 'Move to Saturday, January 16' }));
    expect(await screen.findByText(closed)).toBeOnTheScreen();

    await wait(poll.every);

    expect(await screen.findByText('Dana can’t make it again')).toBeOnTheScreen();
    expect(screen.queryByText(closed)).toBeNull();
  });

  it('does not open the sheet that a check had closed', async () => {
    await open('/visits/v1', {
      'GET /visits/v1': [ok(openProposal()), ok(movable()), ok(second)],
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'Ask for another pro' }));
    expect(screen.getByTestId('decline-sheet')).toBeOnTheScreen();

    await wait(poll.every);
    // The screen behind is back in reach, also for a screen reader.
    expect(await screen.findByRole('button', { name: 'Change the date' })).toBeOnTheScreen();
    await wait(poll.every);

    expect(await screen.findByText('Dana can’t make it again')).toBeOnTheScreen();
    expect(screen.queryByTestId('decline-sheet')).toBeNull();
  });

  async function openAndCount(visits: Reply[]) {
    const { calls } = await open('/visits/v1', {
      'GET /visits/v1': visits,
      'POST /proposals/p1/accept': ['network', 'network', 'network'],
      'POST /proposals/p2/accept': 'never',
    });
    return { posts: () => calls.filter((call) => call.method === 'POST') };
  }
});

describe('an open visit', () => {
  it('is asked for with no proposal open, and the list under it is not', async () => {
    const { calls } = await open('/visits');
    await fireEvent.press(await screen.findByRole('button', { name: /Thursday, January 14/ }));
    await screen.findByRole('button', { name: 'Change the date' });
    const before = reads(calls);

    await wait(poll.every);

    expect(reads(calls)).toEqual({ ...before, v1: before.v1 + 1 });
  });

  it('shows the pro’s offer when it comes', async () => {
    await open('/visits/v1', { 'GET /visits/v1': [ok(movable()), ok(openProposal())] });
    await screen.findByRole('button', { name: 'Change the date' });

    await wait(poll.every);

    expect(await screen.findByText('Pick one. Dana can come any of these days.')).toBeOnTheScreen();
  });

  it('shows the pro that the customer answered', async () => {
    await open('/visits/v1', { 'GET /visits/v1': [ok(datesSent()), ok(visit({}, 'pro'))] }, dana);
    await screen.findByText('Waiting for Morgan');

    await wait(poll.every);

    expect(await screen.findByText('Confirmed')).toBeOnTheScreen();
  });

  it('keeps the date that was picked while its proposal stands', async () => {
    const { calls } = await open('/visits/v1', { 'GET /visits/v1': ok(openProposal()) });
    await fireEvent.press(await screen.findByRole('radio', { name: 'Saturday, January 16' }));

    await wait(poll.every * 2);

    expect(reads(calls).v1).toBe(3);
    expect(screen.getByRole('radio', { name: 'Saturday, January 16' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Move to Saturday, January 16' })).toBeEnabled();
  });

  it('is asked for while its new date is being picked, and the days are not', async () => {
    const { calls } = await open('/visits/v1/move');
    await screen.findByRole('radio', { name: 'Saturday, January 16' });
    const days = () => calls.filter((call) => call.path.endsWith('/move-options')).length;
    const before = { v1: reads(calls).v1, days: days() };

    await wait(poll.every);

    expect({ v1: reads(calls).v1, days: days() }).toEqual({ ...before, v1: before.v1 + 1 });
  });

  it('says it could not be refreshed only once it is a minute old, and still stands', async () => {
    await open('/visits/v1', {
      'GET /visits/v1': [ok(movable()), problem(429, 'too_many_requests', 'Slow down')],
    });
    await screen.findByRole('button', { name: 'Change the date' });

    await wait(poll.every);
    expect(screen.queryByText('We couldn’t refresh this visit.')).toBeNull();
    await wait(poll.quiet);

    expect(await screen.findByText('We couldn’t refresh this visit.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Change the date' })).toBeEnabled();
  });

  it('is not asked for again once it is gone', async () => {
    const { calls } = await open('/visits/v1', {
      'GET /visits/v1': [ok(movable()), problem(404, 'not_found', 'Not found')],
    });
    await screen.findByRole('button', { name: 'Change the date' });
    await wait(poll.every);
    expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();

    await wait(poll.every * 3);

    expect(reads(calls).v1).toBe(2);
  });
});

describe('it waits', () => {
  it.each([
    ['while the app is not in front', () => focusManager.setFocused(false)],
    ['while offline', () => onlineManager.setOnline(false)],
  ])('%s', async (_, stop) => {
    const { calls } = await open('/visits');
    const before = reads(calls);
    await act(async () => stop());

    await wait(poll.every * 3);

    expect(reads(calls)).toEqual(before);
  });

  it('while a change is being saved, so an old answer never lands on it', async () => {
    onWeb(1440);
    const { calls } = await open('/visits/v1', {
      'GET /visits': page([openProposal()]),
      'GET /visits/v1': ok(openProposal()),
      'POST /proposals/p1/accept': 'never',
    });
    const pane = within(screen.getByTestId('visit-pane'));
    await fireEvent.press(await pane.findByRole('radio', { name: 'Saturday, January 16' }));
    await fireEvent.press(pane.getByRole('button', { name: 'Move to Saturday, January 16' }));
    const before = reads(calls);

    await wait(poll.every * 3);

    expect(queryClient.isMutating()).toBe(1);
    expect(reads(calls)).toEqual(before);
  });

  it('for an answer that is still on its way', async () => {
    const { calls } = await open('/visits', { 'GET /visits': [page([movable()]), 'never'] });

    await wait(poll.every * 3);

    expect(reads(calls)).toMatchObject({ visits: 2, notices: 4 });
  });
});

describe('on a wide window', () => {
  beforeEach(() => onWeb(1440));

  it('asks for the list, the notices and the open visit: 18 reads a minute', async () => {
    const { calls } = await open('/visits/v1');
    const before = reads(calls);

    for (let n = 0; n < 6; n += 1) await wait(poll.every);

    expect(reads(calls)).toEqual({
      visits: before.visits + 6,
      notices: before.notices + 6,
      v1: before.v1 + 6,
    });
  });

  it('asks only for the visit in the pane, not for the ones opened before it', async () => {
    const second = movable({
      id: 'v2',
      scheduled_date: { date: '2027-01-20', label: 'Wednesday, January 20' },
    });
    const { calls } = await open('/visits/v1', {
      'GET /visits': page([movable(), second]),
      'GET /visits/v2': ok(second),
    });
    await fireEvent.press(await screen.findByRole('button', { name: /Wednesday, January 20/ }));
    expect(screen).toHavePathname('/visits/v2');
    await wait(0);
    const before = reads(calls).v1;

    await wait(poll.every);

    expect(reads(calls).v1).toBe(before);
  });

  it('with no visits, never flashes the pane’s blocks', async () => {
    await open('/visits', { 'GET /visits': [page([]), 'never'] });
    expect(await screen.findByText('No visits booked')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Loading a visit')).toBeNull();

    await wait(poll.every);
    // React Query tells the screen on the next tick.
    await wait(1);

    expect(screen.queryByLabelText('Loading a visit')).toBeNull();
  });
});

it('never asks for the chat with the assistant again', async () => {
  const chat = 'GET /visits/v1/assistant/messages';
  const { calls } = await open('/visits/v1/assistant', { [chat]: problem(403, 'off', 'Off') });
  const chats = () => calls.filter((call) => call.path.includes('/assistant/')).length;
  const before = chats();

  await wait(poll.every * 3);

  expect(chats()).toBe(before);
});

it('brings a new notice without touching the ones on screen', async () => {
  const old = notification({ id: 'n1', code: 'customer_declined', title: 'Old news' });
  const fresh = notification({ id: 'n2', code: 'customer_declined', title: 'Fresh news' });
  await open('/visits', { 'GET /notifications': [page([old]), page([fresh, old])] });
  await screen.findByRole('heading', { name: 'Old news' });

  await wait(poll.every);

  expect(await screen.findByRole('heading', { name: 'Fresh news' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '1 earlier notice' })).toBeOnTheScreen();
});
