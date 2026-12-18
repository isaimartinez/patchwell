import { useSyncExternalStore } from 'react';

import type { Session } from '@/api/types';
import { queryClient } from '@/query';
import { forgetJustMoved } from '@/visits/just-moved';

// The signed-in person. Kept in memory only: closing the app signs them out.

let current: Session | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getSession() {
  return current;
}

export function setSession(session: Session) {
  current = session;
  emit();
}

/** Forgets the token and everything loaded with it, so the next person sees none of it. */
export function clearSession() {
  if (current === null) return;
  current = null;
  queryClient.clear();
  forgetJustMoved();
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession() {
  return useSyncExternalStore(subscribe, getSession, getSession);
}
