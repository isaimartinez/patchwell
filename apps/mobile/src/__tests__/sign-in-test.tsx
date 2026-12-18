import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { getSession } from '@/session';
import { dana, fakeApi, problem } from '@/testing/fake-api';

const noVisits = { status: 200, body: { data: [], meta: { next_cursor: null } } };

it('offers one button per sample person and nothing else', async () => {
  await renderRouter('./src/app');

  expect(await screen.findByText('Who’s using the app?')).toBeOnTheScreen();
  const buttons = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
  expect(buttons).toEqual([
    'Continue as Morgan, customer',
    'Continue as Dana, pro',
    'Continue as Kai, pro',
  ]);
});

it('signs in with the person’s email and opens their visits', async () => {
  const { calls } = fakeApi({
    'POST /auth/token': { status: 201, body: { data: { token: 'tok-d', user: dana } } },
    'GET /visits': noVisits,
  });
  await renderRouter('./src/app');

  await fireEvent.press(await screen.findByRole('button', { name: 'Continue as Dana, pro' }));

  expect(await screen.findByText('Your visits')).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits');
  expect(calls[0]).toMatchObject({
    method: 'POST',
    path: '/auth/token',
    body: { email: 'dana@patchwell.test' },
  });
  expect(getSession()?.token).toBe('tok-d');
});

it('stays on sign-in and says so when it fails', async () => {
  fakeApi({ 'POST /auth/token': problem(422, 'validation_failed', 'The email is not known') });
  await renderRouter('./src/app');

  await fireEvent.press(
    await screen.findByRole('button', { name: 'Continue as Morgan, customer' }),
  );

  expect(await screen.findByText('We couldn’t sign you in. Try again.')).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
  expect(getSession()).toBeNull();
});

it('sends a signed-out person back to sign-in', async () => {
  await renderRouter('./src/app', { initialUrl: '/visits' });

  expect(await screen.findByText('Who’s using the app?')).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
});
