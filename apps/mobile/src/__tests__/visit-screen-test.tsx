import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import type { User, Visit } from '@/api/types';
import { getSession, setSession } from '@/session';
import { dana, fakeApi, morgan, problem, type Reply, visit } from '@/testing/fake-api';
import { brand } from '@/brand';

const ok = (data: Visit) => ({ status: 200, body: { data } });

async function openVisit(user: User, ...replies: Reply[]) {
  fakeApi({ 'GET /visits/v1': replies });
  setSession({ token: 'tok', user });
  return renderRouter('./src/app', { initialUrl: '/visits/v1' });
}

/** The buttons a person can tap, without the way back. */
function tappable() {
  return screen
    .getAllByRole('button')
    .filter((button) => !button.props.accessibilityState?.disabled)
    .map((button) => button.props.accessibilityLabel)
    .filter((label) => label !== 'Visits');
}

it('draws the customer’s visit from what the API sent', async () => {
  await openVisit(morgan, ok(visit()));

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Lawn mowing')).toBeOnTheScreen();
  expect(screen.getByText('Dana R.')).toBeOnTheScreen();
  expect(screen.getByText('Your window')).toBeOnTheScreen();
  expect(screen.getByText('Jan 14 to 15')).toBeOnTheScreen();
  expect(tappable()).toEqual(['Ask for a person']);
  expect(screen.queryByText('Change the date')).toBeNull();
  expect(screen.queryByText('Write to the assistant')).toBeNull();
});

it('draws the pro’s visit with the customer and their window', async () => {
  await openVisit(dana, ok(visit({}, 'pro')));

  expect(await screen.findByText('Morgan')).toBeOnTheScreen();
  expect(screen.getByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.getByText('Jan 14 to 15')).toBeOnTheScreen();
  expect(tappable()).toEqual([]);
});

it('greys out a blocked action and shows the API’s reason under it', async () => {
  await openVisit(
    morgan,
    ok(
      visit({
        blocked_actions: [
          {
            action: 'change_date',
            code: 'past_cutoff',
            label: 'Changes closed on Tuesday, January 12, at 10:00 am. A person can still help.',
          },
        ],
      }),
    ),
  );

  const change = await screen.findByRole('button', { name: 'Change the date' });
  expect(change).toBeDisabled();
  expect(
    screen.getByText(
      'Changes closed on Tuesday, January 12, at 10:00 am. A person can still help.',
    ),
  ).toBeOnTheScreen();
  expect(tappable()).toEqual(['Ask for a person']);
});

it('shows only actions the app knows and never offers a date change yet', async () => {
  await openVisit(
    morgan,
    ok(visit({ allowed_actions: ['change_date', 'message_assistant', 'request_person'] })),
  );

  expect(await screen.findByRole('button', { name: 'Change the date' })).toBeDisabled();
  expect(screen.queryByText('Write to the assistant')).toBeNull();
  expect(tappable()).toEqual(['Ask for a person']);
});

it('tells the customer nobody came, with only "Ask for a person"', async () => {
  await openVisit(
    morgan,
    ok(
      visit({
        notice: { code: 'date_passed', label: 'Nobody came' },
        allowed_actions: ['request_person'],
        blocked_actions: [],
      }),
    ),
  );

  expect(await screen.findByText('Nobody came')).toBeOnTheScreen();
  expect(screen.queryByText('Confirmed')).toBeNull();
  expect(screen.queryByText('Change the date')).toBeNull();
  expect(tappable()).toEqual(['Ask for a person']);
});

it('shows the pro a passed date read only', async () => {
  await openVisit(
    dana,
    ok(
      visit({ notice: { code: 'date_passed', label: 'Date passed' }, allowed_actions: [] }, 'pro'),
    ),
  );

  expect(await screen.findByText('Date passed')).toBeOnTheScreen();
  expect(tappable()).toEqual([]);
});

it.each([
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
] as const)('shows a %s visit read only', async (status, label) => {
  await openVisit(
    morgan,
    ok(
      visit({ status, notice: { code: status, label }, allowed_actions: [], blocked_actions: [] }),
    ),
  );

  expect(await screen.findByText(label)).toBeOnTheScreen();
  expect(tappable()).toEqual([]);
});

it('shows still blocks while the visit loads', async () => {
  await openVisit(morgan, 'never');

  expect(await screen.findByLabelText('Loading this visit')).toBeOnTheScreen();
});

it('says the visit could not load after two retries, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  const { calls } = fakeApi({ 'GET /visits/v1': [failed, failed, failed, ok(visit())] });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(
    await screen.findByText('We couldn’t load this visit. Nothing about it has changed.'),
  ).toBeOnTheScreen();
  expect(calls).toHaveLength(3);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
});

it('retries a request that got no answer', async () => {
  const { calls } = fakeApi({ 'GET /visits/v1': ['network', ok(visit())] });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(calls).toHaveLength(2);
});

it('says a visit that is not there is not available, without retrying, with a way back', async () => {
  const { calls } = fakeApi({
    'GET /visits/v1': [problem(404, 'not_found', 'Not found'), ok(visit())],
    'GET /visits': { status: 200, body: { data: [], meta: { next_cursor: null } } },
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(calls).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));

  expect(screen).toHavePathname('/visits');
});

it('goes back to sign-in when the token is no longer valid', async () => {
  await openVisit(morgan, problem(401, 'unauthenticated', 'Unauthenticated'));

  expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  expect(getSession()).toBeNull();
});
