import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import type { User, Visit } from '@/api/types';
import { brand } from '@/brand';
import { setSession } from '@/session';
import {
  conversation,
  dana,
  fakeApi,
  morgan,
  openProposal,
  proVisit,
  type Reply,
  visit,
  withAssistant,
} from '@/testing/fake-api';
import { colors, space } from '@/theme/tokens';

// #64: the assistant up front. The list offers it only when the API lists `message_assistant`.

const ok = <T,>(data: T) => ({ status: 200, body: { data } });
const page = <T,>(data: T[]) => ({ status: 200, body: { data, meta: { next_cursor: null } } });

/** Row 1 without the assistant, then two visits with it: the first of those is the one asked about. */
const next = withAssistant({
  id: 'v2',
  scheduled_date: { date: '2027-01-16', label: 'Saturday, January 16' },
});
const later = withAssistant({
  id: 'v3',
  scheduled_date: { date: '2027-01-23', label: 'Saturday, January 23' },
});

async function openList(user: User, rows: Visit[], extra: Record<string, Reply> = {}) {
  const api = fakeApi({ 'GET /visits': page(rows), 'GET /notifications': page([]), ...extra });
  setSession({ token: 'tok', user });
  await renderRouter('./src/app', { initialUrl: '/visits' });
  await screen.findAllByTestId('visit-row');
  return api;
}

const tray = () => within(screen.getByTestId('assistant-tray'));
const chatRoutes = {
  'GET /visits/v2': ok(next),
  'GET /visits/v2/assistant/messages': ok(conversation()),
};

it('floats the assistant at the bottom of the customer’s list, about the first visit that allows it', async () => {
  await openList(morgan, [visit(), next, later]);

  expect(tray().getByText('About Saturday, January 16')).toBeOnTheScreen();
  expect(tray().getByRole('button', { name: 'Write to the assistant' })).toHaveTextContent(
    'Tell me what you need…',
  );
  expect(tray().getByRole('button', { name: 'Another day' })).toBeOnTheScreen();
  expect(tray().getByRole('button', { name: 'The weekend' })).toBeOnTheScreen();
});

/** Tomorrow's visit: the assistant can talk about it, but its date can no longer change (#71). */
const closed = withAssistant({
  id: 'v0',
  allowed_actions: ['message_assistant', 'request_person'],
  blocked_actions: [
    {
      action: 'change_date',
      code: 'past_cutoff',
      label: 'Changes closed on Tuesday, January 12 at 10:00 am, two days before the visit.',
    },
  ],
});

it('asks about the first visit whose date can still change, not one past its cutoff (#71)', async () => {
  await openList(morgan, [closed, next, later], chatRoutes);

  expect(tray().getByText('About Saturday, January 16')).toBeOnTheScreen();

  await fireEvent.press(tray().getByRole('button', { name: 'Another day' }));

  expect(await screen.findByRole('heading', { name: 'Assistant' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v2/assistant');
  expect(await screen.findByLabelText('Message to the assistant')).toHaveProp(
    'value',
    'Move it to another day',
  );
});

it('still asks about the first visit that allows it when no date can change (#71)', async () => {
  await openList(morgan, [visit(), closed]);

  expect(tray().getByText('About Thursday, January 14')).toBeOnTheScreen();
});

it('marks the tray’s field with the message icon (#64, PR 2)', async () => {
  await openList(morgan, [next]);

  const field = within(tray().getByRole('button', { name: 'Write to the assistant' }));
  expect(field.getByTestId('icon-message', { includeHiddenElements: true })).toBeTruthy();
});

it('offers no assistant when no visit allows it, and never to a pro', async () => {
  await openList(morgan, [visit()]);
  expect(screen.queryByTestId('assistant-tray')).toBeNull();

  await openList(dana, [proVisit()]);
  expect(screen.queryByTestId('assistant-tray')).toBeNull();
});

it('opens that visit’s chat with the suggestion written in, and sends nothing', async () => {
  const api = await openList(morgan, [visit(), next, later], chatRoutes);

  await fireEvent.press(tray().getByRole('button', { name: 'The weekend' }));

  expect(await screen.findByRole('heading', { name: 'Assistant' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v2/assistant');
  expect(await screen.findByLabelText('Message to the assistant')).toHaveProp(
    'value',
    'The weekend works better',
  );
  expect(api.calls.filter((call) => call.method === 'POST')).toEqual([]);
});

it('opens the chat empty from the prompt', async () => {
  await openList(morgan, [next], chatRoutes);

  await fireEvent.press(tray().getByRole('button', { name: 'Write to the assistant' }));

  expect(await screen.findByLabelText('Message to the assistant')).toHaveProp('value', '');
  expect(screen).toHavePathname('/visits/v2/assistant');
});

it('keeps room under the last row, so the tray never covers it', async () => {
  await openList(morgan, [next]);

  await act(async () => {
    fireEvent(screen.getByTestId('assistant-tray'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 150 } },
    });
  });

  const list = StyleSheet.flatten(screen.getByTestId('visit-list').props.contentContainerStyle);
  expect(list.paddingBottom).toBeGreaterThanOrEqual(150 + space.xl);
});

it('marks the assistant with the brand’s letter, in the brand’s colors', async () => {
  await openList(morgan, [next]);

  const mark = tray().getByTestId('assistant-mark', { includeHiddenElements: true });
  expect(StyleSheet.flatten(mark.props.style).backgroundColor).toBe(colors.primary);
  expect(mark).toHaveTextContent(brand.config.wordmark.text.charAt(0));
  // A patch brand gets the stitch; a plain one does not.
  const stitch = tray().queryByTestId('assistant-mark-stitch', { includeHiddenElements: true });
  if (brand.config.wordmark.style === 'patch') {
    expect(StyleSheet.flatten(stitch?.props.style).borderColor).toBe(colors.stitchOnPrimary);
  } else {
    expect(stitch).toBeNull();
  }
});

it('is about the visit that waits for an answer, before one that can move (#71)', async () => {
  const waiting = openProposal({
    id: 'v3',
    allowed_actions: ['accept_proposal', 'decline_proposal', 'message_assistant'],
  });
  await openList(morgan, [next, waiting, later]);

  expect(tray().getByText('About Thursday, January 14')).toBeOnTheScreen();
  // Only the pro's days can be picked now, and the chat shows them.
  expect(tray().queryByRole('button', { name: 'Another day' })).toBeNull();
  expect(tray().queryByRole('button', { name: 'The weekend' })).toBeNull();
  expect(tray().getByRole('button', { name: 'Write to the assistant' })).toBeOnTheScreen();
});
