import { onlineManager } from '@tanstack/react-query';
import { router } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import type { Visit } from '@/api/types';
import { setSession } from '@/session';
import {
  dana,
  fakeApi,
  morgan,
  movable,
  movedFromPicker,
  openDays,
  openProposal,
  proVisit,
  type Reply,
  visit,
  withAssistant,
} from '@/testing/fake-api';
import { backToPhone, onWeb } from '@/testing/window';

afterEach(() => {
  backToPhone();
  onlineManager.setOnline(true);
});

const ok = (data: unknown) => ({ status: 200, body: { data } });
const page = (data: Visit[]) => ({ status: 200, body: { data, meta: { next_cursor: null } } });
const day = (date: string, label: string) => ({ scheduled_date: { date, label } });

const first = movable({ id: 'v1' });
const asks = openProposal({ id: 'v2', ...day('2027-01-16', 'Saturday, January 16') });
const past = visit({
  id: 'v3',
  ...day('2027-01-04', 'Monday, January 4'),
  status: 'completed',
  notice: { code: 'completed', label: 'Done' },
  allowed_actions: [],
});

async function open(url: string, user = morgan, routes: Record<string, Reply | Reply[]> = {}) {
  setSession({ token: 'tok', user });
  const api = fakeApi({
    'GET /visits': page([first, asks, past]),
    'GET /visits/v1': ok(first),
    'GET /visits/v2': ok(asks),
    'GET /visits/v3': ok(past),
    'GET /notifications': page([]),
    ...routes,
  });
  await renderRouter('./src/app', { initialUrl: url });
  await screen.findAllByTestId('visit-row');
  return api;
}

const side = () => within(screen.getByTestId('visit-side'));
const pane = () => within(screen.getByTestId('visit-pane'));
const row = (date: string) => side().getByRole('button', { name: `Lawn mowing, ${date}` });

describe('visits on a wide web window (#71)', () => {
  beforeEach(() => onWeb(1440));

  it('groups the customer’s visits: the ones to answer first, then coming up and earlier', async () => {
    await open('/visits/v1');

    const headings = side()
      .getAllByRole('heading')
      .map((heading) => heading.props.children);
    expect(headings).toEqual(['Your visits', 'Needs your answer', 'Coming up', 'Earlier']);
    expect(
      side()
        .getAllByTestId('visit-row')
        .map((item) => item.props.accessibilityLabel),
    ).toEqual([
      'Lawn mowing, Saturday, January 16',
      'Lawn mowing, Thursday, January 14',
      'Lawn mowing, Monday, January 4',
    ]);
  });

  it('leaves out a group with no visits', async () => {
    await open('/visits/v1', dana, {
      'GET /visits': page([proVisit()]),
      'GET /visits/v1': ok(proVisit()),
    });

    expect(side().getByRole('heading', { name: 'Coming up' })).toBeOnTheScreen();
    expect(side().queryByRole('heading', { name: 'Needs your answer' })).toBeNull();
    expect(side().queryByRole('heading', { name: 'Earlier' })).toBeNull();
  });

  it('opens the visit that waits for an answer when none is open, and marks it', async () => {
    await open('/visits');

    await waitFor(() => expect(screen).toHavePathname('/visits/v2'));
    expect(row('Saturday, January 16')).toHaveProp('aria-current', 'page');
    expect(row('Thursday, January 14')).not.toHaveProp('aria-current', 'page');
  });

  it('shows the visit with no way back to a list that is already in view', async () => {
    await open('/visits/v1');

    expect(await pane().findByText('Change the date')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Visits' })).toBeNull();
  });

  it('opens another visit in the pane, in place of the one there', async () => {
    await open('/visits/v1');

    await fireEvent.press(row('Monday, January 4'));

    await waitFor(() => expect(screen).toHavePathname('/visits/v3'));
    expect(row('Monday, January 4')).toHaveProp('aria-current', 'page');
    expect(pane().queryByText('Change the date')).toBeNull();
  });

  it('moves a visit with the list still there, and the row follows', async () => {
    const moved = movedFromPicker();
    await open('/visits/v1', morgan, {
      'GET /visits': [page([first, asks, past]), page([first, asks, past]), page([moved])],
      'GET /visits/v1/move-options': ok(openDays()),
      'POST /visits/v1/move': ok(moved),
    });

    await fireEvent.press(await pane().findByRole('button', { name: 'Change the date' }));
    expect(await pane().findByText('Pick a new date')).toBeOnTheScreen();
    expect(row('Thursday, January 14')).toHaveProp('aria-current', 'page');
    await fireEvent.press(await pane().findByRole('radio', { name: 'Saturday, January 16' }));
    await fireEvent.press(pane().getByRole('button', { name: /^Move to/ }));

    expect(await pane().findByText('Done. Dana is coming Saturday, January 16.')).toBeOnTheScreen();
    expect(screen).toHavePathname('/visits/v1');
    await waitFor(() => expect(side().getAllByTestId('visit-row')).toHaveLength(1));
    expect(row('Saturday, January 16')).toBeOnTheScreen();
  });

  it('from the picker, a tap on the same visit goes back to it, and on another one opens it', async () => {
    await open('/visits/v1', morgan, { 'GET /visits/v1/move-options': ok(openDays()) });
    await fireEvent.press(await pane().findByRole('button', { name: 'Change the date' }));
    expect(screen).toHavePathname('/visits/v1/move');

    await fireEvent.press(row('Thursday, January 14'));
    await waitFor(() => expect(screen).toHavePathname('/visits/v1'));

    await fireEvent.press(await pane().findByRole('button', { name: 'Change the date' }));
    await fireEvent.press(row('Saturday, January 16'));
    await waitFor(() => expect(screen).toHavePathname('/visits/v2'));
    expect(pane().queryByText('Pick a new date')).toBeNull();
    // Nothing of the last visit stays under this one.
    expect(router.canDismiss()).toBe(false);
  });

  it('asks the assistant about the open visit', async () => {
    const other = withAssistant({ id: 'v4', ...day('2027-01-21', 'Thursday, January 21') });
    await open('/visits/v4', morgan, {
      'GET /visits': page([withAssistant({ id: 'v1' }), other]),
      'GET /visits/v4': ok(other),
    });

    expect(await side().findByText('About Thursday, January 21')).toBeOnTheScreen();
  });

  it('says in the list why the pane is empty: no visits', async () => {
    setSession({ token: 'tok', user: morgan });
    fakeApi({ 'GET /visits': page([]), 'GET /notifications': page([]) });
    await renderRouter('./src/app', { initialUrl: '/visits' });

    expect(await screen.findByText('No visits booked')).toBeOnTheScreen();
    expect(screen).toHavePathname('/visits');
  });

  it('offline, with no list yet, leaves the pane empty and lets the list say why', async () => {
    onlineManager.setOnline(false);
    setSession({ token: 'tok', user: morgan });
    fakeApi({ 'GET /visits': page([first]), 'GET /notifications': page([]) });
    await renderRouter('./src/app', { initialUrl: '/visits' });

    expect(await side().findByText(/You’re offline/)).toBeOnTheScreen();
    expect(pane().queryByLabelText('Loading a visit')).toBeNull();
  });
});

it('on a narrow window the list is the whole screen, ungrouped, as before', async () => {
  onWeb(1023);
  await open('/visits');

  expect(screen.queryByTestId('visit-side')).toBeNull();
  expect(screen.queryByText('Coming up')).toBeNull();
  expect(screen).toHavePathname('/visits');
});
