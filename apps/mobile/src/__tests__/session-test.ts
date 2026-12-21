import { Platform } from 'react-native';

import type { Session } from '@/api/types';
import { brand } from '@/brand';

// On web a tab keeps the person signed in through a refresh (#71). Each test loads the module again,
// as a refresh does, over the same tab storage.

type Module = typeof import('@/session');

const key = `${brand.id}-session`;
const morgan = { token: 't1', user: { id: 'u1', name: 'Morgan', role: 'customer' } } as Session;

function tabStorage() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, value: string) => void kept.set(name, value),
    removeItem: (name: string) => void kept.delete(name),
  };
}

let storage = tabStorage();

/** The app opened, or refreshed, in this tab. */
function open({ framed = false, os = 'web' as typeof Platform.OS } = {}) {
  let loaded: Module | undefined;
  // Both registries: what a module imports is loaded at its first use, which may be after this.
  jest.replaceProperty(Platform, 'OS', os);
  jest.isolateModules(() => {
    const native = jest.requireActual<typeof import('react-native')>('react-native');
    jest.replaceProperty(native.Platform, 'OS', os);
    const tab = { sessionStorage: storage, self: 'tab', top: framed ? 'page' : 'tab' };
    Object.assign(globalThis.window, tab);
    loaded = jest.requireActual<Module>('@/session');
  });
  return loaded!;
}

beforeEach(() => {
  storage = tabStorage();
});
afterEach(() => jest.restoreAllMocks());

it('keeps the person signed in through a refresh, in this tab', () => {
  open().setSession(morgan);
  expect(open().getSession()).toEqual(morgan);
});

it('forgets the person on signing out, through a refresh too', () => {
  open().setSession(morgan);
  open().clearSession();
  expect(storage.kept.size).toBe(0);
  expect(open().getSession()).toBeNull();
});

it('neither reads nor writes it in a frame: the two sides of /both share the tab', () => {
  open().setSession(morgan);
  const side = open({ framed: true });
  expect(side.getSession()).toBeNull();

  side.setSession({ ...morgan, token: 't2' });
  side.clearSession();
  expect(open().getSession()).toEqual(morgan);
});

it('stays in memory on iOS and Android', () => {
  open({ os: 'ios' }).setSession(morgan);
  expect(storage.kept.size).toBe(0);
  expect(open({ os: 'ios' }).getSession()).toBeNull();
});

it.each(['not json', '{}', 'null', '{"token":1,"user":{}}'])(
  'starts signed out when what the tab kept is %s',
  (kept) => {
    storage.kept.set(key, kept);
    expect(open().getSession()).toBeNull();
  },
);

it('works in memory when the browser refuses its storage', () => {
  const refuse = () => {
    throw new Error('SecurityError');
  };
  storage = { ...storage, getItem: refuse, setItem: refuse, removeItem: refuse };
  const session = open();
  session.setSession(morgan);
  expect(session.getSession()).toEqual(morgan);
  session.clearSession();
  expect(session.getSession()).toBeNull();
});

it('forgets the tab’s copy before the API answers a sign-out, so a refresh does not sign back in', () => {
  const session = open();
  session.setSession(morgan);
  session.forgetInTab();
  expect(session.getSession()).toEqual(morgan);
  expect(open().getSession()).toBeNull();
});
