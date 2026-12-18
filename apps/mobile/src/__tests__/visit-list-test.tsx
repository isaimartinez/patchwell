import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import type { User, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { getSession, setSession } from '@/session';
import {
  dana,
  fakeApi,
  lookingForPro,
  morgan,
  openProposal,
  problem,
  visit,
} from '@/testing/fake-api';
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

it('draws the status in the words the API sent', async () => {
  fakeApi({
    'GET /visits': page([visit({ status: 'needs_pro', status_label: 'Finding you a new pro' })]),
  });
  await openList(morgan);

  expect(await screen.findByText('Finding you a new pro')).toBeOnTheScreen();
  expect(screen.queryByText('Looking for a pro')).toBeNull();
});

it('marks a visit with an open proposal in the words the API sent', async () => {
  fakeApi({ 'GET /visits': page([openProposal()]) });
  await openList(morgan);

  expect(await screen.findByText('Waiting for you')).toBeOnTheScreen();
  expect(screen.queryByText('Confirmed')).toBeNull();
  expect(screen.getByText('With Dana R.')).toBeOnTheScreen();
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
  expect(calls.map((call) => call.path)).toEqual(['/visits', '/visits?cursor=next%3D%3D']);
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

it('keeps the rows when a refresh fails', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  fakeApi({ 'GET /visits': [page([visit()]), failed, failed, failed, page([visit()])] });
  await openList(morgan);
  await screen.findByText('Thursday, January 14');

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
