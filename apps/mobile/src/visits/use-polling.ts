import { focusManager, onlineManager, type Query } from '@tanstack/react-query';
import { useEffect } from 'react';

import { ApiError } from '@/api/errors';
import { queryClient } from '@/query';
import { poll } from '@/theme/requests';

/** The visit answered 404: it is gone, or no longer the reader's, and asking again changes nothing. */
const gone = (query: Query) =>
  query.state.error instanceof ApiError && query.state.error.status === 404;

/**
 * The last request was for more rows and failed: a check would take away its "Try again". It gives
 * way once the rows are old, since nothing else on screen says that they are.
 */
const keepsTryAgain = (query: Query) =>
  query.state.status === 'error' &&
  query.state.fetchMeta?.fetchMore?.direction === 'forward' &&
  Date.now() - query.state.dataUpdatedAt < poll.quiet;

/**
 * Asks again, every `poll.every`, for what is in view, so a change made on another device shows
 * without a refresh (#71). In the same browser, `sync.ts` tells at once.
 *
 * One timer for the whole app, so each thing is asked for once however many screens draw it: the
 * `open` visit, also under its picker or its chat, and the visits and the notices while the list is
 * in view. The chat itself is not: nobody else writes in it.
 *
 * It skips a turn in the background, offline, and while a change is being saved, since an answer from
 * before the change would land on top of it. A request still on its way is left to finish.
 */
export function usePolling(open: string | null, listInView: boolean) {
  useEffect(() => {
    const isDue = (query: Query) => {
      // A first load that failed says so with its own "Try again": asking would blink its blocks.
      if (query.state.data === undefined) return false;
      const [what, id] = query.queryKey;
      if (what === 'visit') return id === open && !gone(query);
      return listInView && (what === 'visits' || what === 'notifications') && !keepsTryAgain(query);
    };
    const timer = setInterval(() => {
      if (!focusManager.isFocused() || !onlineManager.isOnline()) return;
      if (queryClient.isMutating() > 0) return;
      void queryClient.refetchQueries(
        { type: 'active', predicate: isDue },
        { cancelRefetch: false },
      );
    }, poll.every);
    return () => clearInterval(timer);
  }, [open, listInView]);
}
