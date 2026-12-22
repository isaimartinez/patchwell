import { useMutation } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { ApiError, newIdempotencyKey } from '@/api/client';
import type { Visit } from '@/api/types';
import { hapticConfirmed, hapticFailed } from '@/haptics';
import { queryClient } from '@/query';
import { tellOtherApps } from '@/sync';

/** What still stands when the API answered that the change was not saved. */
export function stillStands(visit: Visit) {
  return `We couldn’t save that. Your ${visit.scheduled_date.label} visit still stands. Try again, or ask for a person.`;
}

/** The same for the pro, who has no "Ask for a person" to point to. */
export function stillStandsForPro(visit: Visit) {
  return `We couldn’t save that. Your ${visit.scheduled_date.label} visit still stands. Try again.`;
}

/** A day that filled up before the move reached it. The visit still stands. */
export function takenSentence(label: string, visit: Visit) {
  return `${label} was just taken. Your ${visit.scheduled_date.label} visit still stands, so pick another when you’re ready.`;
}

/** No answer came back, so the change may or may not have been saved. */
export const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';

/**
 * A change to the visit, sent as one intent with one key. What it changes travels with the request,
 * so a retry sends exactly what the tap meant, whatever the screen shows by then.
 *
 * - No answer came back: the request may have been saved. The intent and its key stay, and are sent
 *   again by the automatic retry or the next tap, so the API answers with the saved response.
 * - The API answered: it keeps no key for an error, so the next tap is a new intent with a new key.
 *   A 409 carries the visit as it is now, which replaces the one on screen. `onClosed` gets its
 *   title, and the error for screens that tell one code from another.
 */
export function useChange<Change, Result>(
  id: string,
  group: string | null,
  run: (change: Change, key: string) => Promise<Result>,
  {
    onDone,
    onClosed,
  }: { onDone: (result: Result) => void; onClosed: (title: string, error: ApiError) => void },
) {
  const intent = useRef<{ change: Change; key: string } | null>(null);
  const [unanswered, setUnanswered] = useState(false);
  const mutation = useMutation({
    mutationKey: group ? [group, id] : undefined,
    mutationFn: ({ change, key }: { change: Change; key: string }) => run(change, key),
    // A check of the visit already on its way would bring back the visit from before the change.
    onMutate: () => queryClient.cancelQueries({ queryKey: ['visit', id] }),
    onSuccess: (result) => {
      intent.current = null;
      setUnanswered(false);
      tellOtherApps();
      hapticConfirmed();
      onDone(result);
    },
    onError: (error) => {
      hapticFailed();
      if (!(error instanceof ApiError)) {
        setUnanswered(true);
        return;
      }
      intent.current = null;
      setUnanswered(false);
      if (error.visit) {
        // The visit changed on the server first: its row is old, and a notice may say why.
        queryClient.setQueryData(['visit', id], error.visit);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        onClosed(error.title, error);
      }
    },
  });
  const { reset } = mutation;
  const forget = useCallback(() => {
    intent.current = null;
    setUnanswered(false);
    reset();
  }, [reset]);
  return {
    mutation,
    /** Drops the last try and its intent. Only for when what it would change is closed for good. */
    forget,
    /** True while the last try got no answer: the intent is still open. */
    unanswered,
    /** Sends this change, or, after no answer, the intent still open with its key. */
    send: (change: Change) => {
      intent.current ??= { change, key: newIdempotencyKey() };
      mutation.mutate(intent.current);
    },
  };
}
