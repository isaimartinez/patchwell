import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import type { AssistantReply, ProposalOption } from '@/api/types';
import { setSession } from '@/session';
import {
  type Answer,
  changeDraft,
  conversation,
  fakeApi,
  morgan,
  openDays,
  problem,
  type Reply,
  withAssistant,
} from '@/testing/fake-api';

// The days the assistant offers, as chips to tap (#71). The API says which days and what is left to
// say; a tap sends the day as a message, and the draft card still confirms it.

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const MESSAGES = '/visits/v1/assistant/messages';
const full =
  'None of them is in your window. The options are Saturday, January 16, Monday, January 18 and Tuesday, January 19. Which one would you like?';
const short = 'None of them is in your window. Which one would you like?';
const ready = 'Here’s the change: Thursday, January 14 moves to Saturday, January 16.';

const ok = <T,>(data: T): Reply => ({ status: 200, body: { data } });
const days = (): ProposalOption[] =>
  openDays().map(({ id, date, label, parts }) => ({ id, date, label, parts }));
const answer = (over: Partial<AssistantReply> = {}) =>
  ok<AssistantReply>({ reply: full, draft: null, handed_off: false, ...over });
const offer = (options = days()) => answer({ offered_days: { reply: short, options } });
const drafted = () => answer({ reply: ready, draft: changeDraft(), offered_days: null });

/** Opens the chat and writes "The weekend works better"; `send` is what each message gets back. */
async function ask(...send: Reply[]) {
  const { calls } = fakeApi({
    'GET /visits/v1': ok(withAssistant()),
    'GET /visits/v1/assistant/messages': ok(conversation()),
    'POST /visits/v1/assistant/messages': send,
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });
  await screen.findByText(/^About your visit on/);
  await write('The weekend works better');
  return () => calls.filter((call) => call.method === 'POST' && call.path === MESSAGES);
}
async function write(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Message to the assistant'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
}
const group = () => screen.findByLabelText('Days you can pick');
const chip = (name = 'Saturday, January 16') => screen.getByRole('button', { name });
const composer = () => screen.queryByLabelText('Message to the assistant');
const other = () => screen.queryByRole('button', { name: 'Write something else' });

beforeEach(() => jest.mocked(Haptics.selectionAsync).mockClear());

it('draws the days the reply offers as buttons, without the sentence that lists them, and no composer', async () => {
  await ask(offer());

  const chips = within(await group()).getAllByRole('button');
  expect(chips.map((day) => day.props.accessibilityLabel)).toEqual([
    'Saturday, January 16',
    'Monday, January 18',
    'Tuesday, January 19',
  ]);
  expect(screen.getByText(short)).toBeOnTheScreen();
  expect(screen.queryByText(full)).toBeNull();
  expect(composer()).toBeNull();
  expect(other()).toBeEnabled();
});

it('sends the day once, and shows it picked with everything else locked while it waits', async () => {
  const sent = await ask(offer(), 'never');
  await group();

  await fireEvent.press(chip());

  // The chip draws the day in pieces, so this is the customer's own message.
  expect(screen.getByText('Saturday, January 16')).toBeOnTheScreen();
  expect(within(chip()).getByText('Picked')).toBeOnTheScreen();
  expect(chip()).toBeDisabled();
  expect(chip('Monday, January 18')).toBeDisabled();
  expect(other()).toBeDisabled();
  await fireEvent.press(chip('Monday, January 18'));
  expect(sent().map((call) => call.body)).toEqual([
    { body: 'The weekend works better' },
    { body: 'Saturday, January 16' },
  ]);
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it('leaves the old reply as text once the next one is here', async () => {
  await ask(offer(), drafted());
  await group();

  await fireEvent.press(chip());

  expect(await screen.findByTestId('draft-card')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Days you can pick')).toBeNull();
  expect(screen.getByText(full)).toBeOnTheScreen();
  expect(composer()).toBeOnTheScreen();
  expect(other()).toBeNull();
});

it('when the tapped day filled up, shows the days of the newest reply only', async () => {
  await ask(offer(), offer(days().slice(1)));
  await group();

  await fireEvent.press(chip());

  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Saturday, January 16' })).toBeNull(),
  );
  expect(chip('Monday, January 18')).toBeEnabled();
  expect(screen.getAllByLabelText('Days you can pick')).toHaveLength(1);
});

it('brings the composer back with the focus on "Write something else", and keeps the days', async () => {
  const sent = await ask(offer(), drafted());
  await group();

  await fireEvent.press(other()!);

  expect(composer()).toHaveProp('autoFocus', true);
  expect(other()).toBeNull();
  expect(chip()).toBeEnabled();
  await write('Is there one in February?');
  await screen.findByTestId('draft-card');
  expect(sent()[1]?.body).toEqual({ body: 'Is there one in February?' });
});

it('keeps a message already started when the days arrive', async () => {
  let arrive = () => {};
  await ask(
    () =>
      new Promise((resolve) => {
        arrive = () => resolve(offer() as Answer);
      }),
  );
  await fireEvent.changeText(composer()!, 'Or next week');

  await act(async () => arrive());

  expect(await group()).toBeOnTheScreen();
  expect(composer()).toHaveProp('value', 'Or next week');
  expect(other()).toBeNull();
});

it.each([
  ['no answer', 'network' as Reply, /^We didn’t hear back/],
  ['too many messages', problem(429, 'too_many_requests', 'Too many'), /^Too many messages/],
])('after %s, says so and the days can be tapped again', async (_, failed, sentence) => {
  const sent = await ask(offer(), failed, drafted());
  await group();

  await fireEvent.press(chip());

  expect(await screen.findByText(sentence)).toBeOnTheScreen();
  expect(chip()).toBeEnabled();
  expect(within(chip()).queryByText('Picked')).toBeNull();
  expect(composer()).toBeNull();
  // It waits on its chip, not in the composer.
  await fireEvent.press(other()!);
  expect(composer()).toHaveProp('value', '');

  await fireEvent.press(chip());
  expect(await screen.findByTestId('draft-card')).toBeOnTheScreen();
  expect(sent()).toHaveLength(3);
});

it('when the assistant is not available, the days leave and the ways without it stay', async () => {
  await ask(offer(), problem(503, 'assistant_unavailable', 'Not available'));
  await group();

  await fireEvent.press(chip());

  expect(await screen.findByRole('button', { name: 'Pick a date yourself' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Days you can pick')).toBeNull();
  expect(screen.getByText(full)).toBeOnTheScreen();
  expect(composer()).toBeOnTheScreen();
});

it('offline, shows the days but none can be tapped', async () => {
  await ask(offer());
  await group();

  await act(async () => onlineManager.setOnline(false));

  expect(chip()).toBeDisabled();
  await act(async () => onlineManager.setOnline(true));
  expect(chip()).toBeEnabled();
});

it.each([
  ['missing', {}],
  ['null', { offered_days: null }],
  ['empty', { offered_days: { reply: short, options: [] } }],
])('is the chat of before when the days are %s', async (_, over: Partial<AssistantReply>) => {
  await ask(answer(over));

  expect(await screen.findByText(full)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Days you can pick')).toBeNull();
  expect(composer()).toBeOnTheScreen();
  expect(other()).toBeNull();
});
