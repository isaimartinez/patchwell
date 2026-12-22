import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import type { Notification, User, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { getSession, setSession } from '@/session';
import {
  conflict,
  dana,
  datesSent,
  deadlineNotices,
  fakeApi,
  lookingForPro,
  morgan,
  movedByCustomer,
  movedByPro,
  notification,
  openProposal,
  problem,
  proVisit,
  takenByKai,
  timeRanOut,
  visit,
} from '@/testing/fake-api';
import { poll } from '@/theme/requests';
import { elevation } from '@/theme/tokens';
import { brand } from '@/brand';

const page = (data: Visit[], next: string | null = null) => ({
  status: 200,
  body: { data, meta: { next_cursor: next } },
});

async function openList(user: User) {
  setSession({ token: 'tok', user });
  return renderRouter('./src/app', { initialUrl: '/visits' });
}

it('draws each of the customer’s visits from the labels the API sent', async () => {
  fakeApi({
    'GET /visits': page([
      visit(),
      visit({
        id: 'v2',
        status: 'completed',
        scheduled_date: { date: '2026-12-10', label: 'Thursday, December 10' },
        notice: { code: 'completed', label: 'Completed' },
        allowed_actions: [],
      }),
    ]),
  });
  await openList(morgan);

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.getAllByText('Lawn mowing')).toHaveLength(2);
  expect(screen.getAllByText('With Dana R.')).toHaveLength(2);
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Thursday, December 10')).toBeOnTheScreen();
  expect(screen.getByText('Completed')).toBeOnTheScreen();
});

it('marks the tag with an icon and keeps its word, and the way in with a chevron (#64)', async () => {
  fakeApi({ 'GET /visits': page([visit()]) });
  await openList(morgan);

  const row = within(await screen.findByTestId('visit-row'));
  const hidden = { includeHiddenElements: true };
  expect(row.getByTestId('icon-check', hidden)).toBeTruthy();
  expect(row.getByTestId('icon-chevron-right', hidden)).toBeTruthy();
  expect(row.getByText('Confirmed')).toBeOnTheScreen();
  expect(row.queryByText('✓', hidden)).toBeNull();
  expect(row.queryByText('›', hidden)).toBeNull();
});

it('draws a row as a solid card with no outline, and its date as a tile (#62)', async () => {
  fakeApi({ 'GET /visits': page([visit()]) });
  await openList(morgan);

  const row = await screen.findByTestId('visit-row');
  const card = StyleSheet.flatten(within(row).getByTestId('press-scale').props.style);
  expect(card.borderWidth ?? 0).toBe(0);
  expect(card.boxShadow).toBe(elevation.card);
  // 2027-01-14 is a Thursday: a mono weekday over the day number. Screen readers skip the tile and
  // read the row's name, which has the API's label.
  const hidden = { includeHiddenElements: true };
  const tile = within(within(row).getByTestId('date-tile', hidden));
  expect(tile.getByText('Thu', hidden)).toBeTruthy();
  expect(tile.getByText('14', hidden)).toBeTruthy();
  expect(row).toHaveAccessibleName('Lawn mowing, Thursday, January 14');
});

it('draws the status in the words the API sent', async () => {
  fakeApi({
    'GET /visits': page([visit({ status: 'needs_pro', status_label: 'Finding you a new pro' })]),
  });
  await openList(morgan);

  expect(await screen.findByText('Finding you a new pro')).toBeOnTheScreen();
  expect(screen.queryByText('Looking for a pro')).toBeNull();
});

describe('a visit that moved (#71)', () => {
  const label = { from_label: 'Moved from Thu 14' };
  const moved = (role: 'customer' | 'pro' = 'customer', overrides: Partial<Visit> = {}) => {
    const row = movedByPro(role, overrides);
    return row.last_move ? { ...row, last_move: { ...row.last_move, ...label } } : row;
  };

  it.each([
    ['the customer', morgan, 'customer'],
    ['the pro', dana, 'pro'],
  ] as const)('says where it moved from to %s, not "Confirmed"', async (_, user, role) => {
    fakeApi({ 'GET /visits': page([moved(role)]) });
    await openList(user);

    const row = within(await screen.findByTestId('visit-row'));
    expect(row.getByText('Moved from Thu\u00A014')).toBeOnTheScreen();
    expect(row.getByTestId('icon-check', { includeHiddenElements: true })).toBeTruthy();
    expect(row.queryByText('Confirmed')).toBeNull();
  });

  it('says it too when a sentence about the date is for its own screen', async () => {
    const notice = { code: 'pro_kept_date', label: 'Dana can make it after all.' } as const;
    fakeApi({ 'GET /visits': page([moved('customer', { notice })]) });
    await openList(morgan);

    expect(await screen.findByText('Moved from Thu\u00A014')).toBeOnTheScreen();
  });

  it.each([
    [
      'looks for a pro',
      { status: 'needs_pro', status_label: 'Looking for a pro' },
      'Looking for a pro',
    ],
    [
      'waits for an answer',
      { notice: { code: 'answer_needed', label: 'Waiting for you' } },
      'Waiting for you',
    ],
    [
      'is over',
      { status: 'completed', notice: { code: 'completed', label: 'Completed' } },
      'Completed',
    ],
  ] as const)('keeps its state when it %s', async (_, overrides, words) => {
    fakeApi({ 'GET /visits': page([moved('customer', overrides)]) });
    await openList(morgan);

    expect(await screen.findByText(words)).toBeOnTheScreen();
    expect(screen.queryByText(/^Moved from/)).toBeNull();
  });

  it('says "Confirmed" while the API sends no words for the move', async () => {
    fakeApi({ 'GET /visits': page([movedByPro()]) });
    await openList(morgan);

    expect(await screen.findByText('Confirmed')).toBeOnTheScreen();
  });

  it('still says "Confirmed" on its own screen, where the old date is drawn', async () => {
    fakeApi({ 'GET /visits/v1': { status: 200, body: { data: moved() } } });
    setSession({ token: 'tok', user: morgan });
    await renderRouter('./src/app', { initialUrl: '/visits/v1' });

    expect(await screen.findByText('Confirmed')).toBeOnTheScreen();
    expect(screen.queryByText(/^Moved from/)).toBeNull();
  });
});

it('marks a visit with an open proposal in the words the API sent', async () => {
  fakeApi({ 'GET /visits': page([openProposal()]) });
  await openList(morgan);

  expect(await screen.findByText('Waiting for you')).toBeOnTheScreen();
  expect(screen.queryByText('Confirmed')).toBeNull();
  // Its card says who asks, in the proposal's title (#71).
  expect(screen.getByText('Dana can’t make Thursday, January\u00A014')).toBeOnTheScreen();
});

it('shows "Looking for a pro" on a visit whose customer asked for another pro', async () => {
  fakeApi({ 'GET /visits': page([lookingForPro()]) });
  await openList(morgan);

  expect(await screen.findByText('Looking for a pro')).toBeOnTheScreen();
});

it('shows the pro who the visit is for', async () => {
  fakeApi({ 'GET /visits': page([visit({}, 'pro')]) });
  await openList(dana);

  expect(await screen.findByText('For Morgan')).toBeOnTheScreen();
});

it('loads the next page with the cursor when the list reaches its end', async () => {
  const { calls } = fakeApi({
    'GET /visits': page([visit()], 'next=='),
    'GET /visits?cursor=next%3D%3D': page([
      visit({ id: 'v2', scheduled_date: { date: '2027-01-21', label: 'Thursday, January 21' } }),
    ]),
  });
  await openList(morgan);
  await screen.findByText('Thursday, January 14');

  await fireEvent(screen.getByTestId('visit-list'), 'onEndReached');

  expect(await screen.findByText('Thursday, January 21')).toBeOnTheScreen();
  expect(calls.map((call) => call.path).filter((path) => path.startsWith('/visits'))).toEqual([
    '/visits',
    '/visits?cursor=next%3D%3D',
  ]);
});

it('shows still blocks while the visits load', async () => {
  fakeApi({ 'GET /visits': 'never' });
  await openList(morgan);

  expect(await screen.findByLabelText('Loading your visits')).toBeOnTheScreen();
  expect(screen.getByText('Your visits')).toBeOnTheScreen();
});

it('tells a customer with no visits what will show up', async () => {
  fakeApi({ 'GET /visits': page([]) });
  await openList(morgan);

  expect(await screen.findByText('No visits booked')).toBeOnTheScreen();
  expect(
    screen.getByText('When one is booked, its date and your pro show up here.'),
  ).toBeOnTheScreen();
});

it('tells a pro with no visits what will show up', async () => {
  fakeApi({ 'GET /visits': page([]) });
  await openList(dana);

  expect(await screen.findByText('No visits yet')).toBeOnTheScreen();
  expect(screen.getByText('New ones show up here with the customer’s window.')).toBeOnTheScreen();
});

it('says the visits could not load, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  fakeApi({ 'GET /visits': [failed, failed, failed, page([visit()])] });
  await openList(morgan);

  expect(
    await screen.findByText('We couldn’t load your visits. Nothing about them has changed.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
});

it('keeps the rows when the next page fails, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  fakeApi({
    'GET /visits': page([visit()], 'next=='),
    'GET /visits?cursor=next%3D%3D': [
      failed,
      failed,
      failed,
      page([
        visit({ id: 'v2', scheduled_date: { date: '2027-01-21', label: 'Thursday, January 21' } }),
      ]),
    ],
  });
  await openList(morgan);
  await screen.findByText('Thursday, January 14');

  await fireEvent(screen.getByTestId('visit-list'), 'onEndReached');

  expect(await screen.findByText('We couldn’t load more visits.')).toBeOnTheScreen();
  expect(screen.getByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.queryByText(/We couldn’t load your visits/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Thursday, January 21')).toBeOnTheScreen();
});

it('keeps the rows when a refresh fails, and says so once they are a minute old', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  fakeApi({ 'GET /visits': [page([visit()]), failed, failed, failed, page([visit()])] });
  await openList(morgan);
  await screen.findByText('Thursday, January 14');
  const updatedAt = Date.now() - poll.quiet;
  await act(async () => queryClient.setQueryData(['visits'], (now) => now, { updatedAt }));

  await act(async () => void queryClient.refetchQueries({ queryKey: ['visits'] }));

  expect(await screen.findByText('We couldn’t refresh your visits.')).toBeOnTheScreen();
  expect(screen.getByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.queryByText(/We couldn’t load your visits/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
});

it('opens a visit when its row is tapped', async () => {
  fakeApi({
    'GET /visits': page([visit()]),
    'GET /visits/v1': { status: 200, body: { data: visit() } },
  });
  await openList(morgan);

  await fireEvent.press(await screen.findByRole('button', { name: /Thursday, January 14/ }));

  expect(screen).toHavePathname('/visits/v1');
});

const notices = (data: Notification[]) => ({
  status: 200,
  body: { data, meta: { next_cursor: null } },
});
/**
 * Every text on screen, in the order it is drawn. Spaces are normalized as the testing library's
 * own text matchers do, so a no-break space in a date (#62) reads as a space.
 */
const drawn = () =>
  screen
    .getAllByText(/./)
    .map((node) => [node.props.children as unknown].flat().join('').replace(/\s+/g, ' '));

const movedTitle = 'Dana moved your visit to Friday, January 15';
const movedBody = 'It’s still inside your window. Bad weather.';

it('shows the customer’s news above the other visits, newest first as the API sent them, each tagged "Notice"', async () => {
  const keptTitle = 'Dana can make it after all';
  const { calls } = fakeApi({
    'GET /visits': page([movedByPro()]),
    'GET /notifications': notices([
      notification(),
      notification({
        id: 'n0',
        code: 'pro_kept_date',
        visit_id: 'v9',
        title: keptTitle,
        body: 'Thursday, January 14 stands.',
        created_at: '2027-01-10T18:00:00Z',
      }),
    ]),
  });
  await openList(morgan);

  expect(await screen.findByRole('heading', { name: movedTitle })).toBeOnTheScreen();
  expect(screen.getByText(movedBody)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '1 earlier notice' }));
  expect(screen.getByRole('heading', { name: keptTitle })).toBeOnTheScreen();
  expect(screen.getAllByText('Notice')).toHaveLength(2);
  expect(drawn().indexOf(movedTitle)).toBeLessThan(drawn().indexOf(keptTitle));
  expect(drawn().indexOf(keptTitle)).toBeLessThan(drawn().indexOf('Friday, January 15'));
  expect(calls.filter((call) => call.path.startsWith('/notifications'))).toHaveLength(1);
});

it('shows the pro a notice about a visit that left their list, even with no visits', async () => {
  fakeApi({
    'GET /visits': page([]),
    'GET /notifications': notices([
      notification({
        code: 'customer_declined',
        title: 'Morgan chose another pro',
        body: 'Thursday, January 14’s visit left your list, and the day is free again.',
        // The pro left the visit, so opening it would answer 404; the id still comes.
        visit_id: 'v1',
      }),
    ]),
  });
  await openList(dana);

  expect(
    await screen.findByRole('heading', { name: 'Morgan chose another pro' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Thursday, January 14’s visit left your list, and the day is free again.'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Notice')).toBeOnTheScreen();
  expect(screen.getByText('No visits yet')).toBeOnTheScreen();
});

it('shows no notice card when there are none', async () => {
  fakeApi({ 'GET /visits': page([visit()]), 'GET /notifications': notices([]) });
  await openList(morgan);

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.queryByText('Notice')).toBeNull();
});

it('still shows the visits, with nothing in the way, when the notices fail', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  fakeApi({ 'GET /visits': page([visit()]), 'GET /notifications': [failed, failed, failed] });
  await openList(morgan);

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.queryByText('Notice')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

it('does not wait for the notices to show the visits', async () => {
  fakeApi({ 'GET /visits': page([visit()]), 'GET /notifications': 'never' });
  await openList(morgan);

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.queryByText('Notice')).toBeNull();
  expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
});

// #18: the reminder, no answer in time (row 8) and another pro (row 10).

/** Alex's visit on Friday, January 15, which stays on Dana's list. */
const otherVisit = () =>
  visit(
    {
      id: 'v2',
      service: 'Hedge trimming',
      scheduled_date: { date: '2027-01-15', label: 'Friday, January 15' },
      customer: { name: 'Alex', first_name: 'Alex' },
    },
    'pro',
  );

it('shows the customer the visit that waits for an answer, in place of its reminder (#71)', async () => {
  const reminder = deadlineNotices.answerReminder();
  fakeApi({
    'GET /visits': page([openProposal()]),
    'GET /notifications': notices([reminder, notification({ visit_id: 'v2' })]),
  });
  await openList(morgan);

  expect(await screen.findByText('Waiting for you')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Choose a date' })).toBeOnTheScreen();
  // The same answer brought both, so the reminder had its chance to be drawn.
  expect(await screen.findByRole('heading', { name: movedTitle })).toBeOnTheScreen();
  expect(screen.queryByText(reminder.title)).toBeNull();
});

it('row 8: tells the customer time ran out, over a row that looks for a pro', async () => {
  const ranOut = deadlineNotices.timeRanOut();
  fakeApi({ 'GET /visits': page([timeRanOut()]), 'GET /notifications': notices([ranOut]) });
  await openList(morgan);

  expect(await screen.findByRole('heading', { name: ranOut.title })).toBeOnTheScreen();
  expect(screen.getByText(ranOut.body)).toBeOnTheScreen();
  expect(drawn().indexOf(ranOut.title)).toBeLessThan(drawn().indexOf('Thursday, January 14'));
  expect(screen.getByText('Looking for a pro')).toBeOnTheScreen();
  expect(screen.getByText('Pro not assigned yet')).toBeOnTheScreen();
  // The sentence belongs on the visit screen, not on the row.
  expect(screen.queryByText(/so we’re looking for another pro/)).toBeNull();
});

it('row 10: tags the customer’s row with its status and the new pro, under the notice', async () => {
  const assigned = deadlineNotices.proAssigned();
  fakeApi({ 'GET /visits': page([takenByKai()]), 'GET /notifications': notices([assigned]) });
  await openList(morgan);

  expect(await screen.findByText('With Kai M.')).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByText('Kai took your visit. The date is the same.')).toBeNull();
  expect(screen.getByRole('heading', { name: assigned.title })).toBeOnTheScreen();
  expect(screen.getByText(assigned.body)).toBeOnTheScreen();
  expect(drawn().indexOf(assigned.title)).toBeLessThan(drawn().indexOf('Thursday, January 14'));
});

it('row 8 for the pro: the no-answer notice at the top, and the visit is no longer listed', async () => {
  const noAnswer = deadlineNotices.noAnswer();
  fakeApi({ 'GET /visits': page([otherVisit()]), 'GET /notifications': notices([noAnswer]) });
  await openList(dana);

  expect(await screen.findByRole('heading', { name: noAnswer.title })).toBeOnTheScreen();
  expect(screen.getByText(noAnswer.body)).toBeOnTheScreen();
  expect(drawn().indexOf(noAnswer.title)).toBeLessThan(drawn().indexOf('Friday, January 15'));
  expect(screen.queryByText('Thursday, January 14')).toBeNull();
  expect(screen.queryByText('For Morgan')).toBeNull();
});

it('row 8 for the pro: the visit that ran out leaves the list, and its notice shows, on the way back from it', async () => {
  const noAnswer = deadlineNotices.noAnswer();
  fakeApi({
    // Before the deadline, then after it: the API leaves the released visit out.
    'GET /visits': [page([datesSent(), otherVisit()]), page([otherVisit()])],
    'GET /notifications': [notices([]), notices([noAnswer])],
    // The first request after the deadline expires the proposal, and Dana is no longer on it.
    'GET /visits/v1': problem(404, 'not_found', 'Not found'),
  });
  await openList(dana);
  await fireEvent.press(await screen.findByRole('button', { name: /Thursday, January 14/ }));
  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));

  expect(await screen.findByRole('heading', { name: noAnswer.title })).toBeOnTheScreen();
  expect(screen.getByText('Friday, January 15')).toBeOnTheScreen();
  expect(screen.queryByText('Thursday, January 14')).toBeNull();
  expect(screen.queryByText('Waiting for Morgan')).toBeNull();
});

it('asks for the visits and the notices again on the way back from a visit (#60)', async () => {
  const picked = notification({
    id: 'n2',
    code: 'customer_picked',
    title: 'Morgan picked Friday, January 15',
    body: 'Thursday, January 14 is off your list.',
  });
  const { calls } = fakeApi({
    // Morgan picks one of Dana's dates while Dana is on the visit: the list's next answer has it.
    'GET /visits': [
      page([datesSent()]),
      page([movedByPro('pro', { last_move: movedByCustomer().last_move })]),
    ],
    'GET /notifications': [notices([]), notices([picked])],
    'GET /visits/v1': { status: 200, body: { data: datesSent() } },
  });
  await openList(dana);
  expect(await screen.findByText('Waiting for Morgan')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /Thursday, January 14/ }));
  await screen.findByRole('button', { name: 'Visits' });

  await fireEvent.press(screen.getByRole('button', { name: 'Visits' }));

  expect(await screen.findByRole('heading', { name: picked.title })).toBeOnTheScreen();
  expect(await screen.findByText('Friday, January 15')).toBeOnTheScreen();
  expect(screen.queryByText('Waiting for Morgan')).toBeNull();
  expect(calls.filter((call) => call.path === '/visits')).toHaveLength(2);
});

it('asks for the visits again when "Back to your visits" opens the list anew (#60 review)', async () => {
  fakeApi({
    // The visit left Dana's list while Dana was on it: the picker's days answer 404.
    'GET /visits': [page([proVisit()]), page([])],
    'GET /notifications': notices([]),
    'GET /visits/v1': { status: 200, body: { data: proVisit() } },
    'GET /visits/v1/move-options': problem(404, 'not_found', 'Not found'),
  });
  await openList(dana);
  await fireEvent.press(await screen.findByRole('button', { name: /Thursday, January 14/ }));
  await fireEvent.press(
    await screen.findByRole('button', { name: 'I can’t make Thursday, January 14' }),
  );
  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));

  expect(await screen.findByText('No visits yet')).toBeOnTheScreen();
  expect(screen.queryByText('Thursday, January 14')).toBeNull();
});

describe('row 8 for the customer, on the way back from the visit', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const ranOut = deadlineNotices.timeRanOut();
  const before = { 'GET /visits': [page([openProposal()]), page([timeRanOut()])] };
  const noticesBeforeAndAfter = [notices([]), notices([ranOut])];

  /** Opens Morgan's visit from the list while Dana's dates are open. */
  async function openFromList() {
    await openList(morgan);
    await fireEvent.press(await screen.findByRole('button', { name: /Thursday, January 14/ }));
    expect(await screen.findByRole('radio', { name: 'Saturday, January 16' })).toBeOnTheScreen();
  }

  async function expectListAfterRanOut() {
    await fireEvent.press(screen.getByRole('button', { name: 'Visits' }));

    expect(await screen.findByRole('heading', { name: ranOut.title })).toBeOnTheScreen();
    expect(screen.getByText('Looking for a pro')).toBeOnTheScreen();
    expect(screen.queryByText('Waiting for you')).toBeNull();
  }

  it('after a check brought row 8, the list has the notice and the new status', async () => {
    fakeApi({
      ...before,
      'GET /notifications': noticesBeforeAndAfter,
      'GET /visits/v1': [
        { status: 200, body: { data: openProposal() } },
        { status: 200, body: { data: timeRanOut() } },
      ],
    });
    await openFromList();

    await act(async () => jest.advanceTimersByTime(poll.every));
    expect(await screen.findByText(/Time to answer ran out, so/)).toBeOnTheScreen();

    await expectListAfterRanOut();
  });

  it('after a late answer got 409 with row 8, the list has the notice and the new status', async () => {
    fakeApi({
      ...before,
      'GET /notifications': noticesBeforeAndAfter,
      'GET /visits/v1': { status: 200, body: { data: openProposal() } },
      'POST /proposals/p1/accept': conflict(
        'proposal_closed',
        'These dates are closed, so nothing moved.',
        timeRanOut(),
      ),
    });
    await openFromList();

    await fireEvent.press(screen.getByRole('radio', { name: 'Saturday, January 16' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Move to Saturday, January 16' }));
    expect(await screen.findByText(/Time to answer ran out, so/)).toBeOnTheScreen();

    await expectListAfterRanOut();
  });
});

it('signs out and goes back to sign-in', async () => {
  const { calls } = fakeApi({
    'GET /visits': page([visit()]),
    'DELETE /auth/token': { status: 204 },
  });
  await openList(morgan);

  await fireEvent.press(await screen.findByRole('button', { name: 'Sign out' }));

  expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  expect(calls.at(-1)?.method).toBe('DELETE');
  expect(getSession()).toBeNull();
});
