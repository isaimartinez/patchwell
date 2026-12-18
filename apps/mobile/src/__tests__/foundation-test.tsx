import { useQuery } from '@tanstack/react-query';
import { isLoaded } from 'expo-font';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import { brand } from '@/brand';
import { duration, spring } from '@/theme/motion';
import { fonts } from '@/theme/tokens';

// These cover the setup every screen depends on.

it('opens on the home route with the brand’s wordmark and every font of the theme', async () => {
  await renderRouter('./src/app');

  expect(screen).toHavePathname('/');
  expect(await screen.findByText(brand.config.wordmark.text)).toBeOnTheScreen();
  for (const family of Object.values(fonts)) expect(isLoaded(family)).toBe(true);
});

it.each(['first', 'second'])(
  'gives screens a query client that is new in each test: %s',
  async (answer) => {
    function Screen() {
      const { data } = useQuery({ queryKey: ['answer'], queryFn: async () => answer });
      return <Text>{data}</Text>;
    }
    await renderRouter({ _layout: RootLayout, index: Screen });

    expect(await screen.findByText(answer)).toBeOnTheScreen();
  },
);

it('shows an error at once, with no retries', async () => {
  function Screen() {
    const { isError } = useQuery({
      queryKey: ['fails'],
      queryFn: () => Promise.reject(new Error()),
    });
    return <Text>{isError ? 'Failed' : 'Loading'}</Text>;
  }
  await renderRouter({ _layout: RootLayout, index: Screen });

  expect(await screen.findByText('Failed')).toBeOnTheScreen();
});

it('loads the motion tokens, which need Reanimated', () => {
  for (const ms of Object.values(duration)) {
    expect(ms).toBeGreaterThanOrEqual(150);
    expect(ms).toBeLessThanOrEqual(300);
  }
  for (const config of Object.values(spring)) expect(config.mass).toBe(1);
});
