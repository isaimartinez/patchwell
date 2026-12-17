import { renderRouter, screen } from 'expo-router/testing-library';

import { duration, spring } from '@/theme/motion';

// These cover the setup every screen depends on.

it('opens on the home route with the providers and fonts in place', async () => {
  await renderRouter('./src/app');

  expect(screen).toHavePathname('/');
  expect(await screen.findByText('Patchwell')).toBeOnTheScreen();
});

it('loads the motion tokens, which need Reanimated', () => {
  for (const ms of Object.values(duration)) {
    expect(ms).toBeGreaterThanOrEqual(150);
    expect(ms).toBeLessThanOrEqual(300);
  }
  for (const config of Object.values(spring)) expect(config.mass).toBe(1);
});
