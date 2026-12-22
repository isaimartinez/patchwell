import { Platform } from 'react-native';

import { brand } from '@/brand';
import { queryClient } from '@/query';

// Two apps open in the same browser, such as the two sides of /both (#71), tell each other when a
// change was saved. It carries no data: whoever hears it asks the API again, with its own session.
// It is not push. Between two devices, a change shows the next time the app asks: `usePolling`.

/** What a change to a visit can leave old: its row, its notices and the days each person can pick. */
const lists = [['visits'], ['notifications'], ['move-options'], ['reschedule-options']] as const;

/** The API writes a notice just after it answers the change, from its queue: ask again by then. */
const noticeDelay = 4000;

let channel: BroadcastChannel | null = null;

/** Listens for the other apps' changes. Only on web, and only where the browser can do it. */
export function watchOtherApps() {
  if (Platform.OS !== 'web' || typeof BroadcastChannel === 'undefined') return () => {};
  const opened = new BroadcastChannel(`${brand.id}-changes`);
  let later: ReturnType<typeof setTimeout> | undefined;
  let visitIsOld = false;

  // While this app saves its own change, an answer from before it would land on top of it. So the
  // open visit waits until nothing is being saved.
  const askForVisit = () => {
    if (!visitIsOld || queryClient.isMutating() > 0) return;
    visitIsOld = false;
    void queryClient.invalidateQueries({ queryKey: ['visit'] });
  };
  const stopWaiting = queryClient.getMutationCache().subscribe(askForVisit);

  opened.onmessage = () => {
    for (const queryKey of lists) void queryClient.invalidateQueries({ queryKey });
    visitIsOld = true;
    askForVisit();
    clearTimeout(later);
    later = setTimeout(
      () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      noticeDelay,
    );
  };
  channel = opened;

  return () => {
    clearTimeout(later);
    stopWaiting();
    opened.close();
    if (channel === opened) channel = null;
  };
}

/** Tells the other apps in this browser that a change was saved. */
export function tellOtherApps() {
  channel?.postMessage('changed');
}
