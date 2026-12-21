import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  renderHook,
  renderRouter,
  screen,
  waitFor,
} from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Dimensions, Platform } from 'react-native';

import { brand } from '@/brand';
import { queryClient } from '@/query';
import { getSession, setSession } from '@/session';
import { tellOtherApps, watchOtherApps } from '@/sync';
import { fakeApi, morgan } from '@/testing/fake-api';
import { useChange } from '@/visits/use-change';

// The frame as the page asks for it. The real one is an iframe, on web only.
jest.mock('@/components/app-frame', () => {
  const { View } = jest.requireActual('react-native');
  return {
    AppFrame: ({ title, src }: { title: string; src: string }) => (
      <View aria-label={title} testID={src} />
    ),
  };
});

const customer = brand.config.demoPeople.find((person) => person.role === 'customer')!;
const pro = brand.config.demoPeople.find((person) => person.role === 'pro')!;
const noVisits = { status: 200, body: { data: [], meta: { next_cursor: null } } };

/** A web window this wide, for the tests that need one. */
function onWeb(width: number) {
  jest.replaceProperty(Platform, 'OS', 'web');
  const window = { width, height: 900, scale: 1, fontScale: 1 };
  Dimensions.set({ window, screen: window });
}

const phone = Dimensions.get('window');
afterEach(() => {
  jest.restoreAllMocks();
  Dimensions.set({ window: phone, screen: phone });
});

describe('both sides at once (#71)', () => {
  it('shows the brand’s pro and customer, each in an app of their own, on a wide web window', async () => {
    onWeb(1440);
    await renderRouter('./src/app', { initialUrl: '/both' });

    // Each frame opens the picker with its own person, who signs in there by themselves.
    expect(await screen.findByLabelText(`${pro.name}’s app, pro`)).toHaveProp(
      'testID',
      `/?as=${pro.name.toLowerCase()}`,
    );
    expect(screen.getByLabelText(`${customer.name}’s app, customer`)).toHaveProp(
      'testID',
      `/?as=${customer.name.toLowerCase()}`,
    );
    // What it can and cannot do is said on the page.
    expect(screen.getByText(/Between two devices, it shows the next time/)).toBeOnTheScreen();
  });

  it('is reached from the picker on a wide web window', async () => {
    onWeb(1440);
    await renderRouter('./src/app');

    await fireEvent.press(await screen.findByRole('button', { name: 'See both sides at once' }));

    expect(screen).toHavePathname('/both');
  });

  it('goes to the picker on a phone-wide window, which does not offer it', async () => {
    onWeb(375);
    await renderRouter('./src/app', { initialUrl: '/both' });

    expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    expect(screen.queryByRole('button', { name: 'See both sides at once' })).toBeNull();
  });

  it('goes to the picker on iOS and Android, however wide', async () => {
    onWeb(1440);
    jest.replaceProperty(Platform, 'OS', 'ios');
    await renderRouter('./src/app', { initialUrl: '/both' });

    expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  });
});

describe('a person named in the address', () => {
  it('signs in by itself, once', async () => {
    const { calls } = fakeApi({
      'POST /auth/token': { status: 201, body: { data: { token: 'tok-m', user: morgan } } },
      'GET /visits': noVisits,
      'GET /notifications': noVisits,
    });
    await renderRouter('./src/app', { initialUrl: `/?as=${customer.name.toLowerCase()}` });

    expect(await screen.findByText('Your visits')).toBeOnTheScreen();
    const signIns = calls.filter((call) => call.path === '/auth/token');
    expect(signIns).toHaveLength(1);
    expect(signIns[0]?.body).toEqual({ email: customer.email, brand: brand.id });
  });

  it('leaves someone already signed in alone', async () => {
    setSession({ token: 'tok-m', user: morgan });
    const { calls } = fakeApi({ 'GET /visits': noVisits, 'GET /notifications': noVisits });
    await renderRouter('./src/app', { initialUrl: `/?as=${pro.name.toLowerCase()}` });

    expect(await screen.findByText('Your visits')).toBeOnTheScreen();
    expect(calls.filter((call) => call.path === '/auth/token')).toHaveLength(0);
    expect(getSession()?.token).toBe('tok-m');
  });

  it('is ignored when the brand has no such sample person', async () => {
    const { calls } = fakeApi({});
    await renderRouter('./src/app', { initialUrl: '/?as=someone' });

    expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
    expect(calls).toHaveLength(0);
    expect(getSession()).toBeNull();
  });
});

describe('a change saved in one app', () => {
  /** The other app in the browser: a channel of its own with the same name. */
  const other = () => new BroadcastChannel(`${brand.id}-changes`);
  // renderRouter leaves Jest's fake clock on, and a channel needs the real one.
  beforeEach(() => jest.useRealTimers());

  it('is told to the other apps, with no data in it', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const stop = watchOtherApps();
    const listener = other();
    const heard = new Promise((resolve) => {
      listener.onmessage = (event) => resolve(event.data);
    });

    tellOtherApps();

    await expect(heard).resolves.toBe('changed');
    listener.close();
    stop();
  });

  it.each([
    ['saved', () => Promise.resolve('ok'), ['changed']],
    ['not saved', () => Promise.reject(new TypeError('Network request failed')), []],
  ])('is told only when it was saved: %s', async (_, run, expected) => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const stop = watchOtherApps();
    const listener = other();
    const heard: unknown[] = [];
    listener.onmessage = (event) => heard.push(event.data);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = await renderHook(
      () => useChange('v1', null, run, { onDone: () => {}, onClosed: () => {} }),
      { wrapper },
    );

    await act(async () => result.current.send(undefined));
    await waitFor(() => expect(result.current.mutation.isPending).toBe(false));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(heard).toEqual(expected);
    listener.close();
    stop();
  });

  it('makes this one ask again for its visits and notices', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const ask = jest.spyOn(queryClient, 'invalidateQueries');
    const stop = watchOtherApps();
    const sender = other();

    sender.postMessage('changed');

    await waitFor(() => expect(ask).toHaveBeenCalledTimes(5));
    expect(ask.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      ['visits'],
      ['notifications'],
      ['move-options'],
      ['reschedule-options'],
      ['visit'],
    ]);
    sender.close();
    stop();
  });

  it('asks for the open visit only once this app has saved its own change', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const ask = jest.spyOn(queryClient, 'invalidateQueries');
    const stop = watchOtherApps();
    const sender = other();
    let saved: (value: string) => void = () => {};
    const saving = queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationFn: () => new Promise<string>((resolve) => (saved = resolve)),
      })
      .execute(undefined);

    sender.postMessage('changed');
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(4));
    expect(ask).not.toHaveBeenCalledWith({ queryKey: ['visit'] });

    saved('ok');
    await saving;
    await waitFor(() => expect(ask).toHaveBeenCalledWith({ queryKey: ['visit'] }));
    expect(ask).toHaveBeenCalledTimes(5);
    sender.close();
    stop();
  });

  it('asks for the notices again a little later, when the API’s queue has written them', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const later = jest.spyOn(globalThis, 'setTimeout');
    const ask = jest.spyOn(queryClient, 'invalidateQueries');
    const stop = watchOtherApps();
    const sender = other();

    sender.postMessage('changed');
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(5));
    const wait = later.mock.calls.find(([, ms]) => ms === 4000)?.[0];
    act(() => wait?.());

    expect(ask).toHaveBeenCalledTimes(6);
    expect(ask).toHaveBeenLastCalledWith({ queryKey: ['notifications'] });
    sender.close();
    stop();
  });

  it('is not listened for on iOS and Android', () => {
    const opened = jest.spyOn(globalThis, 'BroadcastChannel');
    watchOtherApps()();
    expect(opened).not.toHaveBeenCalled();
  });
});
