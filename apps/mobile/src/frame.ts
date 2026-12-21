import { Platform } from 'react-native';

/** True where the app runs inside another page: a side of /both (#71). Never on iOS or Android. */
export function inFrame() {
  return Platform.OS === 'web' && window.self !== window.top;
}

/**
 * The frames of a tab share one browser history, so a step back in one side of /both also took the
 * other side back. A frame writes no steps to it and takes none: the router keeps its own list of
 * screens, and the app's own back buttons use that. Outside a frame nothing changes.
 */
export function keepHistoryApart() {
  if (!inFrame()) return;
  const { history } = window;
  history.pushState = history.replaceState.bind(history);
  history.go = () => {};
}
