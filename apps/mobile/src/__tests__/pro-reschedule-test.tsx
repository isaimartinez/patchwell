import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Platform, StyleSheet } from 'react-native';

import type { MoveOption, OfferLimit, RescheduleReason, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import { reschedule } from '@/theme/requests';
import {
  type Call,
  conflict,
  dana,
  datesSent,
  fakeApi,
  limitLabel,
  morgan,
  movedByPro,
  offerLimit,
  problem,
  proDays,
  proVisit,
  reasons,
  type Reply,
  visit,
} from '@/testing/fake-api';

// "Change the date" (#17, step 10): the pro moves the visit to a day inside the customer's window.

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
// The test renderer keeps only host elements, and the real wrapper keeps `behavior` off its View.
// This one is a plain View that keeps every prop, so the test can read what the screen asked for.
jest.mock('react-native/Libraries/Components/Keyboard/KeyboardAvoidingView', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: (props: object) => createElement(View, { testID: 'keyboard-avoiding', ...props }),
  };
});
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ok = (data: Visit) => ({ status: 200, body: { data } });
const page = (data: unknown[]) => ({ status: 200, body: { data, meta: { next_cursor: null } } });
const days = (
  data: MoveOption[] = proDays(),
  why: RescheduleReason[] = reasons(),
  offer: OfferLimit = offerLimit(),
) => ({
  status: 200,
  body: { data, meta: { reasons: why, offer } },
});
const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST');
const keys = (calls: Call[]) => posts(calls).map((call) => call.headers['Idempotency-Key']);
const optionReads = (calls: Call[]) =>
  calls.filter((call) => call.method === 'GET' && call.path === '/visits/v1/move-options');

const hint = 'Morgan already agreed to these days, so it moves right away.';
const line = 'This moves right away. Morgan will see your reason.';
const done = 'Done. You moved it to Friday, January 15.';
const told = 'Morgan was told why.';
const stitch = 'Moved from Thursday, January 14 to Friday, January 15';
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';
// The pro's own words: the pro has no "Ask for a person".
const couldNotSave =
  'We couldn’t save that. Your Thursday, January 14 visit still stands. Try again.';
const closedLabel = 'Changes closed at 12:00 pm on Thursday, January 14. Support can still help.';

/** Row 1 past the cutoff: both ways blocked with the API's reason. */
const closed = () =>
  proVisit({
    allowed_actions: [],
    blocked_actions: [
      { action: 'move_inside_window', code: 'past_cutoff', label: closedLabel },
      { action: 'propose_dates', code: 'past_cutoff', label: closedLabel },
    ],
  });

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.selectionAsync).mockClear();
});

type Routes = {
  now?: Visit;
  options?: Reply | Reply[];
  move?: Reply | Reply[];
  offer?: Reply | Reply[];
};

function serve({
  now = proVisit(),
  options = days(),
  move = ok(movedByPro('pro')),
  offer = { status: 201, body: { data: datesSent() } },
}: Routes) {
  const api = fakeApi({
    'GET /visits/v1': ok(now),
    'GET /visits/v1/move-options': options,
    'POST /visits/v1/move': move,
    'POST /visits/v1/proposals': offer,
    'GET /visits': page([now]),
    'GET /notifications': page([]),
  });
  setSession({ token: 'tok', user: dana });
  return api;
}

/** Opens the visit, then "Change the date" from its "I can't make …", as the pro would. */
async function openPicker(routes: Routes = {}) {
  const api = serve(routes);
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  await fireEvent.press(
    await screen.findByRole('button', { name: 'I can’t make Thursday, January 14' }),
  );
  await screen.findByRole('heading', { name: 'Change the date' });
  return api;
}

/** Opens the picker from a link, with nothing to go back to. */
async function openLink(routes: Routes = {}) {
  const api = serve(routes);
  await renderRouter('./src/app', { initialUrl: '/visits/v1/reschedule' });
  await screen.findByRole('heading', { name: 'Change the date' });
  return api;
}

const send = () =>
  screen.getByRole('button', {
    name: /^(Move to |Moving…|Offer |Sending…|Pick a date first|Pick a reason first|Add a note first)/,
  });
const radio = (label: string) => screen.getByRole('radio', { name: label });
const note = () => screen.getByLabelText(/^Note for Morgan/);

/** Picks Friday and a reason, and writes a note if one is given. */
async function fillIn(reason = 'Bad weather', text?: string) {
  await fireEvent.press(radio('Friday, January 15'));
  await fireEvent.press(radio(reason));
  if (text !== undefined) await fireEvent.changeText(note(), text);
}

it('opens from the visit at its own address, and shows still blocks while the days load', async () => {
  await openPicker({ options: 'never' });

  expect(screen).toHavePathname('/visits/v1/reschedule');
  expect(screen.getByLabelText('Loading your days')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
});

it('lists the days inside Morgan’s window, the reasons the API sent and the note', async () => {
  const why = reasons().map((reason) =>
    reason.code === 'weather' ? { ...reason, label: 'Storm' } : reason,
  );
  const { calls } = await openPicker({ options: days(proDays(), why) });

  expect(await screen.findByText(hint)).toBeOnTheScreen();
  const inside = screen.getByLabelText('Inside Morgan’s window');
  expect(inside).toHaveProp('role', 'radiogroup');
  expect(within(inside).getAllByRole('radio')).toHaveLength(1);
  const friday = within(radio('Friday, January 15'));
  expect(friday.getByText('Fri')).toBeOnTheScreen();
  expect(friday.getByText('15')).toBeOnTheScreen();
  // Days outside the window are not part of the window's radio group.
  expect(screen.queryByRole('radio', { name: 'Saturday, January 16' })).toBeNull();

  const what = screen.getByLabelText('What happened?');
  expect(what).toHaveProp('role', 'radiogroup');
  expect(
    within(what)
      .getAllByRole('radio')
      .map((option) => option.props.accessibilityLabel),
  ).toEqual(['Storm', 'Equipment problem', 'Health', 'Running behind', 'Can’t get in', 'Other']);
  expect(screen.queryByRole('radio', { name: 'Bad weather' })).toBeNull();

  expect(screen.getByLabelText('Note for Morgan (optional)')).toHaveProp(
    'maxLength',
    reschedule.noteLength,
  );
  expect(reschedule.noteLength).toBe(280);
  expect(screen.queryByText(line)).toBeNull();
  expect(optionReads(calls)).toHaveLength(1);
});

it('asks what happened first, above every day, and leaves the note for last (#71)', async () => {
  await openPicker();
  await screen.findByText(otherHint);

  const parts = screen.getAllByLabelText(
    /^(What happened\?|Inside Morgan’s window|Other days|Note for Morgan \(optional\))$/,
  );
  expect(parts.map((part) => part.props['aria-label'])).toEqual([
    'What happened?',
    'Inside Morgan’s window',
    'Other days',
    'Note for Morgan (optional)',
  ]);
});

it('names what is missing on the button, one step at a time, then the move', async () => {
  await openPicker();
  await screen.findByText(hint);

  expect(send()).toHaveAccessibleName('Pick a reason first');
  expect(send()).toBeDisabled();

  await fireEvent.press(radio('Other'));
  expect(radio('Other')).toBeChecked();
  expect(send()).toHaveAccessibleName('Pick a date first');
  expect(send()).toBeDisabled();

  await fireEvent.press(radio('Friday, January 15'));
  expect(radio('Friday, January 15')).toBeChecked();
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Note for Morgan')).toBeOnTheScreen();
  expect(send()).toHaveAccessibleName('Add a note first');
  expect(send()).toBeDisabled();
  expect(screen.queryByText(line)).toBeNull();

  await fireEvent.changeText(note(), '   ');
  expect(send()).toHaveAccessibleName('Add a note first');

  await fireEvent.changeText(note(), 'The street is flooded.');
  expect(send()).toHaveAccessibleName('Move to Friday, January 15');
  expect(send()).toBeEnabled();
  expect(screen.getByText(line)).toBeOnTheScreen();

  await fireEvent.changeText(note(), '');
  await fireEvent.press(radio('Bad weather'));
  expect(screen.getByLabelText('Note for Morgan (optional)')).toBeOnTheScreen();
  expect(send()).toHaveAccessibleName('Move to Friday, January 15');
  // Only picking a date buzzes.
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it('asks for a note for any reason the API marks note_required, whatever its code', async () => {
  const why = reasons().map((reason) => ({
    ...reason,
    note_required: reason.code === 'health',
  }));
  await openPicker({ options: days(proDays(), why) });
  await screen.findByText(hint);

  await fireEvent.press(radio('Friday, January 15'));
  await fireEvent.press(radio('Health'));
  expect(screen.getByLabelText('Note for Morgan')).toBeOnTheScreen();
  expect(send()).toHaveAccessibleName('Add a note first');
  expect(send()).toBeDisabled();

  await fireEvent.press(radio('Other'));
  expect(screen.getByLabelText('Note for Morgan (optional)')).toBeOnTheScreen();
  expect(send()).toHaveAccessibleName('Move to Friday, January 15');
});

it('moves with one key, the reason and the note, then plays the stitch and "Done" on the visit once', async () => {
  const { calls } = await openPicker();
  await screen.findByText(hint);

  await fillIn('Bad weather', '  Heavy rain all Thursday. ');
  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: done })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1');
  expect(screen.getByText(told)).toBeOnTheScreen();
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '0%' });
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  const [post] = posts(calls);
  expect(post).toMatchObject({
    path: '/visits/v1/move',
    body: { option_id: 'pd_15', reason: 'weather', note: 'Heavy rain all Thursday.' },
  });
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(posts(calls)).toHaveLength(1);

  // Back to the list and into the visit again: the move is not news any more.
  await fireEvent.press(screen.getByRole('button', { name: 'Visits' }));
  await fireEvent.press(await screen.findByRole('button', { name: /^Lawn mowing/ }));
  expect(
    await screen.findByRole('heading', { name: 'You moved it to Friday, January 15' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(done)).toBeNull();
  expect(screen.queryByText(told)).toBeNull();
});

it('after the move, opening the picker and going back without moving no longer says "Done"', async () => {
  await openPicker();
  await screen.findByText(hint);
  await fillIn();
  await fireEvent.press(send());
  await screen.findByRole('heading', { name: done });

  await fireEvent.press(screen.getByRole('button', { name: 'I can’t make Friday, January 15' }));
  await screen.findByText(hint);
  await fireEvent.press(screen.getByRole('button', { name: 'Visit' }));

  expect(
    await screen.findByRole('heading', { name: 'You moved it to Friday, January 15' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(done)).toBeNull();
  expect(screen.queryByText(told)).toBeNull();
});

it('sends no note when the optional one is left empty', async () => {
  const { calls } = await openPicker();
  await screen.findByText(hint);

  await fillIn('Health', '  ');
  await fireEvent.press(send());

  await screen.findByRole('heading', { name: done });
  expect(posts(calls)[0]?.body).toEqual({ option_id: 'pd_15', reason: 'health', note: null });
});

it('says "Moving…" and turns everything off while the move is saving', async () => {
  const { calls } = await openPicker({ move: 'never' });
  await screen.findByText(hint);

  await fillIn();
  await fireEvent.press(send());

  expect(await screen.findByRole('button', { name: 'Moving…' })).toBeDisabled();
  expect(radio('Friday, January 15')).toBeDisabled();
  expect(radio('Health')).toBeDisabled();
  expect(note()).toHaveProp('editable', false);
  await fireEvent.press(screen.getByRole('button', { name: 'Moving…' }));
  expect(posts(calls)).toHaveLength(1);
});

it('after no answer, keeps the day, the reason, the note and the key, and sends the same move again', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openPicker({ move: [...lost, ok(movedByPro('pro'))] });
  await screen.findByText(hint);

  await fillIn('Bad weather', 'Heavy rain all Thursday.');
  await fireEvent.press(send());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(screen.queryByText(couldNotSave)).toBeNull();
  expect(radio('Friday, January 15')).toBeChecked();
  expect(radio('Bad weather')).toBeChecked();
  expect(radio('Health')).toBeDisabled();
  expect(note()).toHaveProp('editable', false);
  expect(send()).toHaveAccessibleName('Move to Friday, January 15');
  expect(send()).toBeEnabled();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: done })).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(4);
  expect(new Set(keys(calls)).size).toBe(1);
  expect(posts(calls).map((call) => call.body)).toEqual(
    Array(4).fill({ option_id: 'pd_15', reason: 'weather', note: 'Heavy rain all Thursday.' }),
  );
});

it('shows the API’s note error under the field from a 422, and sends the fix with a new key', async () => {
  const message = 'Keep the note to 280 characters or fewer.';
  const invalid = {
    ...problem(422, 'validation_failed', 'Some of the data is not valid.'),
    body: {
      title: 'Some of the data is not valid.',
      status: 422,
      code: 'validation_failed',
      errors: { note: [message] },
    },
  };
  const { calls } = await openPicker({ move: [invalid, ok(movedByPro('pro'))] });
  await screen.findByText(hint);

  await fillIn('Other', 'Too long, as the API says.');
  await fireEvent.press(send());

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(screen.queryByText(couldNotSave)).toBeNull();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  expect(note()).toHaveProp('editable', true);
  expect(radio('Friday, January 15')).toBeChecked();

  await fireEvent.changeText(note(), 'Shorter.');
  expect(screen.queryByText(message)).toBeNull();
  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: done })).toBeOnTheScreen();
  expect(posts(calls)[1]?.body).toEqual({ option_id: 'pd_15', reason: 'other', note: 'Shorter.' });
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('marks a day that filled up "Taken", keeps the reason, and lets the pro pick another', async () => {
  const wide = proDays().map((day) => (day.id === 'pd_16' ? { ...day, inside_window: true } : day));
  const now = proVisit({ status_label: 'Still confirmed' });
  const { calls } = await openPicker({
    options: days(wide),
    move: [
      conflict('option_unavailable', 'That day is not available.', now),
      ok(movedByPro('pro')),
    ],
  });
  await screen.findByText(hint);

  await fillIn('Bad weather');
  await fireEvent.press(send());

  expect(
    await screen.findByText(
      'Friday, January 15 was just taken. Your Thursday, January 14 visit still stands, so pick another when you’re ready.',
    ),
  ).toBeOnTheScreen();
  const friday = radio('Friday, January 15, taken');
  expect(friday).toBeDisabled();
  expect(within(friday).getByText('Taken')).toBeOnTheScreen();
  expect(radio('Bad weather')).toBeChecked();
  expect(send()).toHaveAccessibleName('Pick a date first');
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(now);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  // The API says the same for a full day, a day out of range or a bad id: ask for the days again.
  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));

  await fireEvent.press(radio('Saturday, January 16'));
  await fireEvent.press(send());

  await screen.findByRole('heading', { name: done });
  expect(posts(calls).map((call) => (call.body as { option_id: string }).option_id)).toEqual([
    'pd_15',
    'pd_16',
  ]);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('drops a day that was not available once the days load again without it', async () => {
  const gone = proDays().filter((day) => day.id !== 'pd_15');
  await openPicker({
    options: [days(), days(gone)],
    move: conflict('option_unavailable', 'That day is not available.', proVisit()),
  });
  await screen.findByText(hint);

  await fillIn();
  await fireEvent.press(send());

  expect(await screen.findByText(/^Friday, January 15 was just taken\./)).toBeOnTheScreen();
  await waitFor(() =>
    expect(screen.queryByRole('radio', { name: /^Friday, January 15/ })).toBeNull(),
  );
  expect(radio('Bad weather')).toBeChecked();
});

it('past the cutoff, says why with the API’s reason and offers the way back', async () => {
  await openPicker({
    options: conflict('visit_not_movable', 'This visit can no longer be changed.', closed()),
  });

  expect(await screen.findByText(closedLabel)).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Move to |Pick a)/ })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));

  expect(screen).toHavePathname('/visits/v1');
  expect(
    await screen.findByRole('button', { name: 'I can’t make Thursday, January 14' }),
  ).toBeDisabled();
});

it('when the move finds the visit closed, takes the days away and shows the API’s reason', async () => {
  await openPicker({
    move: conflict('visit_not_movable', 'This visit can no longer be changed.', closed()),
  });
  await screen.findByText(hint);

  await fillIn();
  await fireEvent.press(send());

  expect(await screen.findByText(closedLabel)).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByRole('button', { name: 'Back to the visit' })).toBeEnabled();
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(closed());
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it.each([
  ['approval_required', 'This day is outside the customer’s window, so it needs their answer.'],
  ['visit_changed', 'This visit changed while you were saving, so nothing moved.'],
])(
  'after a 409 %s, shows its title, clears the day and loads the days again',
  async (code, title) => {
    const { calls } = await openPicker({ move: conflict(code, title, proVisit()) });
    await screen.findByText(hint);

    await fillIn();
    await fireEvent.press(send());

    expect(await screen.findByText(title)).toBeOnTheScreen();
    expect(send()).toHaveAccessibleName('Pick a date first');
    await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
  },
);

it.each([
  ['visit_changed', 'This visit changed while you were saving, so nothing moved.', []],
  [
    'approval_required',
    'This day is outside the customer’s window, so it needs their answer.',
    proDays().filter((day) => !day.inside_window),
  ],
])(
  'after a 409 %s, keeps its title on screen when the days come back without any inside the window',
  async (code, title, left) => {
    const { calls } = await openPicker({
      options: [days(), days(left)],
      move: conflict(code, title, proVisit()),
    });
    await screen.findByText(hint);

    await fillIn();
    await fireEvent.press(send());

    await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
    await waitFor(() => expect(screen.queryByText(hint)).toBeNull());
    expect(screen.getByText(title)).toBeOnTheScreen();
  },
);

it('shows a customer who opens the pro’s address that it is not theirs, and asks nothing', async () => {
  fakeApi({
    'GET /visits/v1': ok(visit({ allowed_actions: ['change_date', 'request_person'] })),
    'GET /visits/v1/move-options': days(),
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1/reschedule' });

  expect(await screen.findByText('This isn’t available to you.')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByText(/’s window/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));
  expect(screen).toHavePathname('/visits/v1');
});

it('uses the API’s reason when the visit sends one for neither way being open', async () => {
  await openLink({ now: datesSent(), options: days() });

  expect(await screen.findByText('Your dates are waiting for Morgan')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
});

it('keeps the note and the button above the iOS keyboard', async () => {
  await openPicker();
  await screen.findByText(hint);
  await fillIn();

  const wrapper = screen.getByTestId('keyboard-avoiding');
  expect(wrapper).toHaveProp('behavior', 'padding');
  expect(within(wrapper).getByLabelText(/^Note for Morgan/)).toBeOnTheScreen();
  expect(within(wrapper).getByRole('button', { name: 'Move to Friday, January 15' })).toBeEnabled();
});

it('after a 403 with no visit on the offer, says the date still stands in the pro’s words', async () => {
  await openPicker({ offer: problem(403, 'wrong_role', 'This is not available to you.') });
  await screen.findByText(hint);

  await fireEvent.press(screen.getByRole('button', { name: 'Saturday, January 16' }));
  await fireEvent.press(radio('Equipment problem'));
  await fireEvent.press(send());

  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();
  expect(screen.queryByText(/ask for a person/)).toBeNull();
});

it('says the visit still stands when the server fails, and a new tap gets a new key', async () => {
  const { calls } = await openPicker({
    move: [problem(500, 'server_error', 'Server error'), ok(movedByPro('pro'))],
  });
  await screen.findByText(hint);

  await fillIn();
  await fireEvent.press(send());

  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();
  expect(radio('Friday, January 15')).toBeChecked();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: done })).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(2);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('says when the pro has no days with room, and what stays booked', async () => {
  await openPicker({ options: days([]) });

  expect(await screen.findByText('No days with room')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'You have no days with room to move it to right now. Thursday, January 14 stays booked.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Move to |Pick a)/ })).toBeNull();
});

it('says the days could not load, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  await openPicker({ options: [failed, failed, failed, days()] });

  expect(
    await screen.findByText('We couldn’t load your days. Your visit hasn’t changed.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText(hint)).toBeOnTheScreen();
});

it('offline, keeps the days on screen with one offline note and turns everything off', async () => {
  await openPicker();
  await screen.findByText(hint);
  await fillIn();

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(send()).toBeDisabled();
  expect(radio('Friday, January 15')).toBeDisabled();
  expect(radio('Health')).toBeDisabled();
  expect(note()).toHaveProp('editable', false);
});

it('offline with nothing loaded, says the days show up with signal and asks nothing', async () => {
  onlineManager.setOnline(false);
  const { calls } = serve({});
  await renderRouter('./src/app', { initialUrl: '/visits/v1/reschedule' });

  expect(
    await screen.findByText('You’re offline. Your days show up when you have signal.'),
  ).toBeOnTheScreen();
  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(calls).toEqual([]);
});

it('says a visit that is not theirs is not available, with no retry that cannot work', async () => {
  await openLink({ options: problem(404, 'not_found', 'Not found') });

  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));
  expect(screen).toHavePathname('/visits');
});

it('tells a pro the API turns away what it says, and the way back', async () => {
  await openLink({ options: problem(403, 'wrong_role', 'This is not available to you.') });

  expect(await screen.findByText('This is not available to you.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));
  expect(screen).toHavePathname('/visits/v1');
});

it('goes back to the visit from the top bar without moving anything', async () => {
  const { calls } = await openPicker();
  await screen.findByText(hint);

  await fireEvent.press(screen.getByRole('button', { name: 'Visit' }));

  expect(screen).toHavePathname('/visits/v1');
  expect(await screen.findByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
  expect(posts(calls)).toHaveLength(0);
});

// The router's test setup swaps Reanimated for its mock, which reports the first frame. motion-test.tsx
// checks the timing.
it('with reduced motion, the move still saves, and the stitch is drawn while the new date fades in', async () => {
  mockReducedMotion = true;
  await openPicker();
  await screen.findByText(hint);

  await fillIn();
  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: done })).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.getByTestId('stitch-new')).toHaveStyle({ opacity: 0 });
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});

// PR D: offering days outside the window.

const otherHint = 'Offer up to three. Morgan picks one.';
const waitLine = 'Nothing moves yet. Thursday, January 14 is still yours until Morgan answers.';
const sentTitle = 'Dates sent. Thursday, January 14 is still yours.';
const created = (data: Visit = datesSent()) => ({ status: 201, body: { data } });
const toggle = (label: string) => screen.getByRole('button', { name: label });
const offers = (calls: Call[]) =>
  posts(calls).filter((call) => call.path === '/visits/v1/proposals');
/** Two more days outside the window, so four can be tried. */
function moreDays(): MoveOption[] {
  const day = (n: string, weekday: string, label: string): MoveOption => ({
    id: `pd_${n}`,
    date: `2027-01-${n}`,
    label,
    parts: { weekday, day: n, month: 'January' },
    inside_window: false,
  });
  return [
    ...proDays(),
    day('19', 'Tue', 'Tuesday, January 19'),
    day('20', 'Wed', 'Wednesday, January 20'),
  ];
}

/** Picks Saturday and Monday, a reason, and writes a note if one is given. */
async function offerTwo(reason = 'Equipment problem', text?: string) {
  await fireEvent.press(toggle('Saturday, January 16'));
  await fireEvent.press(toggle('Monday, January 18'));
  await fireEvent.press(radio(reason));
  if (text !== undefined) await fireEvent.changeText(note(), text);
}

it('lists the other days the API sent as toggles, and lets the pro pick up to three', async () => {
  await openPicker({ options: days(moreDays()) });

  expect(await screen.findByText(otherHint)).toBeOnTheScreen();
  expect(screen.getByText('Other days')).toBeOnTheScreen();
  const group = screen.getByLabelText('Other days');
  expect(within(group).getAllByRole('button')).toHaveLength(4);
  expect(within(group).queryAllByRole('radio')).toHaveLength(0);

  await fireEvent.press(toggle('Saturday, January 16'));
  expect(toggle('Saturday, January 16')).toHaveProp('aria-pressed', true);
  expect(toggle('Saturday, January 16')).toBeSelected();
  expect(within(toggle('Saturday, January 16')).getByText('Picked')).toBeOnTheScreen();
  expect(toggle('Monday, January 18')).toHaveProp('aria-pressed', false);
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

  await fireEvent.press(toggle('Monday, January 18'));
  await fireEvent.press(toggle('Tuesday, January 19'));
  // Three is the most: the fourth waits until one is taken off.
  expect(toggle('Wednesday, January 20')).toBeDisabled();
  expect(toggle('Saturday, January 16')).toBeEnabled();

  await fireEvent.press(toggle('Saturday, January 16'));
  expect(toggle('Saturday, January 16')).toHaveProp('aria-pressed', false);
  expect(toggle('Wednesday, January 20')).toBeEnabled();
});

it('takes how many days one offer holds, and the hint, from the API', async () => {
  const two = { max: 2, hint: 'Offer up to two. Morgan picks one.' };
  await openPicker({ options: days(moreDays(), reasons(), two) });

  expect(await screen.findByText(two.hint)).toBeOnTheScreen();
  expect(screen.queryByText(otherHint)).toBeNull();
  await fireEvent.press(toggle('Saturday, January 16'));
  await fireEvent.press(toggle('Monday, January 18'));

  expect(toggle('Tuesday, January 19')).toBeDisabled();
  expect(toggle('Saturday, January 16')).toBeEnabled();
});

it('an inside pick and outside picks clear each other', async () => {
  await openPicker();
  await screen.findByText(otherHint);

  await fireEvent.press(toggle('Saturday, January 16'));
  await fireEvent.press(radio('Friday, January 15'));
  expect(radio('Friday, January 15')).toBeChecked();
  expect(toggle('Saturday, January 16')).toHaveProp('aria-pressed', false);

  await fireEvent.press(toggle('Saturday, January 16'));
  expect(toggle('Saturday, January 16')).toHaveProp('aria-pressed', true);
  expect(radio('Friday, January 15')).not.toBeChecked();
});

it('names the offer on the button, and says nothing moves yet', async () => {
  await openPicker();
  await screen.findByText(otherHint);

  await fireEvent.press(toggle('Saturday, January 16'));
  expect(send()).toHaveAccessibleName('Pick a reason first');
  await fireEvent.press(radio('Equipment problem'));

  expect(send()).toHaveAccessibleName('Offer Saturday, January 16');
  expect(send()).toBeEnabled();
  expect(screen.getByText(waitLine)).toBeOnTheScreen();
  expect(screen.queryByText(line)).toBeNull();

  await fireEvent.press(toggle('Monday, January 18'));
  expect(send()).toHaveAccessibleName('Offer 2 dates');

  await fireEvent.press(radio('Other'));
  expect(send()).toHaveAccessibleName('Add a note first');
});

it('offers the days with one key, the reason and the note, and shows "Dates sent" on the visit', async () => {
  const { calls } = await openPicker();
  await screen.findByText(otherHint);

  await offerTwo('Equipment problem', ' Mower is in the shop until Saturday. ');
  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: sentTitle })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1');
  expect(screen.queryByText(/^Done\./)).toBeNull();
  const [post] = offers(calls);
  expect(post?.body).toEqual({
    option_ids: ['pd_16', 'pd_18'],
    reason: 'equipment',
    note: 'Mower is in the shop until Saturday.',
  });
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(posts(calls)).toHaveLength(1);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});

it('says "Sending…" and turns everything off while the offer is saving', async () => {
  const { calls } = await openPicker({ offer: 'never' });
  await screen.findByText(otherHint);

  await offerTwo();
  await fireEvent.press(send());

  expect(await screen.findByRole('button', { name: 'Sending…' })).toBeDisabled();
  expect(toggle('Saturday, January 16')).toBeDisabled();
  expect(radio('Friday, January 15')).toBeDisabled();
  expect(radio('Health')).toBeDisabled();
  expect(note()).toHaveProp('editable', false);
  await fireEvent.press(screen.getByRole('button', { name: 'Sending…' }));
  expect(offers(calls)).toHaveLength(1);
});

it('after no answer, keeps the days, the reason and the key, and sends the same offer again', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openPicker({ offer: [...lost, created()] });
  await screen.findByText(otherHint);

  await offerTwo('Equipment problem', 'Mower is in the shop until Saturday.');
  await fireEvent.press(send());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(toggle('Saturday, January 16')).toHaveProp('aria-pressed', true);
  expect(toggle('Saturday, January 16')).toBeDisabled();
  expect(radio('Friday, January 15')).toBeDisabled();
  expect(send()).toHaveAccessibleName('Offer 2 dates');
  expect(send()).toBeEnabled();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: sentTitle })).toBeOnTheScreen();
  expect(offers(calls)).toHaveLength(4);
  expect(new Set(keys(calls)).size).toBe(1);
  expect(offers(calls).map((call) => call.body)).toEqual(
    Array(4).fill({
      option_ids: ['pd_16', 'pd_18'],
      reason: 'equipment',
      note: 'Mower is in the shop until Saturday.',
    }),
  );
});

it('marks the one day offered "Taken" when it filled up, and lets the pro offer another', async () => {
  const now = proVisit({ status_label: 'Still confirmed' });
  const { calls } = await openPicker({
    offer: [conflict('option_unavailable', 'That day is not available.', now), created()],
  });
  await screen.findByText(otherHint);

  await fireEvent.press(toggle('Saturday, January 16'));
  await fireEvent.press(radio('Equipment problem'));
  await fireEvent.press(send());

  expect(
    await screen.findByText(
      'Saturday, January 16 was just taken. Your Thursday, January 14 visit still stands, so pick another when you’re ready.',
    ),
  ).toBeOnTheScreen();
  const saturday = toggle('Saturday, January 16, taken');
  expect(saturday).toBeDisabled();
  expect(within(saturday).getByText('Taken')).toBeOnTheScreen();
  expect(send()).toHaveAccessibleName('Pick a date first');
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(now);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));

  await fireEvent.press(toggle('Monday, January 18'));
  await fireEvent.press(send());

  await screen.findByRole('heading', { name: sentTitle });
  expect(offers(calls).map((call) => (call.body as { option_ids: string[] }).option_ids)).toEqual([
    ['pd_16'],
    ['pd_18'],
  ]);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('when one of several days filled up, says so, keeps the day still listed and offers only it', async () => {
  const title = 'That day is not available.';
  const withoutMonday = proDays().filter((day) => day.id !== 'pd_18');
  const { calls } = await openPicker({
    options: [days(), days(withoutMonday)],
    offer: [conflict('option_unavailable', title, proVisit()), created()],
  });
  await screen.findByText(otherHint);

  await offerTwo();
  await fireEvent.press(send());

  expect(await screen.findByText(title)).toBeOnTheScreen();
  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
  // The API does not say which day is gone: the one it no longer lists drops out of the picks.
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: /Monday, January 18/ })).toBeNull(),
  );
  expect(toggle('Saturday, January 16')).toHaveProp('aria-pressed', true);
  expect(radio('Equipment problem')).toBeChecked();
  expect(send()).toHaveAccessibleName('Offer Saturday, January 16');

  await fireEvent.press(send());

  await screen.findByRole('heading', { name: sentTitle });
  expect(offers(calls).map((call) => (call.body as { option_ids: string[] }).option_ids)).toEqual([
    ['pd_16', 'pd_18'],
    ['pd_16'],
  ]);
});

it('when the offers ran out meanwhile, keeps the move inside the window and says why', async () => {
  const inside = proDays().filter((day) => day.inside_window);
  const { calls } = await openPicker({
    options: [days(), days(inside)],
    offer: conflict('proposal_limit_reached', 'You already offered dates twice for this visit.', {
      ...proVisit(),
      allowed_actions: ['move_inside_window'],
      blocked_actions: [
        { action: 'propose_dates', code: 'proposal_limit_reached', label: limitLabel },
      ],
    }),
  });
  await screen.findByText(otherHint);

  await offerTwo();
  await fireEvent.press(send());

  expect(await screen.findByText(limitLabel)).toBeOnTheScreen();
  await waitFor(() => expect(optionReads(calls)).toHaveLength(2));
  await waitFor(() => expect(screen.queryByText('Other days')).toBeNull());
  expect(radio('Friday, January 15')).toBeEnabled();
});

it('when dates are already open, takes the days away and shows the API’s reason', async () => {
  await openPicker({
    offer: conflict(
      'proposal_already_open',
      'This visit already has dates waiting for an answer.',
      datesSent(),
    ),
  });
  await screen.findByText(otherHint);

  await offerTwo();
  await fireEvent.press(send());

  expect(await screen.findByText('Your dates are waiting for Morgan')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to the visit' }));
  expect(await screen.findByRole('heading', { name: sentTitle })).toBeOnTheScreen();
});

it('row 11: with only days inside the window listed, there is no "Other days"', async () => {
  const inside = proDays().filter((day) => day.inside_window);
  await openPicker({ options: days(inside) });

  expect(await screen.findByText(hint)).toBeOnTheScreen();
  expect(screen.queryByText('Other days')).toBeNull();
  expect(screen.queryByText(otherHint)).toBeNull();
});

it('with only days outside the window, shows those and no window section', async () => {
  const outside = proDays().filter((day) => !day.inside_window);
  await openPicker({ options: days(outside) });

  expect(await screen.findByText(otherHint)).toBeOnTheScreen();
  expect(screen.getByText('Other days')).toBeOnTheScreen();
  expect(screen.queryByText(hint)).toBeNull();
  expect(screen.queryByText('No days with room')).toBeNull();
});

it('offline turns the other days off', async () => {
  await openPicker();
  await screen.findByText(otherHint);

  await act(async () => onlineManager.setOnline(false));

  expect(toggle('Saturday, January 16')).toBeDisabled();
});

it('with reduced motion, the offer still saves', async () => {
  mockReducedMotion = true;
  await openPicker();
  await screen.findByText(otherHint);

  await offerTwo();
  await fireEvent.press(send());

  expect(await screen.findByRole('heading', { name: sentTitle })).toBeOnTheScreen();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});

// #60: the failure sentence sits in the bar with the button, so the days never move under a tap.

const takenFriday =
  'Friday, January 15 was just taken. Your Thursday, January 14 visit still stands, so pick another when you’re ready.';

/** Moves to Friday, inside the window, and gets back that Friday was just taken. */
async function failOnFriday() {
  const wide = proDays().map((day) => (day.id === 'pd_16' ? { ...day, inside_window: true } : day));
  await openPicker({
    options: days(wide),
    move: conflict('option_unavailable', 'That day is not available.', proVisit()),
  });
  await screen.findByText(hint);
  await fillIn('Bad weather');
  await fireEvent.press(send());
  await screen.findByText(takenFriday);
}

it('after a taken day, says so in the bar with the button, not above the days', async () => {
  await failOnFriday();

  const bar = within(screen.getByTestId('reschedule-bar'));
  expect(bar.getByText(takenFriday)).toBeOnTheScreen();
  expect(bar.getByRole('button', { name: 'Pick a date first' })).toBeOnTheScreen();
  expect(screen.getAllByText(takenFriday)).toHaveLength(1);

  // A new pick keeps the sentence, which is still true: the bar never shrinks under the scroll,
  // so the days stay where they were even when the pro is scrolled to the end.
  await fireEvent.press(radio('Saturday, January 16'));
  expect(bar.getByText(takenFriday)).toBeOnTheScreen();
  expect(send()).toHaveAccessibleName('Move to Saturday, January 16');
  await fireEvent.press(radio('Health'));
  expect(bar.getByText(takenFriday)).toBeOnTheScreen();
});

it('drops the sentence about a date that no longer stands (#71)', async () => {
  await openPicker({
    move: conflict('option_unavailable', 'That day is not available.', proVisit()),
  });
  await screen.findByText(hint);
  await fillIn('Bad weather');
  await fireEvent.press(send());
  await screen.findByText(takenFriday);
  await fireEvent.press(radio('Health'));

  const wednesday = { date: '2027-01-13', label: 'Wednesday, January 13' };
  await act(async () =>
    queryClient.setQueryData(['visit', 'v1'], proVisit({ scheduled_date: wednesday })),
  );

  await waitFor(() => expect(screen.queryByText(takenFriday)).toBeNull());
});

it('after a failure, the next send clears the sentence, whatever its answer says', async () => {
  const message = 'Keep the note to 280 characters or fewer.';
  const invalid = {
    ...problem(422, 'validation_failed', 'Some of the data is not valid.'),
    body: {
      title: 'Some of the data is not valid.',
      status: 422,
      code: 'validation_failed',
      errors: { note: [message] },
    },
  };
  const wide = proDays().map((day) => (day.id === 'pd_16' ? { ...day, inside_window: true } : day));
  await openPicker({
    options: days(wide),
    move: [conflict('option_unavailable', 'That day is not available.', proVisit()), invalid],
  });
  await screen.findByText(hint);
  await fillIn('Bad weather');
  await fireEvent.press(send());
  await screen.findByText(takenFriday);
  await fireEvent.press(radio('Saturday, January 16'));

  await fireEvent.press(send());

  // The 422 has no sentence of its own: only the field's message, and the old sentence is gone.
  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(screen.queryByText(takenFriday)).toBeNull();
});

it('says the API’s reason error in the bar, so it never moves the days under it (#71)', async () => {
  const message = 'Pick one of the reasons.';
  await openPicker({
    move: {
      ...problem(422, 'validation_failed', 'Some of the data is not valid.'),
      body: {
        title: 'Some of the data is not valid.',
        status: 422,
        code: 'validation_failed',
        errors: { reason: [message] },
      },
    },
  });
  await screen.findByText(hint);
  await fillIn('Bad weather');
  await fireEvent.press(send());

  const bar = within(screen.getByTestId('reschedule-bar'));
  expect(await bar.findByText(message)).toBeOnTheScreen();
  expect(screen.getAllByText(message)).toHaveLength(1);
  await fireEvent.press(radio('Health'));
  expect(bar.getByText(message)).toBeOnTheScreen();
});

it('the bar never gets shorter, so nothing it drops moves the days', async () => {
  // A send, an unpick or a shorter status line takes a line out of the bar. At the end of the
  // scroll the browser then pulls the days down under the next tap (review of #60).
  await openPicker();
  await screen.findByText(hint);
  const bar = screen.getByTestId('reschedule-bar');

  const layout = (height: number) => ({
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
  });
  await fireEvent(bar, 'layout', layout(220));
  await fireEvent(bar, 'layout', layout(160));

  expect(StyleSheet.flatten(screen.getByTestId('reschedule-bar').props.style)).toMatchObject({
    minHeight: 220,
  });
});

it('after one of several days filled up, waits for the days to load again before another send', async () => {
  const { calls } = await openPicker({
    options: [days(), 'never'],
    offer: conflict('option_unavailable', 'That day is not available.', proVisit()),
  });
  await screen.findByText(otherHint);
  await offerTwo();
  await fireEvent.press(send());
  await screen.findByText('That day is not available.');

  // Until the API lists the days again, the gone day is still among the picks.
  expect(send()).toBeDisabled();
  await fireEvent.press(send());
  expect(offers(calls)).toHaveLength(1);
});

describe('on the web', () => {
  afterEach(() => jest.restoreAllMocks());

  it('the days do not follow the end of the scroll when the bar grows', async () => {
    // Chrome keeps a scroll at its end pinned to the end, so a taller bar moved the days up.
    jest.replaceProperty(Platform, 'OS', 'web');
    await openPicker();
    await screen.findByText(hint);

    const scroll = screen.getByTestId('reschedule-scroll');
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ overflowAnchor: 'none' });
  });
});

it('after no answer, says so in the bar with the button', async () => {
  await openPicker({ move: ['network', 'network', 'network'] });
  await screen.findByText(hint);
  await fillIn();
  await fireEvent.press(send());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  const bar = within(screen.getByTestId('reschedule-bar'));
  expect(bar.getByText(noAnswer)).toBeOnTheScreen();
  expect(bar.getByRole('button', { name: 'Move to Friday, January 15' })).toBeEnabled();
});

it('with reduced motion, the sentence in the bar only fades in', async () => {
  mockReducedMotion = true;
  await failOnFriday();

  // The note's own motion wraps it: the view right above the note that holds the sentence.
  const sentence = within(screen.getByTestId('reschedule-bar')).getByText(takenFriday);
  expect(sentence.parent?.parent).toHaveStyle({ opacity: 0, transform: [] });
});
