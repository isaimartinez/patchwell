import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { act, renderRouter, screen } from 'expo-router/testing-library';

import { clockTime, watchOnline } from '@/query';
import { setSession } from '@/session';
import { fakeApi, morgan, visit } from '@/testing/fake-api';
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

it('takes online and offline from NetInfo on iOS and Android', () => {
  watchOnline();
  const listener = jest.mocked(NetInfo.addEventListener).mock.calls.at(-1)?.[0];

  listener?.({ isConnected: false } as NetInfoState);
  expect(onlineManager.isOnline()).toBe(false);
  listener?.({ isConnected: true } as NetInfoState);
  expect(onlineManager.isOnline()).toBe(true);
});
