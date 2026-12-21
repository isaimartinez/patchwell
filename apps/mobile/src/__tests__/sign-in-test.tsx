import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { brand } from '@/brand';
import { getSession } from '@/session';
import { dana, fakeApi, problem } from '@/testing/fake-api';

const noVisits = { status: 200, body: { data: [], meta: { next_cursor: null } } };

it('shows the brand’s heading and one button per sample person of the brand, nothing else', async () => {
  await renderRouter('./src/app');

  expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  const buttons = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
  expect(buttons).toEqual(
    brand.config.demoPeople.map((person) => `Continue as ${person.name}, ${person.role}`),
  );
});

it('draws a card per person: their initials, name, role and what the role does (#64)', async () => {
  await renderRouter('./src/app');
  await screen.findByText(brand.config.strings.signInHeading);

  const does = {
    customer: 'Books visits and changes their dates',
    pro: 'Does the visits, and offers new dates when needed',
  };
  for (const person of brand.config.demoPeople) {
    const card = within(
      screen.getByRole('button', { name: `Continue as ${person.name}, ${person.role}` }),
    );
    expect(card.getByTestId('avatar', { includeHiddenElements: true })).toHaveTextContent(
      person.name.charAt(0),
    );
    expect(card.getByText(person.name)).toBeOnTheScreen();
    expect(card.getByText(person.role === 'pro' ? 'Pro' : 'Customer')).toBeOnTheScreen();
    expect(card.getByText(does[person.role])).toBeOnTheScreen();
  }
});

it('signs in with the person’s email and the build’s brand, and opens their visits', async () => {
  const pro = brand.config.demoPeople.find((person) => person.role === 'pro')!;
  const { calls } = fakeApi({
    'POST /auth/token': { status: 201, body: { data: { token: 'tok-d', user: dana } } },
    'GET /visits': noVisits,
  });
  await renderRouter('./src/app');

  await fireEvent.press(
    await screen.findByRole('button', { name: `Continue as ${pro.name}, pro` }),
  );

  expect(await screen.findByText('Your visits')).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits');
  expect(calls[0]).toMatchObject({
    method: 'POST',
    path: '/auth/token',
    body: { email: pro.email, brand: brand.id },
  });
  expect(getSession()?.token).toBe('tok-d');
});

it('stays on sign-in and says so when it fails', async () => {
  fakeApi({ 'POST /auth/token': problem(404, 'not_found', 'Not found.') });
  await renderRouter('./src/app');

  await fireEvent.press(
    await screen.findByRole('button', {
      name: `Continue as ${brand.config.demoPeople[0]!.name}, ${brand.config.demoPeople[0]!.role}`,
    }),
  );

  expect(await screen.findByText('We couldn’t sign you in. Try again.')).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
  expect(getSession()).toBeNull();
});

it('sends a signed-out person back to sign-in', async () => {
  await renderRouter('./src/app', { initialUrl: '/visits' });

  expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  expect(screen).toHavePathname('/');
});
