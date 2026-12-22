import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import type { Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import {
  type Answer,
  type Call,
  closedForChanges,
  conflict,
  fakeApi,
  morgan,
  movable,
  movedFromPicker,
  openDays,
  openProposal,
  pastCutoff,
  problem,
  type Reply,
} from '@/testing/fake-api';

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ok = (data: Visit) => ({ status: 200, body: { data } });
const days = (data = openDays()) => ({ status: 200, body: { data } });
const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST');
const optionReads = (calls: Call[]) =>
  calls.filter((call) => call.method === 'GET' && call.path === '/visits/v1/move-options');
const keys = (calls: Call[]) => posts(calls).map((call) => call.headers['Idempotency-Key']);

const intro =
  'These are the days Dana has open. Thursday, January 14 stays booked until you move it.';
const done = 'Done. Dana is coming Saturday, January 16.';
const stitch = 'Moved from Thursday, January 14 to Saturday, January 16';
const taken =
  'Saturday, January 16 was just taken. Your Thursday, January 14 visit still stands, so pick another when you’re ready.';
const couldNotSave =
  'We couldn’t save that. Your Thursday, January 14 visit still stands. Try again, or ask for a person.';
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.selectionAsync).mockClear();
});

type Routes = { now?: Visit; options?: Reply | Reply[]; move?: Reply | Reply[] };

function serve({ now = movable(), options = days(), move = ok(movedFromPicker()) }: Routes) {
  const api = fakeApi({
    'GET /visits/v1': ok(now),
    'GET /visits/v1/move-options': options,
    'POST /visits/v1/move': move,
    'GET /visits': { status: 200, body: { data: [now], meta: { next_cursor: null } } },
  });
  setSession({ token: 'tok', user: morgan });
  return api;
}

/** Opens the visit, then the picker from its "Change the date", as the customer would. */
async function openPicker(routes: Routes = {}) {
  const api = serve(routes);
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Change the date' }));
  await screen.findByRole('heading', { name: 'Pick a new date' });
  return api;
}

/** Opens the picker straight from a link, with nothing to go back to. */
async function openLink(routes: Routes = {}) {
  const api = serve(routes);
  await renderRouter('./src/app', { initialUrl: '/visits/v1/move' });
  await screen.findByRole('heading', { name: 'Pick a new date' });
  return api;
}

const move = () => screen.getByRole('button', { name: /^(Move to |Moving…|Pick a date first)/ });
const radio = (label: string) => screen.getByRole('radio', { name: label });
const pick = (label: string) => fireEvent.press(radio(label));

it('opens from the visit at its own address, and shows still blocks while the days load', async () => {
  await openPicker({ options: 'never' });

  expect(screen).toHavePathname('/visits/v1/move');
  expect(screen.getByLabelText('Loading the open days')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
});

it('lists the open days as a radio group, drawn from the API’s parts, under what stays booked', async () => {
  const { calls } = await openPicker();

  expect(await screen.findByText(intro)).toBeOnTheScreen();
  // A radio group is not an accessibility element of its own, so it is found by its name.
  const group = screen.getByLabelText('Open days');
  expect(group).toHaveProp('role', 'radiogroup');
  expect(within(group).getAllByRole('radio')).toHaveLength(3);
  const saturday = within(radio('Saturday, January 16'));
  expect(saturday.getByText('Sat')).toBeOnTheScreen();
  expect(saturday.getByText('16')).toBeOnTheScreen();
  expect(saturday.getByText('January')).toBeOnTheScreen();
  expect(optionReads(calls)).toHaveLength(1);
});

it('says when the pro has no open days, and what stays booked', async () => {
  await openPicker({ options: days([]) });

  expect(await screen.findByText('No open days')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Dana has no open days to move to right now. Thursday, January 14 stays booked.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Move to |Pick a date first)/ })).toBeNull();
});

it('asks for a date first, then names it on the button, with a pick haptic', async () => {
  await openPicker();
  await screen.findByText(intro);

  expect(move()).toHaveAccessibleName('Pick a date first');
  expect(move()).toBeDisabled();

  await pick('Saturday, January 16');

  expect(radio('Saturday, January 16')).toBeChecked();
  expect(within(radio('Saturday, January 16')).getByText('Picked')).toBeOnTheScreen();
  expect(move()).toHaveAccessibleName('Move to Saturday, January 16');
  expect(move()).toBeEnabled();
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it('says "Moving…" and turns the days off while the move is saving', async () => {
  const { calls } = await openPicker({ move: 'never' });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByRole('button', { name: 'Moving…' })).toBeDisabled();
  expect(radio('Monday, January 18')).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Moving…' }));
  expect(posts(calls)).toHaveLength(1);
});

it('moves with one key, goes back to the visit, and plays the stitch there once', async () => {
  const { calls } = await openPicker();
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1');
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '0%' });
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  const [post] = posts(calls);
  expect(post).toMatchObject({ path: '/visits/v1/move', body: { option_id: 'pd_16' } });
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(posts(calls)).toHaveLength(1);
  expect(optionReads(calls)).toHaveLength(1);

  // Back to the list and into the visit again: the move is not news any more.
  await fireEvent.press(screen.getByRole('button', { name: 'Visits' }));
  await fireEvent.press(await screen.findByRole('button', { name: /^Lawn mowing/ }));
  expect(await screen.findByRole('heading', { name: 'Saturday, January 16' })).toBeOnTheScreen();
  expect(screen.queryByText(done)).toBeNull();
  expect(screen.queryByLabelText(stitch)).toBeNull();
});

it('opened from a link, lands on the visit after the move', async () => {
  await openLink();
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1');
});

it('marks a day that filled up "Taken", keeps the list and the visit, and lets the customer pick another', async () => {
  const now = movable({ status_label: 'Still confirmed' });
  const { calls } = await openPicker({
    move: [
      conflict('option_unavailable', 'That day is not available.', now),
      ok(movedFromPicker()),
    ],
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(taken)).toBeOnTheScreen();
  const saturday = radio('Saturday, January 16, taken');
  expect(saturday).toBeDisabled();
  expect(saturday).not.toBeChecked();
  expect(within(saturday).getByText('Taken')).toBeOnTheScreen();
  expect(within(saturday).queryByText('January')).toBeNull();
  expect(radio('Monday, January 18')).toBeEnabled();
  expect(move()).toHaveAccessibleName('Pick a date first');
  expect(optionReads(calls)).toHaveLength(1);
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(now);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await pick('Monday, January 18');
  await fireEvent.press(move());

  await screen.findByText(done);
  expect(posts(calls).map((call) => call.body)).toEqual([
    { option_id: 'pd_16' },
    { option_id: 'pd_18' },
  ]);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('keeps the button in a bar under the scroll, in view before and after a day is picked (#71)', async () => {
  await openPicker();
  await screen.findByText(intro);

  const bar = within(screen.getByTestId('move-bar'));
  expect(bar.getByRole('button', { name: 'Pick a date first' })).toBeDisabled();
  expect(
    within(screen.getByTestId('move-scroll')).queryByRole('button', { name: /first/ }),
  ).toBeNull();

  await pick('Saturday, January 16');

  expect(bar.getByRole('button', { name: 'Move to Saturday, January 16' })).toBeEnabled();
});

it('shows no bar while there is no day to pick (#71)', async () => {
  await openPicker({ options: days([]) });

  await screen.findByText('No open days');
  expect(screen.queryByTestId('move-bar')).toBeNull();
});

it('the bar never gets shorter, so nothing it drops moves the days (#71)', async () => {
  await openPicker();
  await screen.findByText(intro);
  const layout = (height: number) => ({
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  });

  await fireEvent(screen.getByTestId('move-bar'), 'layout', layout(220));
  await fireEvent(screen.getByTestId('move-bar'), 'layout', layout(90));

  expect(StyleSheet.flatten(screen.getByTestId('move-bar').props.style)).toMatchObject({
    minHeight: 220,
  });
});

it('after a taken day, says so right above the button the customer just tapped', async () => {
  await openPicker({
    move: conflict('option_unavailable', 'That day is no longer open.', movable()),
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  await screen.findByText(taken);
  const bar = within(screen.getByTestId('move-bar'));
  expect(bar.getByText(taken)).toBeOnTheScreen();
  expect(bar.getByRole('button', { name: 'Pick a date first' })).toBeOnTheScreen();

  // A new pick keeps the sentence, which is still true, so the button does not jump (#60).
  await pick('Monday, January 18');
  expect(bar.getByText(taken)).toBeOnTheScreen();
  expect(move()).toHaveAccessibleName('Move to Monday, January 18');
});

it('drops the sentence about a date that no longer stands (#71)', async () => {
  await openPicker({
    move: conflict('option_unavailable', 'That day is no longer open.', movable()),
  });
  await screen.findByText(intro);
  await pick('Saturday, January 16');
  await fireEvent.press(move());
  await screen.findByText(taken);
  await pick('Monday, January 18');

  const friday = { date: '2027-01-15', label: 'Friday, January 15' };
  await act(async () =>
    queryClient.setQueryData(['visit', 'v1'], movable({ scheduled_date: friday })),
  );

  await screen.findByText(/Friday, January 15 stays booked until you move it/);
  expect(screen.queryByText(taken)).toBeNull();
});

it('with reduced motion, the sentence above the button only fades in', async () => {
  mockReducedMotion = true;
  await openPicker({
    move: conflict('option_unavailable', 'That day is no longer open.', movable()),
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  await screen.findByText(taken);
  // The note's own motion wraps it: the view right above the note that holds the sentence.
  const sentence = within(screen.getByTestId('move-bar')).getByText(taken);
  expect(sentence.parent?.parent).toHaveStyle({ opacity: 0, transform: [] });
});

it('when Dana proposed dates meanwhile, says so with the API’s reason instead of a taken day', async () => {
  await openPicker({
    move: conflict('option_unavailable', 'That day is not available.', openProposal()),
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText('Answer Dana’s dates first')).toBeOnTheScreen();
  expect(screen.queryByText(taken)).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));
  expect(screen).toHavePathname('/visits/v1');
});

it('when the visit can no longer move, says why with the API’s reason and offers the way back', async () => {
  await openPicker({
    options: conflict(
      'visit_not_movable',
      'This visit can no longer be changed.',
      closedForChanges(),
    ),
  });

  expect(await screen.findByText(pastCutoff)).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Move to |Pick a date first)/ })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));

  expect(screen).toHavePathname('/visits/v1');
  expect(await screen.findByRole('button', { name: 'Change the date' })).toBeDisabled();
  expect(screen.getByText(pastCutoff)).toBeOnTheScreen();
});

it('when the move finds the visit closed, takes the chips away and shows the title it sent', async () => {
  const now = movable({ allowed_actions: ['request_person'] });
  await openPicker({
    move: conflict('visit_not_movable', 'This visit can no longer be changed.', now),
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText('This visit can no longer be changed.')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByRole('button', { name: 'Back to the visit' })).toBeEnabled();
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(now);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it('after any other 409, shows its title, clears the pick and loads the days again', async () => {
  const { calls } = await openPicker({
    move: conflict(
      'visit_changed',
      'This visit changed while you were saving, so nothing moved.',
      movable(),
    ),
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(
    await screen.findByText('This visit changed while you were saving, so nothing moved.'),
  ).toBeOnTheScreen();
  expect(move()).toHaveAccessibleName('Pick a date first');
  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
  expect(screen.queryByText(taken)).toBeNull();
});

it('says the visit still stands when the server fails, and a new tap gets a new key', async () => {
  const { calls } = await openPicker({
    move: [problem(500, 'server_error', 'Server error'), ok(movedFromPicker())],
  });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();
  expect(radio('Saturday, January 16')).toBeChecked();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(2);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('after no answer, keeps the day and the key, locks the other days, and sends the same move again', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openPicker({ move: [...lost, ok(movedFromPicker())] });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(screen.queryByText(couldNotSave)).toBeNull();
  expect(radio('Saturday, January 16')).toBeChecked();
  expect(radio('Monday, January 18')).toBeDisabled();
  expect(move()).toHaveAccessibleName('Move to Saturday, January 16');
  expect(move()).toBeEnabled();

  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(4);
  expect(new Set(keys(calls)).size).toBe(1);
  expect(posts(calls).every((call) => call.body !== null && call.path === '/visits/v1/move')).toBe(
    true,
  );
});

it('after no answer, says so right above the button that sends it again', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  await openPicker({ move: lost });
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  await screen.findByText(noAnswer);
  const bar = within(screen.getByTestId('move-bar'));
  expect(bar.getByText(noAnswer)).toBeOnTheScreen();
  expect(bar.getByRole('button', { name: 'Move to Saturday, January 16' })).toBeEnabled();
});

it('after no answer, still sends the same move when the open days come back without that day', async () => {
  const [, ...later] = openDays();
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openPicker({
    options: [days(), days(later)],
    move: [...lost, ok(movedFromPicker())],
  });
  await screen.findByText(intro);
  await pick('Saturday, January 16');
  await fireEvent.press(move());
  await screen.findByText(noAnswer);

  // Coming back to the front reads the days again; the saved move left its day out.
  await act(() => queryClient.invalidateQueries({ queryKey: ['move-options', 'v1'] }));
  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
  await waitFor(() => expect(screen.queryByRole('radio', { name: /Monday/ })).toBeOnTheScreen());
  await waitFor(() =>
    expect(screen.queryByRole('radio', { name: 'Saturday, January 16' })).toBeNull(),
  );

  expect(move()).toHaveAccessibleName('Move to Saturday, January 16');
  expect(move()).toBeEnabled();
  await fireEvent.press(move());
  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(new Set(keys(calls)).size).toBe(1);
});

it('when the customer leaves while it saves, the move lands without taking them anywhere or playing later', async () => {
  let answer: (reply: Answer) => void = () => {};
  const held = () =>
    new Promise<Answer>((resolve) => {
      answer = resolve;
    });
  await openPicker({ move: held });
  await screen.findByText(intro);
  await pick('Saturday, January 16');
  await fireEvent.press(move());
  await screen.findByRole('button', { name: 'Moving…' });

  await fireEvent.press(screen.getByRole('button', { name: 'Visit' }));
  expect(await screen.findByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
  // One move at a time: the picker does not open again while this one is out.
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Change the date' })).toBeDisabled(),
  );

  await act(async () => answer(ok(movedFromPicker())));

  expect(await screen.findByRole('heading', { name: 'Saturday, January 16' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1');
  expect(screen.queryByText(done)).toBeNull();
  await act(() => router.navigate('/visits'));
  await act(() => router.navigate('/visits/v1'));
  await screen.findByRole('heading', { name: 'Saturday, January 16' });
  expect(screen.queryByText(done)).toBeNull();
});

it('after the move, lands on that visit even when the picker was opened over another screen', async () => {
  serve({});
  await renderRouter('./src/app', { initialUrl: '/visits' });
  await act(() => router.push('/visits/v1/move'));
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1');
});

it('says a visit that is not theirs is not available, with no retry that cannot work', async () => {
  await openLink({ options: problem(404, 'not_found', 'Not found') });

  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));
  expect(screen).toHavePathname('/visits');
});

it('tells a pro who opens the picker from a link what the API says, and the way back', async () => {
  await openLink({
    options: problem(403, 'wrong_role', 'This is not available to you.'),
  });

  expect(await screen.findByText('This is not available to you.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));
  expect(screen).toHavePathname('/visits/v1');
});

it('says the days could not load, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  await openPicker({ options: [failed, failed, failed, days()] });

  expect(
    await screen.findByText('We couldn’t load the open days. Your visit hasn’t changed.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText(intro)).toBeOnTheScreen();
});

it('offline, keeps the days on screen with one offline note and turns the move off', async () => {
  await openPicker();
  await screen.findByText(intro);
  await pick('Saturday, January 16');

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(move()).toBeDisabled();
  expect(radio('Monday, January 18')).toBeDisabled();
});

it('offline with nothing loaded, says the days show up with signal and asks nothing', async () => {
  onlineManager.setOnline(false);
  const { calls } = serve({});
  await renderRouter('./src/app', { initialUrl: '/visits/v1/move' });

  expect(
    await screen.findByText('You’re offline. The open days show up when you have signal.'),
  ).toBeOnTheScreen();
  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(calls).toEqual([]);
});

it('goes back to the visit from the top bar without moving anything', async () => {
  const { calls } = await openPicker();
  await screen.findByText(intro);

  await fireEvent.press(screen.getByRole('button', { name: 'Visit' }));

  expect(screen).toHavePathname('/visits/v1');
  expect(await screen.findByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
  expect(posts(calls)).toHaveLength(0);
});

it('asks for the open days again each time it opens, so a day filled meanwhile is gone', async () => {
  const [, ...later] = openDays();
  const { calls } = await openPicker({ options: [days(), days(later)] });
  await screen.findByText(intro);
  expect(radio('Saturday, January 16')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Visit' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Change the date' }));

  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
  await waitFor(() =>
    expect(screen.queryByRole('radio', { name: 'Saturday, January 16' })).toBeNull(),
  );
  expect(radio('Monday, January 18')).toBeOnTheScreen();
});

// The router's test setup swaps Reanimated for its mock, which reports the first frame. motion-test.tsx
// checks the timing.
it('with reduced motion, the move still saves, and the stitch is drawn while the new date fades in', async () => {
  mockReducedMotion = true;
  await openPicker();
  await screen.findByText(intro);

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.getByTestId('stitch-new')).toHaveStyle({ opacity: 0 });
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});
