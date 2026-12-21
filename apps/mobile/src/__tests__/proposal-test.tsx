import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import type { Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import {
  type Call,
  conflict,
  fakeApi,
  morgan,
  movedByCustomer,
  openProposal,
  problem,
  proposal,
  type Reply,
  visit,
  withdrawn,
} from '@/testing/fake-api';
import { poll } from '@/theme/requests';
import { colors } from '@/theme/tokens';

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ok = (data: Visit) => ({ status: 200, body: { data } });
const posts = (calls: Call[]) => calls.filter((call) => call.method === 'POST');
const gets = (calls: Call[]) => calls.filter((call) => call.method === 'GET');
const keys = (calls: Call[]) => posts(calls).map((call) => call.headers['Idempotency-Key']);

const done = 'Done. Dana is coming Saturday, January 16.';
const stitch = 'Moved from Thursday, January 14 to Saturday, January 16';
const couldNotSave =
  'We couldn’t save that. Your Thursday, January 14 visit still stands. Try again, or ask for a person.';
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';
const closed = 'These dates are closed, so nothing moved.';

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.selectionAsync).mockClear();
});

async function open(now: Visit = openProposal(), ...accept: Reply[]) {
  const api = fakeApi({
    'GET /visits/v1': ok(now),
    'POST /proposals/p1/accept': accept.length ? accept : ok(movedByCustomer()),
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });
  // Every visit here lists request_person, whatever else is drawn.
  await screen.findByRole('button', { name: 'Ask for a person' });
  return api;
}

const move = () => screen.getByRole('button', { name: /^(Move to |Moving…|Pick a date first)/ });
const radio = (label: string) => screen.getByRole('radio', { name: label });
const pick = (label: string) => fireEvent.press(radio(label));

type Json = { type: string; props: Record<string, unknown>; children: (Json | string)[] | null };

/** Every sentence on screen, top to bottom, with nested text joined into its sentence. */
function textsInOrder() {
  const content = (node: Json | string): string =>
    typeof node === 'string' ? node : (node.children ?? []).map(content).join('');
  const sentences: string[] = [];
  const walk = (node: Json | string | null) => {
    if (node === null || typeof node === 'string') return;
    if (node.type === 'Text') {
      sentences.push(content(node));
      return;
    }
    (node.children ?? []).forEach(walk);
  };
  const tree = screen.toJSON() as Json | Json[] | null;
  (Array.isArray(tree) ? tree : [tree]).forEach(walk);
  return sentences;
}

/** The normal visit (row 1, 6 or 9): the date as the heading and no way to answer. */
function expectNormalVisit(date: string) {
  expect(screen.getByRole('heading', { name: date })).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByText('Dana can’t make Thursday, January 14')).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Move to |Pick a date first)/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ask for another pro' })).toBeNull();
}

it('shows the reason and note first, then the dates, then the deadline and what happens with no answer', async () => {
  await open();

  const texts = textsInOrder();
  const at = (text: string) => texts.findIndex((line) => line.includes(text));
  const exactly = (text: string) => texts.indexOf(text);
  expect(at('Waiting for you')).toBeGreaterThanOrEqual(0);
  expect(at('Dana can’t make Thursday, January 14')).toBeGreaterThan(at('Waiting for you'));
  expect(at('Equipment problem.')).toBeGreaterThan(at('Dana can’t make Thursday, January 14'));
  expect(at('“Mower is in the shop until Saturday.”')).toBeGreaterThan(
    at('Dana can’t make Thursday, January 14'),
  );
  expect(at('Pick one. Dana can come any of these days.')).toBeGreaterThan(
    at('Equipment problem.'),
  );
  expect(exactly('Sat')).toBeGreaterThan(at('Pick one.'));
  expect(exactly('Mon')).toBeGreaterThan(exactly('Sat'));
  expect(at('Answer by Tuesday, January 12, 3:00 pm.')).toBeGreaterThan(exactly('Mon'));
  expect(
    at('With no answer, Thursday, January 14 stays booked and we look for another pro.'),
  ).toBeGreaterThan(exactly('Mon'));
  expect(screen.getByRole('button', { name: 'Change the date' })).toBeDisabled();
  expect(screen.getByText('Answer Dana’s dates first')).toBeOnTheScreen();
});

it('says one date plainly when only one is offered', async () => {
  const [saturday] = proposal().options;
  await open(openProposal({ proposal: proposal({ options: saturday ? [saturday] : [] }) }));

  expect(screen.getByText('Dana can come this day.')).toBeOnTheScreen();
});

it('names the pro by the first name the API sent', async () => {
  await open(openProposal({ pro: { name: 'Mary Ann R.', first_name: 'Mary Ann' } }));

  expect(screen.getByText('Pick one. Mary Ann can come any of these days.')).toBeOnTheScreen();
});

it('draws each date from its parts: the weekday, the day, then the month or "Picked"', async () => {
  await open();

  const saturday = within(radio('Saturday, January 16'));
  expect(saturday.getByText('Sat')).toBeOnTheScreen();
  expect(saturday.getByText('16')).toBeOnTheScreen();
  expect(saturday.getByText('January')).toBeOnTheScreen();
  expect(screen.queryByText('Saturday, January 16')).toBeNull();

  await pick('Saturday, January 16');

  expect(saturday.getByText('Picked')).toBeOnTheScreen();
  expect(saturday.queryByText('January')).toBeNull();
  expect(within(radio('Monday, January 18')).getByText('January')).toBeOnTheScreen();
});

it('asks for a date first, then names it on the button, with a pick haptic', async () => {
  await open();

  expect(move()).toHaveAccessibleName('Pick a date first');
  expect(move()).toBeDisabled();
  expect(radio('Saturday, January 16')).not.toBeChecked();

  await pick('Saturday, January 16');

  expect(radio('Saturday, January 16')).toBeChecked();
  expect(move()).toHaveAccessibleName('Move to Saturday, January 16');
  expect(move()).toBeEnabled();
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it('moves the visit with one key, then joins both dates with the stitch and a haptic', async () => {
  const { calls } = await open();

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
  expect(within(screen.getByTestId('stitch-old')).getByText('14')).toBeOnTheScreen();
  expect(within(screen.getByTestId('stitch-new')).getByText('16')).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByText('Waiting for you')).toBeNull();
  const [post] = posts(calls);
  expect(post).toMatchObject({ path: '/proposals/p1/accept', body: { option_id: 'po_16' } });
  expect(post?.headers['Idempotency-Key']).toMatch(uuid);
  expect(posts(calls)).toHaveLength(1);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
});

// The router's test setup swaps Reanimated for its mock, which reports the first frame. motion-test.tsx
// checks the timing.
it('draws the stitch from the start after the API returned the moved visit', async () => {
  await open();
  await pick('Saturday, January 16');
  await fireEvent.press(move());
  await screen.findByText(done);

  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '0%' });
});

it('shows a visit the customer moved earlier as the normal visit, without "Done" or the stitch', async () => {
  await open(movedByCustomer());

  expectNormalVisit('Saturday, January 16');
  expect(screen.queryByText(/^Done\./)).toBeNull();
  expect(screen.queryByLabelText(stitch)).toBeNull();
});

it('turns both answers off while the move is saving', async () => {
  const { calls } = await open(openProposal(), 'never');

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByRole('button', { name: 'Moving…' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Ask for another pro' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Moving…' }));
  expect(posts(calls)).toHaveLength(1);
});

it('sends a lost move again with the same key', async () => {
  const { calls } = await open(openProposal(), 'network', ok(movedByCustomer()));

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done, {}, { timeout: 3000 })).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(2);
  expect(keys(calls)[1]).toBe(keys(calls)[0]);
});

it('retries the intent it started with, even when the visit on screen changed in between', async () => {
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...defaults,
    mutations: { ...defaults.mutations, retryDelay: 300 },
  });
  try {
    const { calls } = await open(openProposal(), 'network', ok(movedByCustomer()));
    await pick('Saturday, January 16');
    await fireEvent.press(move());
    await waitFor(() => expect(posts(calls)).toHaveLength(1));

    // A check of the visit lands while the retry waits, and the proposal is gone from the screen.
    await act(async () => queryClient.setQueryData(['visit', 'v1'], withdrawn()));
    await waitFor(() => expect(posts(calls)).toHaveLength(2), { timeout: 2000 });

    expect(posts(calls).map((call) => [call.path, call.body])).toEqual([
      ['/proposals/p1/accept', { option_id: 'po_16' }],
      ['/proposals/p1/accept', { option_id: 'po_16' }],
    ]);
  } finally {
    queryClient.setDefaultOptions(defaults);
  }
});

it('after no answer, keeps the date and the key, locks the other answer, and does not claim the visit stands', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await open(openProposal(), ...lost, ...lost, ok(movedByCustomer()));

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(screen.queryByText(couldNotSave)).toBeNull();
  expect(radio('Saturday, January 16')).toBeChecked();
  expect(radio('Monday, January 18')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Ask for another pro' })).toBeDisabled();
  expect(move()).toHaveAccessibleName('Move to Saturday, January 16');
  expect(move()).toBeEnabled();

  await fireEvent.press(move());
  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(7);
  expect(new Set(keys(calls)).size).toBe(1);
  expect(posts(calls).every((call) => call.path === '/proposals/p1/accept')).toBe(true);
});

it('draws the visit the 409 sent when the dates closed first, and says nothing moved', async () => {
  await open(openProposal(), conflict('proposal_closed', closed, withdrawn()));

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(closed)).toBeOnTheScreen();
  expectNormalVisit('Thursday, January 14');
  expect(screen.queryByLabelText(stitch)).toBeNull();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it('draws a 409 visit whose proposal is still pending but cannot be answered as the normal visit', async () => {
  const late = visit({ proposal: proposal() });
  await open(openProposal(), conflict('proposal_closed', closed, late));

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(closed)).toBeOnTheScreen();
  expectNormalVisit('Thursday, January 14');
});

it('says the visit still stands when the server fails, and a new tap gets a new key', async () => {
  const { calls } = await open(
    openProposal(),
    problem(500, 'server_error', 'Server error'),
    ok(movedByCustomer()),
  );

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();
  expect(screen.getByText('Dana can’t make Thursday, January 14')).toBeOnTheScreen();
  expect(radio('Saturday, January 16')).toBeChecked();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(keys(calls)).toHaveLength(2);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('clears the key after a 4xx answer, so the next tap is a new request', async () => {
  const { calls } = await open(
    openProposal(),
    problem(422, 'validation_failed', 'The option is not one of this proposal’s.'),
    ok(movedByCustomer()),
  );

  await pick('Saturday, January 16');
  await fireEvent.press(move());
  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();
  await pick('Monday, January 18');
  await fireEvent.press(move());

  await screen.findByText(done);
  expect(posts(calls).map((call) => call.body)).toEqual([
    { option_id: 'po_16' },
    { option_id: 'po_18' },
  ]);
  expect(keys(calls)[1]).not.toBe(keys(calls)[0]);
});

it('turns both answers off offline, with one offline note, and greys the dates', async () => {
  await open();
  await pick('Saturday, January 16');

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(move()).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Ask for another pro' })).toBeDisabled();
  expect(screen.getByText('Dana can’t make Thursday, January 14')).toBeOnTheScreen();
  const monday = radio('Monday, January 18');
  expect(monday).toBeDisabled();
  expect(within(monday).getByTestId('press-scale')).toHaveStyle({
    backgroundColor: colors.disabled,
  });
});

it('shows a proposal past its deadline, which the API lets nobody answer, as the normal visit', async () => {
  await open(visit({ proposal: proposal() }));

  expectNormalVisit('Thursday, January 14');
  expect(screen.queryByText('Waiting for you')).toBeNull();
});

it('with reduced motion, the move still saves and the dates are joined', async () => {
  mockReducedMotion = true;
  await open();

  await pick('Saturday, January 16');
  await fireEvent.press(move());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
});

describe('checking the proposal', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it('asks for the visit again every 15 seconds while the proposal can be answered', async () => {
    expect(poll.proposal).toBe(15_000);
    const { calls } = await open();
    expect(gets(calls)).toHaveLength(1);

    await wait(poll.proposal - 100);
    expect(gets(calls)).toHaveLength(1);
    await wait(100);
    expect(gets(calls)).toHaveLength(2);
    await wait(poll.proposal);
    expect(gets(calls)).toHaveLength(3);
  });

  it('does not ask when nothing is open', async () => {
    const { calls } = await open(visit());

    await wait(poll.proposal * 3);

    expect(gets(calls)).toHaveLength(1);
  });

  it('does not ask for a proposal past its deadline', async () => {
    const { calls } = await open(visit({ proposal: proposal() }));

    await wait(poll.proposal * 3);

    expect(gets(calls)).toHaveLength(1);
  });

  it('pauses while the move is saving', async () => {
    const { calls } = await open(openProposal(), 'never');
    await pick('Saturday, January 16');
    await fireEvent.press(move());

    await wait(poll.proposal * 3);

    expect(gets(calls)).toHaveLength(1);
  });

  it('stops after the move was saved', async () => {
    const { calls } = await open();
    await pick('Saturday, January 16');
    await fireEvent.press(move());
    await screen.findByText(done);
    const before = gets(calls).length;

    await wait(poll.proposal * 3);

    expect(gets(calls)).toHaveLength(before);
  });

  it('stops after a 409 whose visit cannot be answered any more', async () => {
    const { calls } = await open(
      openProposal(),
      conflict('proposal_closed', closed, visit({ proposal: proposal() })),
    );
    await pick('Saturday, January 16');
    await fireEvent.press(move());
    await screen.findByText(closed);
    const before = gets(calls).length;

    await wait(poll.proposal * 3);

    expect(gets(calls)).toHaveLength(before);
  });
});
