import type { TextStyle } from 'react-native';

import { fluid } from './tokens';

/**
 * Type for the entry on a wide web window (#71): it grows with the window's width, but no
 * more than its height allows, and stays between the token's smallest and largest size.
 */
export function fluidType(
  name: keyof typeof fluid,
  window: { width: number; height: number },
): TextStyle & { fontSize: number; letterSpacing: number } {
  const { fontFamily, min, max, ofWidth, ofHeight, line, spacing } = fluid[name];
  const wanted = Math.min(window.width * ofWidth, window.height * ofHeight);
  const fontSize = Math.round(Math.min(max, Math.max(min, wanted)));
  return {
    fontFamily,
    fontSize,
    lineHeight: Math.round(fontSize * line),
    letterSpacing: fontSize * spacing,
  };
}
