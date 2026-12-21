import { Platform } from 'react-native';

const step: Record<string, 1 | -1 | undefined> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** The keys' event, with only what is read from it. */
type KeyEvent = {
  key: string;
  target: unknown;
  currentTarget: { querySelectorAll: (selector: string) => ArrayLike<HTMLElement> };
  preventDefault: () => void;
};

/**
 * The keys a browser gives its own radios (#71), for a `radiogroup` view on web: Space picks the
 * day in focus, and the arrows pick the next or the one before, past the ones that are off. React
 * Native Web only answers Enter on a `radio`. Elsewhere there is nothing to add.
 *
 * Typed as an object: React Native types `onKeyDown` for its own events, and on web it is the DOM's.
 */
export function radioKeys(): object {
  if (Platform.OS !== 'web') return {};
  return {
    onKeyDown: (event: KeyEvent) => {
      const move = step[event.key];
      if (move === undefined && event.key !== ' ') return;
      const radios = Array.from(
        event.currentTarget.querySelectorAll('[role=radio]:not([aria-disabled=true])'),
      );
      const at = radios.findIndex((radio) => radio === event.target);
      if (at < 0) return;
      event.preventDefault(); // Space and the arrows would scroll the page
      const next = radios[(at + (move ?? 0) + radios.length) % radios.length];
      next?.focus();
      next?.click();
    },
  };
}
