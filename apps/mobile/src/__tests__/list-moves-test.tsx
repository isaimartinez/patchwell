import { focusManager } from '@tanstack/react-query';
import { act, renderRouter, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';

import type { Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import {
  dana,
  fakeApi,
  morgan,
  movedByCustomer,
  movedByPro,
  movedFromPicker,
  openProposal,
  visit,
} from '@/testing/fake-api';
import { movedFor } from '@/theme/motion';

// Which rows of the list play the move, and when (#71). How a row plays it is in motion-test.tsx.

const hidden = { includeHiddenElements: true };
const page = (data: Visit[]) => ({ status: 200, body: { data, meta: { next_cursor: null } } });
const other = visit({
  id: 'v2',
  scheduled_date: { date: '2027-01-28', label: 'Thursday, January 28' },
});

async function openList(user = dana) {
  setSession({ token: 'tok', user });
  await renderRouter('./src/app', { initialUrl: '/visits' });
  await screen.findAllByTestId('visit-row');
}
/** What the other person's change, or a poll, makes the list do. */
const askAgain = () =>
  act(async () => {
    void queryClient.refetchQueries({ queryKey: ['visits'] });
    // Well before `movedFor`: enough for the answer to reach the screen.
    await jest.advanceTimersByTimeAsync(50);
  });
const oldDays = () => screen.queryAllByTestId('day-was', hidden);
/** The days the tiles show at rest, in the order of the list. */
const tiles = () => screen.getAllByTestId('date-tile', hidden);

it('draws every date still when it opens, also one that moved before', async () => {
  fakeApi({ 'GET /visits': page([movedByCustomer(), other]) });
  await openList();
  expect(tiles()).toHaveLength(2);
  expect(oldDays()).toHaveLength(0);
});

it('plays only the visit whose date changed, from the day it showed', async () => {
  fakeApi({ 'GET /visits': [page([visit(), other]), page([movedFromPicker('pro'), other])] });
  await openList();
  await askAgain();

  expect(oldDays()).toHaveLength(1);
  const [moved, still] = tiles().map((tile) => within(tile));
  expect(moved?.getByText('14', hidden)).toBeTruthy();
  expect(moved?.getByText('16', hidden)).toBeTruthy();
  expect(still?.getByText('28', hidden)).toBeTruthy();
});

it('does not play when the same dates come again', async () => {
  const api = fakeApi({ 'GET /visits': page([visit(), other]) });
  await openList();
  const before = api.calls.length;
  await askAgain();

  expect(api.calls.length).toBeGreaterThan(before);
  expect(oldDays()).toHaveLength(0);
});

it('plays for a visit that leaves "Needs your answer" with a new date', async () => {
  fakeApi({ 'GET /visits': [page([openProposal(), other]), page([movedByCustomer(), other])] });
  await openList(morgan);
  expect(screen.getByText('Needs your answer')).toBeOnTheScreen();
  await askAgain();

  expect(screen.queryByText('Needs your answer')).toBeNull();
  expect(oldDays()).toHaveLength(1);
});

it('draws a change plainly when it came while the app was in the background', async () => {
  fakeApi({ 'GET /visits': [page([visit(), other]), page([movedFromPicker('pro'), other])] });
  await openList();
  await act(async () => focusManager.setFocused(false));
  await askAgain();
  await act(async () => focusManager.setFocused(undefined));

  expect(within(tiles()[0]!).getByText('16', hidden)).toBeTruthy();
  expect(oldDays()).toHaveLength(0);
});

it('draws a change plainly when it came under an open visit, and plays the next one', async () => {
  fakeApi({
    'GET /visits': () => Promise.resolve(answer),
    'GET /visits/v2': { status: 200, body: { data: other } },
  });
  let answer = page([visit(), other]);
  await openList();
  await act(async () => router.push('/visits/v2'));
  answer = page([movedFromPicker('pro'), other]);
  await askAgain();
  await act(async () => router.back());
  expect(within(tiles()[0]!).getByText('16', hidden)).toBeTruthy();
  expect(oldDays()).toHaveLength(0);

  answer = page([movedByPro('pro'), other]);
  await askAgain();
  expect(within(oldDays()[0]!).getByText('16', hidden)).toBeTruthy();
});

it('forgets the move once it has played, so nothing plays it again', async () => {
  fakeApi({ 'GET /visits': [page([visit(), other]), page([movedFromPicker('pro'), other])] });
  await openList();
  await askAgain();
  expect(oldDays()).toHaveLength(1);

  await act(() => jest.advanceTimersByTimeAsync(movedFor + 50));
  expect(oldDays()).toHaveLength(0);
});

it('settles when the answer brings the same visit twice, with different dates', async () => {
  // Pages are asked for one by one, so a move between two of them can list a visit in both.
  fakeApi({ 'GET /visits': [page([visit(), other]), page([visit(), movedFromPicker('pro')])] });
  const warned = jest.spyOn(console, 'error').mockImplementation(() => {});
  await openList();
  await askAgain();

  expect(tiles()).toHaveLength(2);
  warned.mockRestore();
});
