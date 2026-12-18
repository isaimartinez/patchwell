import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import type { User, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import { poll } from '@/theme/requests';
import {
  type Call,
  conflict,
  dana,
  datesSent,
  fakeApi,
  keptDate,
  limitLabel,
  morgan,
  movedByPro,
  pickedForPro,
  problem,
  proVisit,
  type Reply,
  twoOffersUsed,
  visit,
} from '@/testing/fake-api';

// The pro's side of the visit screen (#17): the way into "When can you come?", rows 3, 5, 6, 9
// and 11, and taking the dates back.

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

beforeEach(() => jest.mocked(Haptics.notificationAsync).mockClear());

const ok = (data: Visit) => ({ status: 200, body: { data } });

async function openVisit(user: User, now: Visit) {
  const api = fakeApi({
    'GET /visits/v1': ok(now),
    'GET /visits/v1/move-options': 'never',
  });
  setSession({ token: 'tok', user });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  return api;
}

const cantMake = 'I can’t make Thursday, January 14';
const stitch = 'Moved from Thursday, January 14 to Friday, January 15';
const closedLabel = 'Changes closed at 12:00 pm on Thursday, January 14. A person can still help.';

it('offers "I can’t make …" while the pro can move it inside the window, and opens "When can you come?"', async () => {
  await openVisit(dana, proVisit({ allowed_actions: ['move_inside_window'] }));

  const button = await screen.findByRole('button', { name: cantMake });
  expect(button).toBeEnabled();

  await fireEvent.press(button);

  expect(screen).toHavePathname('/visits/v1/reschedule');
  expect(await screen.findByRole('heading', { name: 'When can you come?' })).toBeOnTheScreen();
});

it('offers it too when the pro can only offer other dates', async () => {
  await openVisit(dana, proVisit({ allowed_actions: ['propose_dates'] }));

  expect(await screen.findByRole('button', { name: cantMake })).toBeEnabled();
});

it('greys it out with the first reason the API gave when both ways are blocked', async () => {
  await openVisit(
    dana,
    proVisit({
      allowed_actions: [],
      blocked_actions: [
        { action: 'move_inside_window', code: 'past_cutoff', label: closedLabel },
        { action: 'propose_dates', code: 'past_cutoff', label: 'Second reason, not shown.' },
      ],
    }),
  );

  expect(await screen.findByRole('button', { name: cantMake })).toBeDisabled();
  expect(screen.getByText(closedLabel)).toBeOnTheScreen();
  expect(screen.queryByText('Second reason, not shown.')).toBeNull();
});

it('leaves it out when the API lists neither way', async () => {
  await openVisit(dana, visit({}, 'pro'));

  expect(await screen.findByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: cantMake })).toBeNull();
});

it('turns it off offline', async () => {
  await openVisit(dana, proVisit());
  expect(await screen.findByRole('button', { name: cantMake })).toBeEnabled();

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getByRole('button', { name: cantMake })).toBeDisabled();
});

it('shows the pro a visit they moved earlier: the stitch drawn still and "You moved it to …"', async () => {
  await openVisit(dana, movedByPro('pro'));

  expect(
    await screen.findByRole('heading', { name: 'You moved it to Friday, January 15' }),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.queryByText(/^Done\./)).toBeNull();
  expect(screen.queryByText('Morgan was told why.')).toBeNull();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'I can’t make Friday, January 15' })).toBeEnabled();
});

it('shows the customer the move the pro made inside their window, with the reason and the note', async () => {
  await openVisit(morgan, movedByPro());

  expect(
    await screen.findByRole('heading', { name: 'Dana moved it to Friday, January 15' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Friday, January 15 is still inside your window. Bad weather. “Heavy rain all Thursday.”',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
  // Drawn still: the customer did not just make this change.
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByText(/^Done\./)).toBeNull();
  expect(screen.getByRole('button', { name: 'Change the date' })).toBeEnabled();
});

it('says "inside your window" only when the API says the new date is', async () => {
  const outside = movedByPro();
  const now = movedByPro('customer', {
    last_move: outside.last_move && { ...outside.last_move, inside_window: false, note: null },
  });
  await openVisit(morgan, now);

  expect(
    await screen.findByRole('heading', { name: 'Dana moved it to Friday, January 15' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Bad weather.')).toBeOnTheScreen();
  expect(screen.queryByText(/inside your window/)).toBeNull();
});

it('draws a visit whose notice is "pro_kept_date" with the API’s words', async () => {
  const label = 'Dana can make it after all. Thursday, January 14 stands.';
  await openVisit(morgan, visit({ notice: { code: 'pro_kept_date', label } }));

  expect(await screen.findByText(label)).toBeOnTheScreen();
});

// PR D: offering dates and taking them back.

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sentTitle = 'Dates sent. Thursday, January 14 is still yours.';
const withdrawLabel = 'I can make Thursday, January 14 after all';
const deadline =
  'Morgan has until Tuesday, January 12, 3:00 pm. With no answer, this visit goes to another pro.';
const keptForPro = 'You kept Thursday, January 14. The dates you offered are closed.';
const keptForCustomer = 'Dana can make it after all. Thursday, January 14 stands.';
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';
const withdraws = (calls: Call[]) =>
  calls.filter((call) => call.method === 'POST' && call.path === '/proposals/p1/withdraw');
const visitReads = (calls: Call[]) =>
  calls.filter((call) => call.method === 'GET' && call.path === '/visits/v1');

async function openOffer(withdraw: Reply | Reply[], now: Visit = datesSent()) {
  const api = fakeApi({
    'GET /visits/v1': ok(now),
    'POST /proposals/p1/withdraw': withdraw,
  });
  setSession({ token: 'tok', user: dana });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  return api;
}

it('shows the pro the dates they sent: the tag, the title, the days and what happens next', async () => {
  await openVisit(dana, datesSent());

  expect(await screen.findByRole('heading', { name: sentTitle })).toBeOnTheScreen();
  expect(screen.getByText('Waiting for Morgan')).toBeOnTheScreen();
  expect(screen.getByText('You offered')).toBeOnTheScreen();
  // Drawn still: the pro cannot pick their own dates.
  expect(screen.getByLabelText('Saturday, January 16')).toBeOnTheScreen();
  expect(screen.getByLabelText('Monday, January 18')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText(deadline)).toBeOnTheScreen();
  expect(screen.getByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: withdrawLabel })).toBeEnabled();
  expect(screen.queryByRole('button', { name: cantMake })).toBeNull();
});

it('draws no way back while the API does not allow it, even with a withdraw_label', async () => {
  await openVisit(dana, datesSent({ allowed_actions: [] }));

  expect(await screen.findByRole('heading', { name: sentTitle })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: withdrawLabel })).toBeNull();
});

it('takes the dates back with its own key, and shows the date kept', async () => {
  const { calls } = await openOffer(ok(keptDate('pro')));

  await fireEvent.press(await screen.findByRole('button', { name: withdrawLabel }));

  expect(await screen.findByText(keptForPro)).toBeOnTheScreen();
  expect(screen.getByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByRole('heading', { name: sentTitle })).toBeNull();
  const [post] = withdraws(calls);
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(post?.body).toBeUndefined();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  expect(screen.getByRole('button', { name: cantMake })).toBeEnabled();
});

it('says "Taking them back…" while the withdraw is saving, and sends it once', async () => {
  const { calls } = await openOffer('never');

  await fireEvent.press(await screen.findByRole('button', { name: withdrawLabel }));

  const busy = await screen.findByRole('button', { name: 'Taking them back…' });
  expect(busy).toBeDisabled();
  await fireEvent.press(busy);
  expect(withdraws(calls)).toHaveLength(1);
});

it('after no answer, sends the withdraw again with the same key', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openOffer([...lost, ok(keptDate('pro'))]);

  await fireEvent.press(await screen.findByRole('button', { name: withdrawLabel }));

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  await fireEvent.press(screen.getByRole('button', { name: withdrawLabel }));

  expect(await screen.findByText(keptForPro)).toBeOnTheScreen();
  expect(withdraws(calls)).toHaveLength(4);
  expect(new Set(withdraws(calls).map((call) => call.headers['Idempotency-Key'])).size).toBe(1);
});

it('when the dates closed first, shows the visit the API sent and says why', async () => {
  const title = 'These dates are closed, so nothing moved.';
  await openOffer(conflict('proposal_closed', title, pickedForPro()));

  await fireEvent.press(await screen.findByRole('button', { name: withdrawLabel }));

  expect(await screen.findByText(title)).toBeOnTheScreen();
  expect(
    await screen.findByRole('heading', { name: 'Morgan picked Saturday, January 16' }),
  ).toBeOnTheScreen();
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(pickedForPro());
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it('says the date still stands when the withdraw fails on the server, and a new tap gets a new key', async () => {
  const { calls } = await openOffer([
    problem(500, 'server_error', 'Server error'),
    ok(keptDate('pro')),
  ]);

  await fireEvent.press(await screen.findByRole('button', { name: withdrawLabel }));

  expect(
    await screen.findByText(
      'We couldn’t save that. Your Thursday, January 14 visit still stands. Try again, or ask for a person.',
    ),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: withdrawLabel }));

  expect(await screen.findByText(keptForPro)).toBeOnTheScreen();
  const keys = withdraws(calls).map((call) => call.headers['Idempotency-Key']);
  expect(keys[1]).not.toBe(keys[0]);
});

it('turns the withdraw off offline', async () => {
  await openVisit(dana, datesSent());
  expect(await screen.findByRole('button', { name: withdrawLabel })).toBeEnabled();

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getByRole('button', { name: withdrawLabel })).toBeDisabled();
});

it('row 11: keeps "I can’t make …" open and shows why no more dates can be offered', async () => {
  await openVisit(dana, twoOffersUsed());

  expect(await screen.findByRole('button', { name: cantMake })).toBeEnabled();
  expect(screen.getByText(limitLabel)).toBeOnTheScreen();
});

it('row 6: shows the pro the day the customer picked, and the day that left their list', async () => {
  await openVisit(dana, pickedForPro());

  expect(
    await screen.findByRole('heading', { name: 'Morgan picked Saturday, January 16' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Thursday, January 14 is off your list.')).toBeOnTheScreen();
  expect(
    screen.getByLabelText('Moved from Thursday, January 14 to Saturday, January 16'),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.queryByText(/moved it to/)).toBeNull();
});

it('row 9: tells each side in its own words that the date stands, under the status', async () => {
  await openVisit(dana, keptDate('pro'));
  expect(await screen.findByText(keptForPro)).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
});

it('row 9 for the customer: the sentence under the status, with the window still shown', async () => {
  await openVisit(morgan, keptDate('customer'));

  expect(await screen.findByText(keptForCustomer)).toBeOnTheScreen();
  // A sentence, not a tag: the status stays "Confirmed".
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Your window')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Change the date' })).toBeEnabled();
});

describe('checking the dates sent', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it('asks for the pro’s visit again every 15 seconds while the dates wait for an answer', async () => {
    const { calls } = await openVisit(dana, datesSent());
    await screen.findByRole('heading', { name: sentTitle });
    expect(visitReads(calls)).toHaveLength(1);

    await wait(poll.proposal - 100);
    expect(visitReads(calls)).toHaveLength(1);
    await wait(100);
    expect(visitReads(calls)).toHaveLength(2);
  });

  it('does not ask once the dates are closed', async () => {
    const { calls } = await openVisit(dana, keptDate('pro'));
    await screen.findByText(keptForPro);

    await wait(poll.proposal * 3);

    expect(visitReads(calls)).toHaveLength(1);
  });
});

it('draws the offered days from the API’s parts', async () => {
  await openVisit(dana, datesSent());

  const saturday = within(await screen.findByLabelText('Saturday, January 16'));
  expect(saturday.getByText('Sat')).toBeOnTheScreen();
  expect(saturday.getByText('16')).toBeOnTheScreen();
});
