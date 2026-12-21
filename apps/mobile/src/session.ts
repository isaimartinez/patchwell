import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type { Session } from '@/api/types';
import { brand } from '@/brand';
import { inFrame } from '@/frame';
import { queryClient } from '@/query';
import { forgetJustMoved } from '@/visits/just-moved';

// The signed-in person. Kept in memory: closing the app signs them out. On web the tab keeps it too
// (#71), so a refresh does not sign them out; closing the tab does.

const key = `${brand.id}-session`;

/**
 * The tab's own storage, or null where there is none to use. The two sides of /both are frames of
 * one tab and would share it, so a frame keeps its person in memory only.
 */
function tabStorage() {
  if (Platform.OS !== 'web' || inFrame()) return null;
  try {
    return window.sessionStorage;
  } catch {
    return null; // the browser blocks it
  }
}

function kept(): Session | null {
  try {
    const session: Partial<Session> | null = JSON.parse(tabStorage()?.getItem(key) ?? 'null');
    return typeof session?.token === 'string' && session.user
      ? { token: session.token, user: session.user }
      : null;
  } catch {
    return null;
  }
}

function keep(session: Session | null) {
  try {
    if (session) tabStorage()?.setItem(key, JSON.stringify(session));
    else tabStorage()?.removeItem(key);
  } catch {
    // Memory still has it, until a refresh.
  }
}

let current = kept();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getSession() {
  return current;
}

export function setSession(session: Session) {
  current = session;
  keep(session);
  emit();
}

/** Forgets the tab’s copy only: signing out does it first, so a refresh meanwhile does not undo it. */
export function forgetInTab() {
  keep(null);
}

/** Forgets the token and everything loaded with it, so the next person sees none of it. */
export function clearSession() {
  if (current === null) return;
  current = null;
  keep(null);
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
