import NetInfo from '@react-native-community/netinfo';
import { type FetchStatus, focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { retryChange, retryDelay, retryRead } from '@/api/retry';
import { poll } from '@/theme/requests';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: retryRead, retryDelay },
    mutations: { retry: retryChange, retryDelay },
  },
});

/** Refetch when the app comes back to the front. Browsers already do this on their own. */
export function watchAppFocus() {
  if (Platform.OS === 'web') return () => {};
  const subscription = AppState.addEventListener('change', (state) =>
    focusManager.setFocused(state === 'active'),
  );
  return () => subscription.remove();
}

/**
 * Online or not, from NetInfo on iOS and Android. On the web, React Query already listens to the
 * browser's online and offline events. Offline, queries keep their last data and changes wait.
 */
export function watchOnline() {
  if (Platform.OS === 'web') return () => {};
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => setOnline(state.isConnected !== false)),
  );
  return () => {};
}

const isOnline = () => onlineManager.isOnline();

export function useOnline() {
  return useSyncExternalStore(onlineManager.subscribe, isOnline, isOnline);
}

/**
 * Nothing loaded yet, and the request waits for signal. React Query also pauses a retry while a web
 * page is in the background, which is not offline: that screen keeps its loading blocks, and the
 * retry runs once the page is in front again (#60).
 */
export function waitsForSignal(
  query: { isPending: boolean; fetchStatus: FetchStatus },
  online: boolean,
) {
  return !online && query.isPending && query.fetchStatus === 'paused';
}

/**
 * What is on screen could not be refreshed for a minute. The app asks again on its own (#71), so one
 * failed check is not worth a word while the rest is fresh.
 */
export function couldNotRefresh(query: {
  isRefetchError: boolean;
  errorUpdatedAt: number;
  dataUpdatedAt: number;
}) {
  return query.isRefetchError && query.errorUpdatedAt - query.dataUpdatedAt >= poll.quiet;
}

/** "2:40 pm": when the data on screen was loaded. It is a clock time, not a visit date. */
export function clockTime(ms: number) {
  const time = new Date(ms);
  const hours = time.getHours();
  const minutes = String(time.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
}
