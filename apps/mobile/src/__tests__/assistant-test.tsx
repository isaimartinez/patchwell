import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import type { AssistantReply, ChangeDraft, Conversation, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { brand } from '@/brand';
import { setSession } from '@/session';
import {
  type Answer,
  type Call,
  changeDraft,
  chatMessage,
  conflict,
  conversation,
  fakeApi,
  morgan,
  movedFromPicker,
  openDays,
  openProposal,
  problem,
  type Reply,
  visit,
  withAssistant,
} from '@/testing/fake-api';

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ok = <T,>(data: T) => ({ status: 200, body: { data } });
const posts = (calls: Call[], path?: string) =>
  calls.filter((call) => call.method === 'POST' && (path === undefined || call.path === path));
const keys = (calls: Call[], path: string) =>
  posts(calls, path).map((call) => call.headers['Idempotency-Key']);

const want = 'I can’t do Thursday. The weekend is better.';
const ready = 'Here’s the change: Thursday, January 14 moves to Saturday, January 16.';
const done = 'Done. Dana is coming Saturday, January 16.';
const stitch = 'Moved from Thursday, January 14 to Saturday, January 16';
const stale =
  'This visit changed after I wrote that, so the change no longer applies. Tell me again which day works.';
const taken =
  'Saturday, January 16 was just taken, so nothing changed. Thursday, January 14 still stands. Which other day works?';
const down = 'I can’t answer right now. Nothing has changed, and you can do this without me.';
const handed = 'A person will read this chat. You won’t have to repeat it.';
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';
const couldNotSave =
  'We couldn’t save that. Your Thursday, January 14 visit still stands. Try again, or ask for a person.';

const CONFIRM = '/change-drafts/d1/confirm';
const DISCARD = '/change-drafts/d1/discard';
const MESSAGES = '/visits/v1/assistant/messages';

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.selectionAsync).mockClear();
});

type Routes = {
  now?: Visit;
  chat?: Reply | Reply[];
  send?: Reply | Reply[];
  confirm?: Reply | Reply[];
  discard?: Reply | Reply[];
  handoff?: Reply | Reply[];
};

function serve({
  now = withAssistant(),
  chat = ok(conversation()),
  send = ok<AssistantReply>({ reply: ready, draft: changeDraft(), handed_off: false }),
  confirm = ok(movedFromPicker()),
  discard = ok(changeDraft({ status: 'discarded' })),
  handoff = { status: 201, body: { data: {} } },
}: Routes) {
  const api = fakeApi({
    'GET /visits/v1': ok(now),
    'GET /visits/v1/assistant/messages': chat,
    'POST /visits/v1/assistant/messages': send,
    'POST /change-drafts/d1/confirm': confirm,
    'POST /change-drafts/d1/discard': discard,
    'POST /visits/v1/handoff': handoff,
    'GET /visits/v1/move-options': ok(openDays()),
    'GET /visits': { status: 200, body: { data: [now], meta: { next_cursor: null } } },
  });
  setSession({ token: 'tok', user: morgan });
  return api;
}

/** Opens the chat straight from its address, and waits for it to load. */
async function openChat(routes: Routes = {}) {
  const api = serve(routes);
  await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });
  await screen.findByRole('heading', { name: 'Assistant' });
  await screen.findByText(/^About your visit on/);
  return api;
}

/** A chat with the draft already waiting, as `GET` sends it after a reload. */
const withDraft = (draft: ChangeDraft = changeDraft()): Conversation =>
  conversation({
    messages: [chatMessage(1, 'customer', want), chatMessage(2, 'assistant', ready)],
    draft,
  });

const input = () => screen.getByLabelText('Message to the assistant');
const sendButton = () => screen.getByRole('button', { name: 'Send' });
async function write(text: string) {
  await fireEvent.changeText(input(), text);
  await fireEvent.press(sendButton());
}
const card = () => within(screen.getByTestId('draft-card'));
const confirmButton = () => screen.getByRole('button', { name: /^(Move to Saturday|Moving…)$/ });
const discardButton = () => screen.getByRole('button', { name: 'Not this' });

it('shows still blocks while the chat loads, and no composer yet', async () => {
  serve({ chat: 'never' });
  await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });

  expect(await screen.findByLabelText('Loading your chat')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Message to the assistant')).toBeNull();
});

it('starts an empty chat with one question, says what it can do, and offers an example', async () => {
  await openChat();

  expect(await screen.findByText('Which day works better for you?')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'About your visit on Thursday, January 14. It can prepare a change. You confirm it.',
    ),
  ).toBeOnTheScreen();
  expect(input()).toHaveProp('placeholder', 'For example: the weekend is better');
  expect(input()).toHaveProp('maxLength', 500);
  expect(sendButton()).toBeEnabled();
});

it('draws Send as an arrow icon, not a typed character (#64)', async () => {
  await openChat();
  await screen.findByText('Which day works better for you?');

  const send = within(sendButton());
  expect(send.getByTestId('icon-send', { includeHiddenElements: true })).toBeTruthy();
  expect(send.queryByText('↑', { includeHiddenElements: true })).toBeNull();
});

it('offers two suggestions under the greeting, and a tap writes one in without sending it (#64)', async () => {
  const { calls } = await openChat();

  await fireEvent.press(screen.getByRole('button', { name: 'Another day' }));

  expect(input()).toHaveProp('value', 'Move it to another day');
  expect(screen.getByRole('button', { name: 'The weekend' })).toBeOnTheScreen();
  expect(posts(calls)).toEqual([]);
});

it('takes a suggestion from the list into the composer, and sends nothing (#64)', async () => {
  const api = serve({});
  await renderRouter('./src/app', {
    initialUrl: '/visits/v1/assistant?ask=The%20weekend%20works%20better',
  });
  await screen.findByText(/^About your visit on/);

  expect(input()).toHaveProp('value', 'The weekend works better');
  expect(posts(api.calls)).toEqual([]);
});

it('draws the brand’s mark beside each of the assistant’s messages, and none beside the customer’s (#64)', async () => {
  await openChat({
    chat: ok(
      conversation({
        messages: [
          chatMessage(1, 'customer', want),
          chatMessage(2, 'assistant', 'Which weekend?'),
          chatMessage(3, 'customer', 'This one.'),
          chatMessage(4, 'assistant', ready),
        ],
      }),
    ),
  });

  // Each of the assistant's messages is a row: the mark, then the bubble.
  const rows = screen.getAllByTestId('assistant-says');
  expect(rows).toHaveLength(2);
  expect(within(rows[1]!).getByText(ready)).toBeOnTheScreen();
  for (const row of rows) {
    expect(within(row).getByTestId('assistant-mark', { includeHiddenElements: true })).toBeTruthy();
  }
  expect(screen.getAllByTestId('assistant-mark', { includeHiddenElements: true })).toHaveLength(2);
});

it('shows the chat so far, oldest first, and the draft still waiting', async () => {
  await openChat({ chat: ok(withDraft()) });

  const first = await screen.findByText(want);
  const second = screen.getByText(ready);
  expect(first).toBeOnTheScreen();
  expect(second).toBeOnTheScreen();
  expect(screen.queryByText('Which day works better for you?')).toBeNull();
  expect(input()).toHaveProp('placeholder', 'Write a message');
  expect(card().getByRole('button', { name: 'Move to Saturday' })).toBeEnabled();
});

it('while it works, shows the message and still blocks, sends no key, and takes no second message', async () => {
  const { calls } = await openChat({ send: 'never' });

  await write(want);

  expect(await screen.findByText(want)).toBeOnTheScreen();
  expect(screen.getByLabelText('Working on it')).toBeOnTheScreen();
  expect(input()).toHaveProp('value', '');
  await fireEvent.changeText(input(), 'Saturday, please.');
  await fireEvent.press(sendButton());
  expect(posts(calls, MESSAGES)).toHaveLength(1);
  expect(posts(calls, MESSAGES)[0]?.body).toEqual({ body: want });
  expect(posts(calls, MESSAGES)[0]?.headers).not.toHaveProperty('Idempotency-Key');
});

it('shows a change ready: the two dates with no stitch, the pro, the server’s line and two buttons', async () => {
  await openChat();

  await write(want);

  expect(await screen.findByText(ready)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Working on it')).toBeNull();
  const dates = card().getByLabelText('From Thursday, January 14 to Saturday, January 16');
  expect(within(dates).getByText('Now')).toBeOnTheScreen();
  expect(within(dates).getByText('Thu')).toBeOnTheScreen();
  expect(within(dates).getByText('14')).toBeOnTheScreen();
  expect(within(dates).getByText('New')).toBeOnTheScreen();
  expect(within(dates).getByText('Sat')).toBeOnTheScreen();
  expect(within(dates).getByText('16')).toBeOnTheScreen();
  expect(screen.queryByTestId('stitch-thread')).toBeNull();
  expect(card().getByText('Saturday, January 16, with Dana R.')).toBeOnTheScreen();
  expect(card().getByText('Nothing has changed yet.')).toBeOnTheScreen();
  expect(card().getByRole('button', { name: 'Move to Saturday' })).toBeEnabled();
  expect(card().getByRole('button', { name: 'Not this' })).toBeEnabled();
  expect(input()).toHaveProp('placeholder', 'Write a message');
});

it('confirms with a key, then draws the moved visit with the stitch, "Done" and a haptic', async () => {
  const { calls } = await openChat({ chat: ok(withDraft()) });

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen.getByLabelText(stitch)).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '0%' });
  expect(screen.queryByRole('button', { name: 'Move to Saturday' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Not this' })).toBeNull();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  expect(keys(calls, CONFIRM)).toHaveLength(1);
  expect(keys(calls, CONFIRM)[0]).toMatch(uuid);
  expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(movedFromPicker());
  expect(
    screen.getByText(
      'About your visit on Saturday, January 16. It can prepare a change. You confirm it.',
    ),
  ).toBeOnTheScreen();
});

// The testing library cannot open a keyboard and calls onPress directly, so a tap test would pass
// with or without the fix. The prop is what lets the first tap reach a button while the keyboard is up.
it('lets a tap reach a button in the chat while the keyboard is open', async () => {
  await openChat({ chat: ok(withDraft()) });

  expect(screen.getByTestId('chat-scroll')).toHaveProp('keyboardShouldPersistTaps', 'handled');
});

it('says "Moving…" while the confirm saves, and turns both buttons and sending off', async () => {
  const { calls } = await openChat({ chat: ok(withDraft()), confirm: 'never' });

  await fireEvent.press(confirmButton());

  expect(await screen.findByRole('button', { name: 'Moving…' })).toBeDisabled();
  expect(discardButton()).toBeDisabled();
  expect(sendButton()).toBeDisabled();
  await fireEvent.press(confirmButton());
  expect(posts(calls, CONFIRM)).toHaveLength(1);
});

it('after no answer, says so, keeps the key and sends the same confirm again', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openChat({
    chat: ok(withDraft()),
    confirm: [...lost, ok(movedFromPicker())],
  });

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(confirmButton()).toHaveAccessibleName('Move to Saturday');
  expect(confirmButton()).toBeEnabled();
  expect(discardButton()).toBeDisabled();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(keys(calls, CONFIRM)).toHaveLength(4);
  expect(new Set(keys(calls, CONFIRM)).size).toBe(1);
});

it('when the server fails the confirm, says what still stands, and a new tap gets a new key', async () => {
  const { calls } = await openChat({
    chat: ok(withDraft()),
    confirm: [problem(500, 'server_error', 'Server error'), ok(movedFromPicker())],
  });

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(couldNotSave)).toBeOnTheScreen();
  expect(confirmButton()).toBeEnabled();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(keys(calls, CONFIRM)).toHaveLength(2);
  expect(keys(calls, CONFIRM)[1]).not.toBe(keys(calls, CONFIRM)[0]);
});

it('turns the change down with "Not this" and a key, and says what stays', async () => {
  const { calls } = await openChat({ chat: ok(withDraft()) });

  await fireEvent.press(discardButton());

  expect(
    await screen.findByText('You turned this change down. Thursday, January 14 stays.'),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Move to Saturday' })).toBeNull();
  expect(keys(calls, DISCARD)).toHaveLength(1);
  expect(keys(calls, DISCARD)[0]).toMatch(uuid);
  expect(posts(calls, CONFIRM)).toHaveLength(0);
});

it('after no answer to "Not this", keeps its key and locks the confirm', async () => {
  const lost: Reply[] = ['network', 'network', 'network'];
  const { calls } = await openChat({
    chat: ok(withDraft()),
    discard: [...lost, ok(changeDraft({ status: 'discarded' }))],
  });

  await fireEvent.press(discardButton());

  expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
  expect(confirmButton()).toBeDisabled();

  await fireEvent.press(discardButton());

  expect(
    await screen.findByText('You turned this change down. Thursday, January 14 stays.'),
  ).toBeOnTheScreen();
  expect(new Set(keys(calls, DISCARD)).size).toBe(1);
  expect(posts(calls, CONFIRM)).toHaveLength(0);
});

it.each([
  ['visit_changed', 'This visit changed while you were saving, so nothing moved.'],
  ['draft_closed', 'This change is closed, so nothing moved.'],
])(
  'after a 409 %s, says the change no longer applies, takes the card away and keeps the visit sent',
  async (code, title) => {
    const now = withAssistant({ status_label: 'Still confirmed' });
    await openChat({ chat: ok(withDraft()), confirm: conflict(code, title, now) });

    await fireEvent.press(confirmButton());

    expect(await screen.findByText(stale)).toBeOnTheScreen();
    expect(screen.queryByTestId('draft-card')).toBeNull();
    expect(screen.queryByText(done)).toBeNull();
    expect(queryClient.getQueryData(['visit', 'v1'])).toEqual(now);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(input()).toBeOnTheScreen();
  },
);

it('when the day was just taken, says nothing changed, what still stands, and asks again', async () => {
  await openChat({
    chat: ok(withDraft()),
    confirm: conflict('option_unavailable', 'That day is not available.', withAssistant()),
  });

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(taken)).toBeOnTheScreen();
  expect(screen.queryByTestId('draft-card')).toBeNull();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
});

it('a 409 on "Not this" also says the change no longer applies', async () => {
  await openChat({
    chat: ok(withDraft()),
    discard: conflict('draft_closed', 'This change is closed.', withAssistant()),
  });

  await fireEvent.press(discardButton());

  expect(await screen.findByText(stale)).toBeOnTheScreen();
  expect(screen.queryByTestId('draft-card')).toBeNull();
});

it('shows an answer without a change as text only', async () => {
  const reply =
    'Dana isn’t free that Sunday. Friday, January 15 and Saturday, January 16 are open.';
  await openChat({ send: ok<AssistantReply>({ reply, draft: null, handed_off: false }) });

  await write('Only Sunday works for me.');

  expect(await screen.findByText(reply)).toBeOnTheScreen();
  expect(screen.getByText('Only Sunday works for me.')).toBeOnTheScreen();
  expect(screen.queryByTestId('draft-card')).toBeNull();
});

it('keeps one card when a reply sends the same draft again, and replaces it when the draft is new', async () => {
  const monday = changeDraft({
    id: 'd2',
    to: {
      date: '2027-01-18',
      label: 'Monday, January 18',
      parts: { weekday: 'Mon', day: '18', month: 'January' },
    },
    confirm_label: 'Move to Monday',
  });
  await openChat({
    chat: ok(withDraft()),
    send: [
      ok<AssistantReply>({ reply: 'It is still there.', draft: changeDraft(), handed_off: false }),
      ok<AssistantReply>({ reply: 'Monday then.', draft: monday, handed_off: false }),
    ],
  });

  await write('Is it still there?');
  await screen.findByText('It is still there.');
  expect(screen.getAllByTestId('draft-card')).toHaveLength(1);

  await write('Monday instead.');
  await screen.findByText('Monday then.');
  expect(screen.getAllByTestId('draft-card')).toHaveLength(1);
  expect(card().getByRole('button', { name: 'Move to Monday' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Move to Saturday' })).toBeNull();
});

it('says a person will read the chat when the assistant handed it over', async () => {
  await openChat({
    send: ok<AssistantReply>({
      reply: 'I asked a person to read this chat. You won’t have to repeat it.',
      draft: null,
      handed_off: true,
    }),
  });

  await write('This is the third time. I want to talk to a person.');

  expect(await screen.findByText(handed)).toBeOnTheScreen();
  expect(screen.getAllByText(handed)).toHaveLength(1);
});

it('says a person will read the chat when one was already asked for', async () => {
  await openChat({ chat: ok(conversation({ handed_off: true })) });

  expect(await screen.findByText(handed)).toBeOnTheScreen();
});

it('when the assistant is not available, offers the open days and a person instead', async () => {
  const { calls } = await openChat({
    send: problem(503, 'assistant_unavailable', 'The assistant is not available'),
  });

  await write(want);

  expect(await screen.findByText(down)).toBeOnTheScreen();
  expect(screen.getByText(want)).toBeOnTheScreen();
  expect(posts(calls, MESSAGES)).toHaveLength(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Pick a date yourself' }));

  expect(await screen.findByRole('heading', { name: 'Pick a new date' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1/move');
});

it('when the assistant is not available with a proposal open, "Pick a date yourself" goes to the visit', async () => {
  const now = openProposal({
    allowed_actions: ['accept_proposal', 'decline_proposal', 'message_assistant', 'request_person'],
  });
  await openChat({
    now,
    send: problem(503, 'assistant_unavailable', 'The assistant is not available'),
  });

  // The offer's days are there to tap, so writing is one tap away (#71).
  await fireEvent.press(screen.getByRole('button', { name: 'Write something else' }));
  await write(want);
  await fireEvent.press(await screen.findByRole('button', { name: 'Pick a date yourself' }));

  expect(screen).toHavePathname('/visits/v1');
  expect(await screen.findByText('Dana can’t make Thursday, January 14')).toBeOnTheScreen();
});

it('when the assistant is not available, asks for a person from the sheet, and says so in the chat', async () => {
  const { calls } = await openChat({
    send: problem(503, 'assistant_unavailable', 'The assistant is not available'),
  });
  await write(want);

  await fireEvent.press(await screen.findByRole('button', { name: 'Ask for a person' }));
  const sheet = within(screen.getByTestId('ask-person-sheet'));
  expect(
    sheet.getByText(
      `Someone from ${brand.config.strings.personTeam} will see this visit and your chat with the assistant, so you won’t have to repeat it. The visit stays as it is.`,
    ),
  ).toBeOnTheScreen();
  await fireEvent.press(sheet.getByRole('button', { name: 'Ask for a person' }));

  expect(await screen.findByText(handed)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'A person has this visit' })).toBeDisabled();
  expect(keys(calls, '/visits/v1/handoff')[0]).toMatch(uuid);
});

it('switched off, shows no composer, keeps a waiting draft confirmable and offers the buttons', async () => {
  const now = visit({ allowed_actions: ['change_date', 'request_person'] });
  await openChat({ now, chat: ok(withDraft()) });

  expect(await screen.findByText(ready)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Message to the assistant')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Pick a date yourself' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Ask for a person' })).toBeEnabled();

  await fireEvent.press(confirmButton());
  expect(await screen.findByText(done)).toBeOnTheScreen();
});

it('switched off, confirming a draft made before names the new date that stands, not "Nothing has changed"', async () => {
  const now = visit({ allowed_actions: ['change_date', 'request_person'] });
  await openChat({ now, chat: ok(withDraft()) });

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(
    screen.getByText(
      'You can’t write to the assistant about this visit now. Your Saturday, January 16 visit stands, and you can do this without it.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/Nothing has changed, and you can do this without it/)).toBeNull();
});

it('switched off with nothing written, asks no question', async () => {
  await openChat({ now: visit({ allowed_actions: ['request_person'] }) });

  expect(
    await screen.findByText(
      'You can’t write to the assistant about this visit now. Your Thursday, January 14 visit stands, and you can do this without it.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Which day works better for you?')).toBeNull();
  expect(screen.queryByLabelText('Message to the assistant')).toBeNull();
});

describe('review fixes: the switched-off notice says only what is true', () => {
  it('for a cancelled visit, says what the API says instead of a date that stands', async () => {
    const now = visit({
      status: 'cancelled',
      status_label: 'Cancelled',
      notice: { code: 'cancelled', label: 'This visit was cancelled' },
      allowed_actions: [],
    });
    await openChat({ now });

    expect(
      await screen.findByText(
        'You can’t write to the assistant about this visit now. This visit was cancelled.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/stands/)).toBeNull();
  });

  it('for a date that passed, says what the API says instead of a date that stands', async () => {
    const now = visit({
      notice: { code: 'date_passed', label: 'Nobody came on Thursday, January 14' },
      allowed_actions: ['request_person'],
    });
    await openChat({ now });

    expect(
      await screen.findByText(
        'You can’t write to the assistant about this visit now. Nobody came on Thursday, January 14.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/stands/)).toBeNull();
  });

  it('after a confirm got no answer, does not say the old date stands', async () => {
    const lost: Reply[] = ['network', 'network', 'network'];
    const now = visit({ allowed_actions: ['change_date', 'request_person'] });
    await openChat({ now, chat: ok(withDraft()), confirm: lost });

    await fireEvent.press(confirmButton());

    expect(await screen.findByText(noAnswer)).toBeOnTheScreen();
    expect(
      screen.getByText(
        'You can’t write to the assistant about this visit now. You can do this without it.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/stands/)).toBeNull();
  });
});

it('offline, keeps the chat with one offline note and turns sending and the card off', async () => {
  await openChat({ chat: ok(withDraft()) });
  await screen.findByText(ready);

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getAllByText(/^You’re offline/)).toHaveLength(1);
  expect(input()).toHaveProp('editable', false);
  expect(sendButton()).toBeDisabled();
  expect(confirmButton()).toBeDisabled();
  expect(discardButton()).toBeDisabled();
});

it('offline with nothing loaded, says the chat shows up with signal and asks nothing', async () => {
  onlineManager.setOnline(false);
  const { calls } = serve({});
  await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });

  expect(
    await screen.findByText('You’re offline. Your chat shows up when you have signal.'),
  ).toBeOnTheScreen();
  expect(screen.queryByLabelText('Message to the assistant')).toBeNull();
  expect(calls).toEqual([]);
});

it('after a 429, says when to try again, puts the message back, and nothing changed', async () => {
  const { calls } = await openChat({
    send: problem(429, 'rate_limited', 'Too many requests', { 'retry-after': '30' }),
  });

  await write(want);

  expect(
    await screen.findByText(
      'Too many messages for now, so that one wasn’t sent. Nothing has changed. Try again in 30 seconds.',
    ),
  ).toBeOnTheScreen();
  expect(input()).toHaveProp('value', want);
  expect(posts(calls, MESSAGES)).toHaveLength(1);
});

it.each([
  [90, 'Try again in 2 minutes.'],
  [3600, 'Try again in 1 hour.'],
])('after a 429 with a wait of %i seconds, says it in words', async (seconds, words) => {
  await openChat({
    send: problem(429, 'rate_limited', 'Too many requests', { 'retry-after': String(seconds) }),
  });

  await write(want);

  expect(await screen.findByText(new RegExp(`${words.replace('.', '\\.')}$`))).toBeOnTheScreen();
});

it('when sending fails, says nothing has changed, puts the message back, and does not send it twice', async () => {
  const { calls } = await openChat({ send: problem(500, 'server_error', 'Server error') });

  await write(want);

  expect(
    await screen.findByText('We couldn’t send that. Nothing has changed. Try again.'),
  ).toBeOnTheScreen();
  expect(input()).toHaveProp('value', want);
  expect(posts(calls, MESSAGES)).toHaveLength(1);
});

it('when a message gets no answer, says so and does not send it again on its own', async () => {
  const { calls } = await openChat({ send: 'network' });

  await write(want);

  expect(
    await screen.findByText(
      'We didn’t hear back. Nothing has changed. Send it again when you’re ready.',
    ),
  ).toBeOnTheScreen();
  expect(input()).toHaveProp('value', want);
  expect(posts(calls, MESSAGES)).toHaveLength(1);
});

it('says the chat could not load, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  serve({ chat: [failed, failed, failed, ok(conversation())] });
  await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });

  expect(
    await screen.findByText('We couldn’t load your chat. Nothing about your visit has changed.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Which day works better for you?')).toBeOnTheScreen();
});

it('says a visit that is not theirs is not available, with no retry', async () => {
  serve({ chat: problem(404, 'not_found', 'Not found') });
  await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });

  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));
  expect(screen).toHavePathname('/visits');
});

it('goes back to the visit from the top bar', async () => {
  await openChat();

  await fireEvent.press(screen.getByRole('button', { name: 'Visit' }));

  expect(screen).toHavePathname('/visits/v1');
  expect(await screen.findByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
});

// The router's test setup swaps Reanimated for its mock, which reports the first frame. motion-test.tsx
// checks the timing.
it('a new draft card rises into place', async () => {
  await openChat();

  await write(want);

  await screen.findByText(ready);
  expect(screen.getByTestId('draft-card-enter')).toHaveStyle({
    opacity: 0,
    transform: [{ translateY: 8 }],
  });
});

it('with reduced motion, the card only fades in, and the confirmed stitch is drawn while the new date fades in', async () => {
  mockReducedMotion = true;
  await openChat();

  await write(want);
  await screen.findByText(ready);
  expect(screen.getByTestId('draft-card-enter')).toHaveStyle({
    opacity: 0,
    transform: [],
  });

  await fireEvent.press(confirmButton());

  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.getByTestId('stitch-new')).toHaveStyle({ opacity: 0 });
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  await waitFor(() => expect(screen.queryByLabelText('Working on it')).toBeNull());
});

describe('review fixes', () => {
  it.each([
    [
      'a confirm answered 409 visit_changed',
      { confirm: conflict('visit_changed', 'This visit changed.', withAssistant()) },
      'confirm',
      stale,
    ],
    [
      'a confirmed move',
      {
        confirm: ok({
          ...movedFromPicker(),
          allowed_actions: ['change_date', 'message_assistant', 'request_person'],
        }),
      },
      'confirm',
      done,
    ],
    [
      'a draft turned down',
      {},
      'discard',
      'You turned this change down. Thursday, January 14 stays.',
    ],
  ] as const)(
    'after %s, a later reply with the same draft id adds no card and draws the outcome once',
    async (_, routes, tap, outcome) => {
      await openChat({
        chat: ok(withDraft()),
        ...routes,
        send: ok<AssistantReply>({
          reply: 'Which day works?',
          draft: changeDraft(),
          handed_off: false,
        }),
      });

      await fireEvent.press(tap === 'confirm' ? confirmButton() : discardButton());
      expect(await screen.findByText(outcome)).toBeOnTheScreen();
      await write('Saturday again.');
      await screen.findByText('Which day works?');

      expect(screen.getAllByText(outcome)).toHaveLength(1);
      expect(screen.queryByTestId('draft-card')).toBeNull();
    },
  );

  it('after a 503, reads the visit again, and with the assistant switched off takes the composer away', async () => {
    const off = withAssistant({ allowed_actions: ['change_date', 'request_person'] });
    // The visit read again after the 503 no longer lists message_assistant.
    const { calls } = fakeApi({
      'GET /visits/v1': [ok(withAssistant()), ok(off)],
      'GET /visits/v1/assistant/messages': ok(conversation()),
      'POST /visits/v1/assistant/messages': problem(
        503,
        'assistant_unavailable',
        'The assistant is not available',
      ),
    });
    setSession({ token: 'tok', user: morgan });
    await renderRouter('./src/app', { initialUrl: '/visits/v1/assistant' });
    await screen.findByText(/^About your visit on/);

    await write(want);

    expect(await screen.findByText(down)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByLabelText('Message to the assistant')).toBeNull());
    expect(
      screen.getByText(
        'You can’t write to the assistant about this visit now. Your Thursday, January 14 visit stands, and you can do this without it.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: 'Pick a date yourself' })).toHaveLength(1);
    expect(calls.filter((call) => call.path === '/visits/v1')).toHaveLength(2);
  });

  it('the placeholder and the card fade out when they leave, and an outcome rises in where the card was', async () => {
    let answer: (reply: Answer) => void = () => {};
    const held = () =>
      new Promise<Answer>((resolve) => {
        answer = resolve;
      });
    await openChat({ send: held });

    await write(want);
    expect(screen.getByTestId('working-enter').props.exiting).toBeDefined();

    await act(async () =>
      answer(ok<AssistantReply>({ reply: ready, draft: changeDraft(), handed_off: false })),
    );
    await screen.findByText(ready);
    expect(screen.getByTestId('draft-card-enter').props.exiting).toBeDefined();

    await fireEvent.press(discardButton());
    await screen.findByText('You turned this change down. Thursday, January 14 stays.');
    expect(screen.getByTestId('outcome-enter')).toHaveStyle({
      opacity: 0,
      transform: [{ translateY: 8 }],
    });
  });

  it('a draft card loaded with the chat also fades out when it leaves', async () => {
    await openChat({ chat: ok(withDraft()) });

    expect(screen.getByTestId('draft-card-enter').props.exiting).toBeDefined();
  });

  // The router's test setup swaps Reanimated for its mock, where every exit is the same stub, so
  // which exit Enter picks with reduced motion is checked in motion-test.tsx.
  it('with reduced motion, the card and the placeholder still have an exit', async () => {
    mockReducedMotion = true;
    await openChat({ send: 'never', chat: ok(withDraft()) });

    expect(screen.getByTestId('draft-card-enter').props.exiting).toBeDefined();
    await write('Saturday again.');
    expect(screen.getByTestId('working-enter').props.exiting).toBeDefined();
  });
});
