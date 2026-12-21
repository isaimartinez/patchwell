import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { clockTime, queryClient, watchOnline } from '@/query';
import { setSession } from '@/session';
import { fakeApi, morgan, problem, visit } from '@/testing/fake-api';
import { brand } from '@/brand';

const lastLoaded =
  /^You’re offline\. This is from \d{1,2}:\d{2} (am|pm), and changes need signal\.$/;

async function goOffline() {
  await act(async () => onlineManager.setOnline(false));
}

it('writes the time data was loaded the way the screens do', () => {
  expect(clockTime(new Date(2026, 11, 17, 14, 40).getTime())).toBe('2:40 pm');
  expect(clockTime(new Date(2026, 11, 17, 0, 5).getTime())).toBe('12:05 am');
  expect(clockTime(new Date(2026, 11, 17, 12, 0).getTime())).toBe('12:00 pm');
});

it('keeps the visit on screen offline, says when it was loaded, and turns changes off', async () => {
  fakeApi({ 'GET /visits/v1': { status: 200, body: { data: visit() } } });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  expect(await screen.findByRole('button', { name: 'Ask for a person' })).toBeEnabled();

  await goOffline();

  expect(screen.getByText(lastLoaded)).toBeOnTheScreen();
  expect(screen.getByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Ask for a person' })).toBeDisabled();
});

it('keeps the list on screen offline and says when it was loaded', async () => {
  fakeApi({
    'GET /visits': { status: 200, body: { data: [visit()], meta: { next_cursor: null } } },
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits' });
  await screen.findByText('Thursday, January 14');

  await goOffline();

  expect(screen.getByText(lastLoaded)).toBeOnTheScreen();
  expect(screen.getByText('Thursday, January 14')).toBeOnTheScreen();
});

it('says a visit never loaded offline shows up with signal, and asks nothing of the API', async () => {
  const { calls } = fakeApi({ 'GET /visits/v1': { status: 200, body: { data: visit() } } });
  onlineManager.setOnline(false);
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(
    await screen.findByText('You’re offline. This visit shows up when you have signal.'),
  ).toBeOnTheScreen();
  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(calls).toEqual([]);
});

it('turns sign-out off while offline, so the token is revoked once there is signal', async () => {
  fakeApi({
    'GET /visits': { status: 200, body: { data: [visit()], meta: { next_cursor: null } } },
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits' });
  expect(await screen.findByRole('button', { name: 'Sign out' })).toBeEnabled();

  await goOffline();

  expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled();
});

it('turns sign-in off while offline', async () => {
  onlineManager.setOnline(false);
  await renderRouter('./src/app');

  expect(await screen.findByText('You’re offline. Signing in needs signal.')).toBeOnTheScreen();
  expect(
    screen.getByRole('button', {
      name: `Continue as ${brand.config.demoPeople[0]!.name}, ${brand.config.demoPeople[0]!.role}`,
    }),
  ).toBeDisabled();
});

// #60: on the web, React Query holds a retry while the page is in the background. That is not offline.
const failing = problem(500, 'server_error', 'Server error');
const screens = [
  {
    name: 'the list',
    url: '/visits',
    loading: 'Loading your visits',
    failed: 'We couldn’t load your visits. Nothing about them has changed.',
  },
  {
    name: 'the visit',
    url: '/visits/v1',
    loading: 'Loading this visit',
    failed: 'We couldn’t load this visit. Nothing about it has changed.',
  },
  {
    name: 'the customer’s days',
    url: '/visits/v1/move',
    loading: 'Loading the open days',
    failed: 'We couldn’t load the open days. Your visit hasn’t changed.',
  },
  {
    name: 'the pro’s days',
    url: '/visits/v1/reschedule',
    loading: 'Loading your days',
    failed: 'We couldn’t load your days. Your visit hasn’t changed.',
  },
  {
    name: 'the chat',
    url: '/visits/v1/assistant',
    loading: 'Loading your chat',
    failed: 'We couldn’t load your chat. Nothing about your visit has changed.',
  },
];

it.each(screens)(
  '$name: a request that fails in a background page shows the loading blocks, not offline, then the error once in front',
  async ({ url, loading, failed }) => {
    const { calls } = fakeApi({
      'GET /visits': failing,
      'GET /visits/v1': failing,
      'GET /visits/v1/move-options': failing,
      'GET /visits/v1/assistant/messages': failing,
      'GET /notifications': failing,
    });
    focusManager.setFocused(false);
    setSession({ token: 'tok', user: morgan });
    await renderRouter('./src/app', { initialUrl: url });

    // The first try failed and the retry waits for the page to come back to the front.
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByLabelText(loading)).toBeOnTheScreen();
    expect(screen.queryByText(/^You’re offline/)).toBeNull();

    await act(async () => focusManager.setFocused(true));

    expect(await screen.findByText(failed)).toBeOnTheScreen();
    expect(screen.queryByText(/^You’re offline/)).toBeNull();
  },
);

it('says the visits never loaded offline show up with signal, and asks nothing of the API', async () => {
  const { calls } = fakeApi({ 'GET /visits': { status: 200, body: { data: [visit()] } } });
  onlineManager.setOnline(false);
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits' });

  expect(
    await screen.findByText('You’re offline. Your visits show up when you have signal.'),
  ).toBeOnTheScreen();
  expect(calls).toEqual([]);
});

it('takes online and offline from NetInfo on iOS and Android', () => {
  watchOnline();
  const listener = jest.mocked(NetInfo.addEventListener).mock.calls.at(-1)?.[0];

  listener?.({ isConnected: false } as NetInfoState);
  expect(onlineManager.isOnline()).toBe(false);
  listener?.({ isConnected: true } as NetInfoState);
  expect(onlineManager.isOnline()).toBe(true);
});
