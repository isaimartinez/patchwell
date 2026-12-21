import { useColorScheme } from 'react-native';

import { elevations, fades, glass, heroes, palettes, veils, washes } from './tokens';

export type Scheme = keyof typeof palettes;

/**
 * Night is designed (docs/design/identity.md) but off until every screen reads useTheme().
 * Turning it on is this line and `userInterfaceStyle: 'automatic'` in app.config.ts.
 */
export const followDeviceTheme = false;

/** The day or night values. */
export function themeFor(scheme: Scheme) {
  return {
    scheme,
    colors: palettes[scheme],
    glass: glass[scheme],
    elevation: elevations[scheme],
    veil: veils[scheme],
    wash: washes[scheme],
    hero: heroes[scheme],
    fade: fades[scheme],
  };
}

/** The theme in use. Once night is on, it follows the device's light or dark setting. */
export function useTheme() {
  const device = useColorScheme();
  return themeFor(followDeviceTheme && device === 'dark' ? 'dark' : 'light');
}
