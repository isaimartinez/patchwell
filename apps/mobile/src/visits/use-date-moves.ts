import { focusManager } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';

import type { Visit } from '@/api/types';
import { movedFor } from '@/theme/motion';

type Dates = ReadonlyMap<string, string>;
const none: Dates = new Map();

const isActive = () => focusManager.isFocused();

/** The list is on screen: no other screen covers it, and the app is not in the background. */
function useInView() {
  const active = useSyncExternalStore(focusManager.subscribe, isActive, isActive);
  return useIsFocused() && active;
}

/**
 * The visits whose date just changed on this list, each with the ISO date it showed before (#71).
 *
 * It compares what the list showed with what the API sends now, whoever moved it. A visit seen for
 * the first time has not moved. A change that lands while the list is out of view is only noted: to
 * play it later, the row would have to go back to the old day first.
 */
export function useDateMoves(rows: Visit[]): Dates {
  const inView = useInView();
  const [shown, setShown] = useState(none);
  const [moves, setMoves] = useState(none);

  // A map first: two pages can bring the same visit, with different dates.
  const now = new Map(rows.map((row) => [String(row.id), row.scheduled_date.date]));
  const changed = [...now].filter(([id, date]) => shown.get(id) !== date);
  if (changed.length > 0) {
    const moved = changed.flatMap(([id]) => {
      const was = shown.get(id);
      return was === undefined ? [] : [[id, was] as const];
    });
    setShown(new Map([...shown, ...changed]));
    if (inView && moved.length > 0) setMoves(new Map([...moves, ...moved]));
  }

  // Once played, a move is forgotten, so a row drawn anew does not play it again.
  useEffect(() => {
    if (moves.size === 0) return;
    const played = setTimeout(() => setMoves(none), movedFor);
    return () => clearTimeout(played);
  }, [moves]);

  return moves;
}
