import { Platform } from 'react-native';

import { inFrame, keepHistoryApart } from '@/frame';

// Two frames of one tab share its history (#71): a step back on one side of /both also took the
// other side back. Here a tab with a history that both of its frames write to, as in a browser.

type Entry = { frame: string; path: string };

function tab() {
  // The page came from the picker, so the tab already has one step.
  const entries: Entry[] = [{ frame: 'page', path: '/' }];
  const paths: Record<string, string> = { page: '/both', pro: '/visits', customer: '/visits' };
  /** A frame's own `history`. Only the list of entries behind it is shared. */
  const historyOf = (frame: string) => ({
    pushState(_state: unknown, _title: string, path: string) {
      entries.push({ frame, path: paths[frame]! });
      paths[frame] = path;
    },
    replaceState(_state: unknown, _title: string, path: string) {
      paths[frame] = path;
    },
    go() {
      // The browser undoes the last step of the tab, whichever frame took it.
      const last = entries.pop();
      if (last) paths[last.frame] = last.path;
    },
  });
  return { entries, paths, pro: historyOf('pro'), customer: historyOf('customer') };
}

function openIn(history: ReturnType<typeof tab>['pro'], { framed = true, os = 'web' } = {}) {
  jest.replaceProperty(Platform, 'OS', os as typeof Platform.OS);
  Object.assign(globalThis.window, { history, self: 'app', top: framed ? 'page' : 'app' });
}

afterEach(() => jest.restoreAllMocks());

it('in a frame, a step back leaves the other side, and the page, where they are', () => {
  const { paths, pro, customer } = tab();
  for (const history of [pro, customer]) {
    openIn(history);
    keepHistoryApart();
  }

  pro.pushState({}, '', '/visits/v1/reschedule');
  customer.pushState({}, '', '/visits/v1');
  expect(paths).toMatchObject({ pro: '/visits/v1/reschedule', customer: '/visits/v1' });

  pro.go();
  expect(paths).toMatchObject({ page: '/both', customer: '/visits/v1' });
});

it('outside a frame, the browser’s history works as always', () => {
  const { entries, paths, pro } = tab();
  openIn(pro, { framed: false });
  expect(inFrame()).toBe(false);
  keepHistoryApart();

  pro.pushState({}, '', '/visits/v1');
  expect(entries).toHaveLength(2);
  pro.go();
  expect(paths.pro).toBe('/visits');
});

it('is never in a frame on iOS and Android', () => {
  openIn(tab().pro, { os: 'ios' });
  expect(inFrame()).toBe(false);
});

it('is done as the app opens, before anything can navigate', () => {
  const { entries, pro } = tab();
  jest.isolateModules(() => {
    const native = jest.requireActual<typeof import('react-native')>('react-native');
    jest.replaceProperty(native.Platform, 'OS', 'web');
    openIn(pro);
    Object.assign(globalThis.window, { location: { href: 'http://localhost/' } });
    jest.requireActual('@/app/_layout');
  });

  pro.pushState({}, '', '/visits/v1');
  expect(entries).toHaveLength(1);
});
