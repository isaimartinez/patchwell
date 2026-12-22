import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import type { AssistantReply, Conversation, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import {
  changeDraft,
  chatMessage,
  conversation,
  fakeApi,
  morgan,
  openDays,
  openProposal,
  problem,
  proposal,
  type Reply,
  visit,
  withAssistant,
} from '@/testing/fake-api';

// While the pro's offer is open, its days are the only ones the API takes (rule 11). So the chat
// shows those days to tap, and the list's tray is about the visit that waits for an answer (#71).

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const MESSAGES = '/visits/v1/assistant/messages';
const ok = <T,>(data: T): Reply => ({ status: 200, body: { data } });
const offered = (over: Partial<Visit> = {}) =>
  openProposal({
    allowed_actions: ['accept_proposal', 'decline_proposal', 'request_person', 'message_assistant'],
    ...over,
  });
const ready = 'Here’s the change: Thursday, January 14 moves to Saturday, January 16.';
const drafted = (): Reply =>
  ok<AssistantReply>({ reply: ready, draft: changeDraft(), handed_off: false });

type Routes = { now?: Visit; chat?: Conversation; send?: Reply | Reply[]; ask?: string };
async function openChat({
  now = offered(),
  chat = conversation(),
  send = drafted(),
  ask,
}: Routes = {}) {
  const { calls } = fakeApi({
    'GET /visits/v1': ok(now),
    'GET /visits/v1/assistant/messages': ok(chat),
    'POST /visits/v1/assistant/messages': send,
    'POST /change-drafts/d1/discard': ok(changeDraft({ status: 'discarded' })),
    'POST /change-drafts/d1/confirm': ok(
      visit({ scheduled_date: { date: '2027-01-16', label: 'Saturday, January 16' } }),
    ),
  });
  setSession({ token: 'tok', user: morgan });
  const query = ask ? `?ask=${encodeURIComponent(ask)}` : '';
  await renderRouter('./src/app', { initialUrl: `/visits/v1/assistant${query}` });
  await screen.findByText(/^About your visit on/);
  return () => calls.filter((call) => call.method === 'POST' && call.path === MESSAGES);
}
const days = () => screen.queryByLabelText('Days you can pick');
const chip = (name = 'Saturday, January 16') => screen.getByRole('button', { name });
const composer = () => screen.queryByLabelText('Message to the assistant');
const other = () => screen.queryByRole('button', { name: 'Write something else' });

it('shows the days the pro offered, under why they ask, and no suggestion the API would turn down', async () => {
  await openChat();

  const names = within(days()!)
    .getAllByRole('button')
    .map((day) => day.props.accessibilityLabel);
  expect(names).toEqual(proposal().options.map((option) => option.label));
  expect(
    screen.getByText(`${proposal().title}. Which of these days works for you?`),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Which day works better for you?')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Another day' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'The weekend' })).toBeNull();
  expect(composer()).toBeNull();
  expect(other()).toBeEnabled();
});

it('asks about the one day when the pro offered only one', async () => {
  const [only] = proposal().options;
  await openChat({ now: offered({ proposal: proposal({ options: [only!] }) }) });

  expect(screen.getByText(`${proposal().title}. Does this day work for you?`)).toBeOnTheScreen();
});

it('sends the day tapped once, keeps it picked while it waits, and leaves the confirm to the card', async () => {
  let arrive = () => {};
  const answer = drafted();
  const sent = await openChat({
    send: () => new Promise((resolve) => (arrive = () => resolve(answer as never))),
  });

  await fireEvent.press(chip());

  expect(within(chip()).getByText('Picked')).toBeOnTheScreen();
  expect(chip()).toBeDisabled();
  expect(other()).toBeDisabled();
  await act(async () => arrive());

  expect(await screen.findByTestId('draft-card')).toBeOnTheScreen();
  expect(days()).toBeNull();
  expect(composer()).toBeOnTheScreen();
  expect(sent().map((call) => call.body)).toEqual([{ body: 'Saturday, January 16' }]);
});

it('keeps the days to tap when the message was not sent', async () => {
  await openChat({ send: problem(500, 'server_error', 'Server error') });

  await fireEvent.press(chip());

  await screen.findByText('We couldn’t send that. Nothing has changed. Try again.');
  expect(chip()).toBeEnabled();
});

it('when the assistant is not available, the days leave and the ways without it stay', async () => {
  await openChat({ send: problem(503, 'assistant_unavailable', 'Not available') });

  await fireEvent.press(chip());

  expect(await screen.findByRole('button', { name: 'Pick a date yourself' })).toBeOnTheScreen();
  expect(days()).toBeNull();
});

it('"Write something else" brings the composer with the focus, and keeps the days', async () => {
  await openChat();

  await fireEvent.press(other()!);

  expect(composer()).toHaveProp('autoFocus', true);
  expect(composer()).toHaveProp('placeholder', 'Write a message');
  expect(days()).toBeOnTheScreen();
});

it('keeps in sight the words brought from the list', async () => {
  await openChat({ ask: 'The weekend works better' });

  expect(composer()).toHaveProp('value', 'The weekend works better');
  expect(composer()).toHaveProp('autoFocus', false);
  expect(days()).toBeOnTheScreen();
});

it('keeps a message being written when the offer arrives', async () => {
  await openChat({ now: withAssistant() });
  await fireEvent.changeText(composer()!, 'Can Dana');

  await act(async () => queryClient.setQueryData(['visit', 'v1'], offered()));

  expect(await screen.findByLabelText('Days you can pick')).toBeOnTheScreen();
  expect(composer()).toHaveProp('value', 'Can Dana');
});

it('with an earlier chat, puts the days after it', async () => {
  await openChat({
    chat: conversation({
      messages: [chatMessage(1, 'customer', 'Hello'), chatMessage(2, 'assistant', 'Hi, Morgan.')],
    }),
  });

  expect(screen.getByText('Hi, Morgan.')).toBeOnTheScreen();
  expect(positionOf(question)).toBeGreaterThan(positionOf('Hi, Morgan.'));
  expect(days()).toBeOnTheScreen();
});

it('with a draft waiting, the card is the only question', async () => {
  await openChat({ chat: conversation({ draft: changeDraft() }) });

  expect(screen.getByTestId('draft-card')).toBeOnTheScreen();
  expect(days()).toBeNull();
});

it('takes the days away when the offer closes', async () => {
  await openChat();
  expect(days()).toBeOnTheScreen();

  await act(async () => queryClient.setQueryData(['visit', 'v1'], withAssistant()));

  await waitFor(() => expect(days()).toBeNull());
  expect(composer()).toBeOnTheScreen();
});

it('once a change is confirmed, no longer says that nothing has changed', async () => {
  await openChat({
    chat: conversation({ draft: changeDraft() }),
    send: problem(500, 'server_error', 'Server error'),
  });
  await fireEvent.changeText(composer()!, 'Is Dana sure?');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await screen.findByText('We couldn’t send that. Nothing has changed. Try again.');

  await fireEvent.press(screen.getByRole('button', { name: 'Move to Saturday' }));

  await waitFor(() => expect(screen.queryByTestId('draft-card')).toBeNull());
  expect(screen.queryByText(/Nothing has changed/)).toBeNull();
});

/** The texts of the chat from the top, to check what comes after what. */
const positionOf = (text: string) => JSON.stringify(screen.toJSON()).indexOf(text);
const question = 'Which of these days works for you?';

it('brings the days back, after what was said, when the change is turned down', async () => {
  await openChat();
  await fireEvent.press(chip());
  await screen.findByTestId('draft-card');

  await fireEvent.press(screen.getByRole('button', { name: 'Not this' }));

  await screen.findByText(/You turned this change down/);
  expect(chip('Monday, January 18')).toBeEnabled();
  expect(other()).toBeEnabled();
  expect(positionOf(question)).toBeGreaterThan(positionOf('You turned this change down'));
});

it('shows an offer that arrives after the assistant spoke, and takes away the days from before', async () => {
  const before = openDays().slice(2);
  await openChat({
    now: withAssistant(),
    send: ok<AssistantReply>({
      reply: 'Dana is free that day.',
      draft: null,
      handed_off: false,
      offered_days: { reply: 'Dana is free that day.', options: before },
    }),
  });
  await fireEvent.changeText(composer()!, 'Is Tuesday free?');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await screen.findByRole('button', { name: before[0]!.label });

  await act(async () => queryClient.setQueryData(['visit', 'v1'], offered()));

  await waitFor(() => expect(screen.queryByRole('button', { name: before[0]!.label })).toBeNull());
  expect(screen.getAllByLabelText('Days you can pick')).toHaveLength(1);
  expect(chip()).toBeEnabled();
  expect(positionOf(question)).toBeGreaterThan(positionOf('Dana is free that day.'));
});

it('keeps a suggestion that was tapped in sight when the offer arrives', async () => {
  await openChat({ now: withAssistant() });
  await fireEvent.press(screen.getByRole('button', { name: 'Another day' }));

  await act(async () => queryClient.setQueryData(['visit', 'v1'], offered()));

  await screen.findByLabelText('Days you can pick');
  expect(composer()).toHaveProp('value', 'Move it to another day');
});

it('asks once: a reply that offers the days itself takes the place of the first question', async () => {
  await openChat({
    send: ok<AssistantReply>({
      reply: 'Dana has Saturday or Monday.',
      draft: null,
      handed_off: false,
      offered_days: { reply: 'Dana has two days.', options: proposal().options },
    }),
  });
  await fireEvent.press(other()!);
  await fireEvent.changeText(composer()!, 'Which days are there?');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));

  await screen.findByText('Dana has two days.');
  expect(screen.getAllByLabelText('Days you can pick')).toHaveLength(1);
  expect(screen.queryByText(new RegExp(question.replace('?', '\\?')))).toBeNull();
});
