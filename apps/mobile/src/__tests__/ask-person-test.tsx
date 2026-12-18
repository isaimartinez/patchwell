import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import type { Visit } from '@/api/types';
import { setSession } from '@/session';
import {
  type Call,
  fakeApi,
  morgan,
  problem,
  type Reply,
  visit,
  withAssistant,
} from '@/testing/fake-api';
import { brand } from '@/brand';

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
});

async function openAndAsk(...handoff: Reply[]) {
  return openWith(visit(), ...handoff);
}

async function openWith(now: Visit, ...handoff: Reply[]) {
  const api = fakeApi({
    'GET /visits/v1': { status: 200, body: { data: now } },
    'POST /visits/v1/handoff': handoff,
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Ask for a person' }));
  return api;
}

const sheet = () => within(screen.getByTestId('ask-person-sheet'));
const sheetGone = () => waitFor(() => expect(screen.queryByTestId('ask-person-sheet')).toBeNull());
const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST');

it('asks first, and "Not now" sends nothing', async () => {
  const { calls } = await openAndAsk({ status: 201, body: { data: {} } });

  expect(sheet().getByText('Ask for a person?')).toBeOnTheScreen();
  expect(
    sheet().getByText(
      `Someone from ${brand.config.strings.personTeam} will see this visit, so you won’t have to repeat it. The visit stays as it is.`,
    ),
  ).toBeOnTheScreen();
  await fireEvent.press(sheet().getByRole('button', { name: 'Not now' }));

  await sheetGone();
  expect(posts(calls)).toEqual([]);
});

it('says the person sees the chat with the assistant too, when the customer can write to it', async () => {
  await openWith(withAssistant(), { status: 201, body: { data: {} } });

  expect(
    sheet().getByText(
      `Someone from ${brand.config.strings.personTeam} will see this visit and your chat with the assistant, so you won’t have to repeat it. The visit stays as it is.`,
    ),
  ).toBeOnTheScreen();
});

it('records the request with a key, says a person will read it, and confirms with a haptic', async () => {
  const { calls } = await openAndAsk({ status: 201, body: { data: {} } });

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(
    await screen.findByText('Done. A person will read this. The visit stays as it is.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/hour|minute|today|soon/i)).toBeNull();
  await sheetGone();
  expect(screen.getByRole('button', { name: 'A person has this visit' })).toBeDisabled();
  const [post] = posts(calls);
  expect(post).toMatchObject({ path: '/visits/v1/handoff', body: { reason: 'asked_for_person' } });
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});

it('retries a lost response with the same key', async () => {
  const { calls } = await openAndAsk('network', { status: 201, body: { data: {} } });

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(
    await screen.findByText(
      'Done. A person will read this. The visit stays as it is.',
      {},
      { timeout: 3000 },
    ),
  ).toBeOnTheScreen();
  const keys = posts(calls).map((call) => call.headers['Idempotency-Key']);
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});

it('says what still stands when it fails, with a haptic, and a new tap gets a new key', async () => {
  const { calls } = await openAndAsk(problem(500, 'server_error', 'Server error'), {
    status: 201,
    body: { data: {} },
  });

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(
    await sheet().findByText('We couldn’t send that. The visit stays as it is. Try again.'),
  ).toBeOnTheScreen();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(
    await screen.findByText('Done. A person will read this. The visit stays as it is.'),
  ).toBeOnTheScreen();
  const keys = posts(calls).map((call) => call.headers['Idempotency-Key']);
  expect(keys).toHaveLength(2);
  expect(keys[1]).not.toBe(keys[0]);
});

it('cannot be closed or tapped again while it is sending', async () => {
  const { calls } = await openAndAsk('never');

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(await sheet().findByRole('button', { name: 'Sending…' })).toBeDisabled();
  expect(sheet().getByRole('button', { name: 'Not now' })).toBeDisabled();
  await fireEvent.press(screen.getByTestId('ask-person-veil'));
  expect(screen.getByTestId('ask-person-sheet')).toBeOnTheScreen();
  expect(posts(calls)).toHaveLength(1);
});

it('keeps the key when no answer came back, even when tried again by hand', async () => {
  const { calls } = await openAndAsk('network', 'network', 'network', {
    status: 201,
    body: { data: {} },
  });

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));
  expect(
    await sheet().findByText('We couldn’t send that. The visit stays as it is. Try again.'),
  ).toBeOnTheScreen();
  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(
    await screen.findByText('Done. A person will read this. The visit stays as it is.'),
  ).toBeOnTheScreen();
  const keys = posts(calls).map((call) => call.headers['Idempotency-Key']);
  expect(keys).toHaveLength(4);
  expect(new Set(keys).size).toBe(1);
});

it('shows the visit as it is now when the API answers 409, and says why', async () => {
  const now = visit({
    status: 'cancelled',
    notice: { code: 'cancelled', label: 'Cancelled' },
    allowed_actions: [],
  });
  await openAndAsk({
    ...problem(409, 'visit_changed', 'This visit changed. Nothing was sent.'),
    body: {
      title: 'This visit changed. Nothing was sent.',
      status: 409,
      code: 'visit_changed',
      visit: now,
    },
  });

  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(await screen.findByText('This visit changed. Nothing was sent.')).toBeOnTheScreen();
  await sheetGone();
  expect(screen.getByText('Cancelled')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Ask for a person' })).toBeNull();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it('says offline that it needs signal to send, true whether or not it was sent', async () => {
  await openAndAsk({ status: 201, body: { data: {} } });

  await act(async () => onlineManager.setOnline(false));

  expect(sheet().getByText('You’re offline, and this needs signal to send.')).toBeOnTheScreen();
  expect(sheet().getByRole('button', { name: 'Ask for a person' })).toBeDisabled();
});

// The router's test setup swaps Reanimated for its mock, which jumps straight to each target. So
// these check the first frame of the sheet. motion-test.tsx checks the timing and the press.

it('slides the sheet up 8 px as it enters', async () => {
  await openAndAsk({ status: 201, body: { data: {} } });

  expect(screen.getByTestId('ask-person-sheet')).toHaveStyle({
    opacity: 0,
    transform: [{ translateY: 8 }],
  });
});

it('with reduced motion, the sheet only fades and the flow still works', async () => {
  mockReducedMotion = true;
  await openAndAsk({ status: 201, body: { data: {} } });

  expect(screen.getByTestId('ask-person-sheet')).toHaveStyle({
    opacity: 0,
    transform: [{ translateY: 0 }],
  });
  await fireEvent.press(sheet().getByRole('button', { name: 'Ask for a person' }));

  expect(
    await screen.findByText('Done. A person will read this. The visit stays as it is.'),
  ).toBeOnTheScreen();
});
