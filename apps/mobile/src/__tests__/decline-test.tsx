import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { Visit } from '@/api/types';
import { DeclineSheet } from '@/components/decline-sheet';
import { setSession } from '@/session';
import {
  type Call,
  conflict,
  fakeApi,
  lookingForPro,
  morgan,
  openProposal,
  problem,
  type Reply,
  withdrawn,
} from '@/testing/fake-api';
import { poll } from '@/theme/requests';

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ok = (data: Visit) => ({ status: 200, body: { data } });
const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST');

const declineLabel =
  'Thursday, January 14 stays booked. Dana leaves this visit and we look for someone else. We can’t be sure we’ll find one for that day.';
const lookingLabel =
  'We’re looking for another pro. You can change the date once one takes the visit.';
const lookingSentence =
  'You asked for another pro. Thursday, January 14 stays booked while we look for one.';
const nothingToDo = 'You don’t have to do anything. The new pro’s name will show up here.';
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';
const unsure =
  'We didn’t hear back about another pro, so the dates are locked. Tap “Ask for another pro” to send it again.';
const couldNotSave =
  'We couldn’t save that. Your Thursday, January 14 visit still stands. Try again, or ask for a person.';

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
});

/** Opens the visit and taps the screen's "Ask for another pro", which only opens the sheet. */
async function openSheet(...decline: Reply[]) {
  return openSheetOn([ok(openProposal())], ...decline);
}

async function openSheetOn(visits: Reply[], ...decline: Reply[]) {
  const api = fakeApi({
    'GET /visits/v1': visits,
    'POST /proposals/p1/decline': decline.length ? decline : ok(lookingForPro()),
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Ask for another pro' }));
  return api;
}

const sheet = () => within(screen.getByTestId('decline-sheet'));
const sheetGone = () => waitFor(() => expect(screen.queryByTestId('decline-sheet')).toBeNull());
const declineInSheet = () =>
  fireEvent.press(sheet().getByRole('button', { name: /^(Ask for another pro|Sending…)$/ }));

it('the first tap only opens a sheet that says what stays and what is not certain', async () => {
  const { calls } = await openSheet();

  expect(sheet().getByText('Ask for another pro?')).toBeOnTheScreen();
  expect(sheet().getByText(declineLabel)).toBeOnTheScreen();
  expect(sheet().getByRole('button', { name: 'Ask for another pro' })).toBeEnabled();
  expect(sheet().getByRole('button', { name: 'Keep Dana’s dates' })).toBeEnabled();
  expect(posts(calls)).toEqual([]);
});

it('"Keep Dana’s dates" closes the sheet and sends nothing', async () => {
  const { calls } = await openSheet();

  await fireEvent.press(sheet().getByRole('button', { name: 'Keep Dana’s dates' }));

  await sheetGone();
  expect(posts(calls)).toEqual([]);
  expect(screen.getByText('Dana can’t make Thursday, January 14')).toBeOnTheScreen();
});

it('the sheet’s button declines with a key, then shows the visit the API returned', async () => {
  const { calls } = await openSheet();

  await declineInSheet();

  expect(await screen.findByText('Looking for a pro')).toBeOnTheScreen();
  await sheetGone();
  expect(
    screen.getByText(
      'You asked for another pro. Thursday, January 14 stays booked while we look for one.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.getByText('Not yet')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Change the date' })).toBeDisabled();
  expect(screen.getByText(lookingLabel)).toBeOnTheScreen();
  expect(screen.queryByText('Dana can’t make Thursday, January 14')).toBeNull();
  const [post] = posts(calls);
  expect(post).toMatchObject({ path: '/proposals/p1/decline' });
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(posts(calls)).toHaveLength(1);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});

it('cannot be closed or tapped again while it is sending', async () => {
  const { calls } = await openSheet('never');

  await declineInSheet();

  expect(await sheet().findByRole('button', { name: 'Sending…' })).toBeDisabled();
  expect(sheet().getByRole('button', { name: 'Keep Dana’s dates' })).toBeDisabled();
  await fireEvent.press(screen.getByTestId('decline-veil'));
  expect(screen.getByTestId('decline-sheet')).toBeOnTheScreen();
  expect(posts(calls)).toHaveLength(1);
});

it('says the visit still stands when the server fails, and a new tap gets a new key', async () => {
  const { calls } = await openSheet(
    problem(500, 'server_error', 'Server error'),
    ok(lookingForPro()),
  );

  await declineInSheet();

  expect(await sheet().findByText(couldNotSave)).toBeOnTheScreen();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  await declineInSheet();

  expect(await screen.findByText('Looking for a pro')).toBeOnTheScreen();
  const keys = posts(calls).map((call) => call.headers['Idempotency-Key']);
  expect(keys).toHaveLength(2);
  expect(keys[1]).not.toBe(keys[0]);
});

it('draws the visit the 409 sent when the dates closed first', async () => {
  await openSheet(
    conflict('proposal_closed', 'These dates are closed, so nothing moved.', withdrawn()),
  );

  await declineInSheet();

  expect(await screen.findByText('These dates are closed, so nothing moved.')).toBeOnTheScreen();
  await sheetGone();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Ask for another pro' })).toBeNull();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it('says offline that it needs signal, with the button off', async () => {
  await openSheet();

  await act(async () => onlineManager.setOnline(false));

  expect(sheet().getByText('You’re offline, and this needs signal to send.')).toBeOnTheScreen();
  expect(sheet().getByRole('button', { name: 'Ask for another pro' })).toBeDisabled();
});

it('with reduced motion, the sheet only fades and the decline still works', async () => {
  mockReducedMotion = true;
  await openSheet();

  expect(screen.getByTestId('decline-sheet')).toHaveStyle({
    opacity: 0,
    transform: [],
  });
  await declineInSheet();

  expect(await screen.findByText('Looking for a pro')).toBeOnTheScreen();
});

it('names the pro by the first name the API sent', async () => {
  fakeApi({
    'GET /visits/v1': ok(openProposal({ pro: { name: 'Mary Ann R.', first_name: 'Mary Ann' } })),
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Ask for another pro' }));

  expect(sheet().getByRole('button', { name: 'Keep Mary Ann’s dates' })).toBeOnTheScreen();
});

it('draws "Looking for a pro": the tag, the date, the API’s sentence as plain text, then what to expect', async () => {
  await openSheet();

  await declineInSheet();
  await screen.findByText('Looking for a pro');
  await sheetGone();

  const order = ['Looking for a pro', 'Thursday, January 14', lookingSentence, nothingToDo].map(
    (text) => screen.getByText(text),
  );
  const all = screen.getAllByText(/./);
  const positions = order.map((node) => all.indexOf(node));
  expect(positions.every((at) => at >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  const boxes = screen.queryAllByRole('status');
  expect(boxes.some((box) => within(box).queryByText(lookingSentence))).toBe(false);
});

it('after no answer, keeps the key, says so without claiming the visit stands, and locks the dates', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openSheet(...lost, ok(lookingForPro()));

  await declineInSheet();

  expect(await sheet().findByText(noAnswer)).toBeOnTheScreen();
  expect(sheet().queryByText(couldNotSave)).toBeNull();
  await fireEvent.press(sheet().getByRole('button', { name: 'Keep Dana’s dates' }));
  await sheetGone();
  expect(screen.getByRole('radio', { name: 'Saturday, January 16' })).toBeDisabled();
  // No date can be picked now, so nothing asks for one, and the way out is named (#71).
  expect(screen.queryByRole('button', { name: /^(Pick a date first|Move to )/ })).toBeNull();
  expect(screen.getByText(unsure)).toBeOnTheScreen();
  expect(screen.queryByText(/^Pick one/)).toBeNull();
  // Offline that way out is off too, and says why.
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByRole('button', { name: 'Ask for another pro' })).toBeDisabled();
  expect(screen.getByText('This needs signal to send.')).toBeOnTheScreen();
  await act(async () => onlineManager.setOnline(true));
  expect(screen.queryByText('This needs signal to send.')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Ask for another pro' }));
  await declineInSheet();

  expect(await screen.findByText('Looking for a pro')).toBeOnTheScreen();
  const keys = posts(calls).map((call) => call.headers['Idempotency-Key']);
  expect(keys).toHaveLength(4);
  expect(new Set(keys).size).toBe(1);
});

it('after no answer, an accept that failed before it says nothing: only what is open now does', async () => {
  fakeApi({
    'GET /visits/v1': ok(openProposal()),
    'POST /proposals/p1/accept': problem(500, 'server_error', 'Server error'),
    'POST /proposals/p1/decline': ['network', 'network', 'network'],
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  await fireEvent.press(await screen.findByRole('radio', { name: 'Saturday, January 16' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Move to Saturday, January 16' }));
  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Ask for another pro' }));
  await declineInSheet();
  await sheet().findByText(noAnswer);
  await fireEvent.press(sheet().getByRole('button', { name: 'Keep Dana’s dates' }));
  await sheetGone();

  expect(screen.getByText(unsure)).toBeOnTheScreen();
  expect(screen.queryByText(couldNotSave)).toBeNull();
});

const noInsets = {
  frame: { x: 0, y: 0, width: 0, height: 0 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function Sheet({ visible, first, label }: { visible: boolean; first: string; label: string }) {
  return (
    <SafeAreaProvider initialMetrics={noInsets}>
      <DeclineSheet
        visible={visible}
        sending={false}
        failed={false}
        online
        proFirstName={first}
        declineLabel={label}
        failedLabel=""
        onConfirm={() => {}}
        onClose={() => {}}
      />
    </SafeAreaProvider>
  );
}

it('keeps its words while it fades out, even when the visit behind it changed', async () => {
  const { rerender } = await render(<Sheet visible first="Dana" label={declineLabel} />);

  await rerender(<Sheet visible={false} first="" label="" />);

  expect(screen.getByTestId('decline-sheet')).toBeOnTheScreen();
  expect(sheet().getByText(declineLabel)).toBeOnTheScreen();
  expect(sheet().getByRole('button', { name: 'Keep Dana’s dates' })).toBeOnTheScreen();
});

describe('checking the proposal', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const gets = (calls: Call[]) => calls.filter((call) => call.method === 'GET');

  it('goes on after the decline was saved, so the new pro shows when there is one', async () => {
    const { calls } = await openSheet();
    await declineInSheet();
    await screen.findByText('Looking for a pro');
    const before = gets(calls).length;

    await wait(poll.every);

    expect(gets(calls)).toHaveLength(before + 1);
  });

  it('closes the sheet when a check finds the proposal closed', async () => {
    const { calls } = await openSheetOn([ok(openProposal()), ok(withdrawn())]);
    expect(sheet().getByText(declineLabel)).toBeOnTheScreen();

    await wait(poll.every);

    expect(gets(calls)).toHaveLength(2);
    await sheetGone();
    expect(screen.queryByRole('button', { name: 'Ask for another pro' })).toBeNull();
    expect(posts(calls)).toEqual([]);
  });
});
