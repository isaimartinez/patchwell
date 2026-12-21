import { Platform } from 'react-native';

import { brand } from '@/brand';
import { queryClient } from '@/query';

// Two apps open in the same browser, such as the two sides of /both (#71), tell each other when a
// change was saved. It carries no data: whoever hears it asks the API again, with its own session.
// It is not push. Between two devices, a change shows the next time the app asks.

let channel: BroadcastChannel | null = null;

function askAgain() {
  void queryClient.invalidateQueries({ queryKey: ['visits'] });
  void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  // While this side saves its own change, an answer from before it would land on top of it.
  if (queryClient.isMutating() === 0) void queryClient.invalidateQueries({ queryKey: ['visit'] });
}

/** Listens for the other apps' changes. Only on web, and only where the browser can do it. */
export function watchOtherApps() {
  if (Platform.OS !== 'web' || typeof BroadcastChannel === 'undefined') return () => {};
  const opened = new BroadcastChannel(`${brand.id}-changes`);
  opened.onmessage = askAgain;
  channel = opened;
  return () => {
    opened.close();
    if (channel === opened) channel = null;
  };
}

/** Tells the other apps in this browser that a change was saved. */
export function tellOtherApps() {
  channel?.postMessage('changed');
}
