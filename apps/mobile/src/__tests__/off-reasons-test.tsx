import { onlineManager } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import type { User, Visit } from '@/api/types';
import { DraftCard } from '@/components/draft-card';
import { setSession } from '@/session';
import {
  changeDraft,
  conversation,
  dana,
  fakeApi,
  morgan,
  offerLimit,
  movable,
  openDays,
  openProposal,
  proDays,
  proVisit,
  reasons,
  withAssistant,
} from '@/testing/fake-api';

// A button that is off says what is missing, offline too (#71, rule 4 of "What comes first"). The
// note at the top of the screen says it once, but the button can be far from it.

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const needsSignal = 'This needs signal to send.';
const ok = (data: unknown) => ({ status: 200, body: { data } });

async function open(path: string, now: Visit, user: User, chat = conversation()) {
  fakeApi({
    'GET /visits/v1': ok(now),
    'GET /visits/v1/move-options':
      user === dana
        ? {
            status: 200,
            body: { data: proDays(), meta: { reasons: reasons(), offer: offerLimit() } },
          }
        : ok(openDays()),
    'GET /visits/v1/assistant/messages': ok(chat),
  });
  setSession({ token: 'tok', user });
  await renderRouter('./src/app', { initialUrl: path });
}
const signal = (on: boolean) => act(async () => onlineManager.setOnline(on));

it.each([
  [
    'the customer’s picker',
    '/visits/v1/move',
    movable(),
    'move-bar',
    'Move to Saturday, January 16',
  ],
  [
    'the pro’s picker',
    '/visits/v1/reschedule',
    proVisit(),
    'reschedule-bar',
    'Move to Friday, January 15',
  ],
])(
  '%s says the button needs signal, and no longer once it is back',
  async (_, path, now, bar, label) => {
    const user = bar === 'move-bar' ? morgan : dana;
    await open(path, now, user);
    await fireEvent.press(
      await screen.findByRole('radio', { name: label.replace('Move to ', '') }),
    );
    if (user === dana) await fireEvent.press(screen.getByRole('radio', { name: 'Health' }));
    const inBar = within(screen.getByTestId(bar));
    expect(inBar.getByRole('button', { name: label })).toBeEnabled();
    expect(inBar.queryByText(needsSignal)).toBeNull();

    await signal(false);

    expect(inBar.getByRole('button', { name: label })).toBeDisabled();
    expect(inBar.getByText(needsSignal)).toBeOnTheScreen();

    await signal(true);
    expect(inBar.queryByText(needsSignal)).toBeNull();
  },
);

it('the pro’s dates on the visit say their button needs signal', async () => {
  await open('/visits/v1', openProposal(), morgan);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Saturday, January 16' }));

  await signal(false);

  expect(screen.getByRole('button', { name: 'Move to Saturday, January 16' })).toBeDisabled();
  expect(screen.getAllByText(needsSignal)).toHaveLength(1);
});

it('the draft card says its button needs signal, and the chat says writing does', async () => {
  await open(
    '/visits/v1/assistant',
    withAssistant(),
    morgan,
    conversation({ draft: changeDraft() }),
  );
  const card = within(await screen.findByTestId('draft-card'));
  expect(screen.queryByText('Writing needs signal.')).toBeNull();

  await signal(false);

  expect(card.getByText(needsSignal)).toBeOnTheScreen();
  expect(screen.getByText('Writing needs signal.')).toBeOnTheScreen();
});

it('the days in the chat say it too, when they take the composer’s place', async () => {
  const now = openProposal({ allowed_actions: ['accept_proposal', 'message_assistant'] });
  await open('/visits/v1/assistant', now, morgan);
  await screen.findByLabelText('Days you can pick');

  await signal(false);

  expect(screen.getByRole('button', { name: 'Write something else' })).toBeDisabled();
  expect(screen.getByText('Writing needs signal.')).toBeOnTheScreen();
});

it.each([
  ['the customer’s picker', '/visits/v1/move', movable(), morgan, 'Saturday, January 16'],
  ['the pro’s picker', '/visits/v1/reschedule', proVisit(), dana, 'Friday, January 15'],
  ['the pro’s dates on the visit', '/visits/v1', openProposal(), morgan, 'Saturday, January 16'],
])('%s says nothing about signal while the change is already on its way', async (...row) => {
  const [, path, now, user, day] = row;
  await open(path, now, user);
  await fireEvent.press(await screen.findByRole('radio', { name: day }));
  if (user === dana) await fireEvent.press(screen.getByRole('radio', { name: 'Health' }));
  fakeApi({ 'POST /visits/v1/move': 'never', 'POST /proposals/p1/accept': 'never' });
  await fireEvent.press(screen.getByRole('button', { name: `Move to ${day}` }));
  expect(await screen.findByRole('button', { name: 'Moving…' })).toBeDisabled();

  await signal(false);

  expect(screen.queryByText(needsSignal)).toBeNull();
});

it.each([
  ['is only off for lack of signal', false, false, true],
  ['is moving', true, false, false],
  ['is locked by "Not this" with no answer', false, true, false],
])('the draft card’s button %s', async (_, saving, confirmLocked, says) => {
  await render(
    <DraftCard
      draft={changeDraft()}
      saving={saving}
      offline
      disabled
      confirmLocked={confirmLocked}
      discardLocked={false}
      failure={null}
      onConfirm={jest.fn()}
      onDiscard={jest.fn()}
    />,
  );
  expect(screen.queryAllByText(needsSignal)).toHaveLength(says ? 1 : 0);
});
