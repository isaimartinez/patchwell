import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import type { User, Visit } from '@/api/types';
import { setSession } from '@/session';
import { dana, fakeApi, morgan, movedByPro, proVisit, visit } from '@/testing/fake-api';

// The pro's side of the visit screen (#17, step 10): the way into "When can you come?" and row 3.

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
