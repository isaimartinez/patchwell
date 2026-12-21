import * as Haptics from 'expo-haptics';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import type { User, Visit } from '@/api/types';
import { getSession, setSession } from '@/session';
import {
  conversation,
  dana,
  fakeApi,
  kai,
  morgan,
  movable,
  movedFromPicker,
  openDays,
  openProposal,
  problem,
  type Reply,
  takenByKai,
  timeRanOut,
  visit,
  withAssistant,
} from '@/testing/fake-api';
import { poll } from '@/theme/requests';
import { border } from '@/theme/tokens';
import { brand } from '@/brand';

let mockReducedMotion = false;
jest.mock('@/theme/reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

beforeEach(() => {
  mockReducedMotion = false;
  jest.mocked(Haptics.notificationAsync).mockClear();
  jest.mocked(Haptics.selectionAsync).mockClear();
});

const ok = (data: Visit) => ({ status: 200, body: { data } });

async function openVisit(user: User, ...replies: Reply[]) {
  fakeApi({ 'GET /visits/v1': replies });
  setSession({ token: 'tok', user });
  return renderRouter('./src/app', { initialUrl: '/visits/v1' });
}

/** The buttons a person can tap, without the way back. */
function tappable() {
  return screen
    .getAllByRole('button')
    .filter((button) => !button.props.accessibilityState?.disabled)
    .map((button) => button.props.accessibilityLabel)
    .filter((label) => label !== 'Visits');
}

it('draws the customer’s visit from what the API sent', async () => {
  await openVisit(morgan, ok(visit()));

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Lawn mowing')).toBeOnTheScreen();
  expect(screen.getByText('Dana R.')).toBeOnTheScreen();
  expect(screen.getByText('Your window')).toBeOnTheScreen();
  expect(screen.getByText('Jan 14 to 15')).toBeOnTheScreen();
  expect(tappable()).toEqual(['Ask for a person']);
  expect(screen.queryByText('Change the date')).toBeNull();
  expect(screen.queryByText('Write to the assistant')).toBeNull();
});

it('draws the pro’s visit with the customer and their window', async () => {
  await openVisit(dana, ok(visit({}, 'pro')));

  expect(await screen.findByText('Morgan')).toBeOnTheScreen();
  expect(screen.getByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.getByText('Jan 14 to 15')).toBeOnTheScreen();
  expect(tappable()).toEqual([]);
});

it('greys out a blocked action and shows the API’s reason under it', async () => {
  await openVisit(
    morgan,
    ok(
      visit({
        blocked_actions: [
          {
            action: 'change_date',
            code: 'past_cutoff',
            label: 'Changes closed on Tuesday, January 12, at 10:00 am. A person can still help.',
          },
        ],
      }),
    ),
  );

  const change = await screen.findByRole('button', { name: 'Change the date' });
  expect(change).toBeDisabled();
  expect(
    screen.getByText(
      'Changes closed on Tuesday, January 12, at 10:00 am. A person can still help.',
    ),
  ).toBeOnTheScreen();
  expect(tappable()).toEqual(['Ask for a person']);
});

it('shows only actions the app knows', async () => {
  await openVisit(
    morgan,
    ok(visit({ allowed_actions: ['change_date', 'message_assistant', 'request_person', 'later'] })),
  );

  expect(await screen.findByRole('button', { name: 'Change the date' })).toBeEnabled();
  expect(tappable()).toEqual(['Change the date', 'Write to the assistant', 'Ask for a person']);
});

it('floats the links as one pane of glass, and keeps the change button out of it (#62)', async () => {
  await openVisit(
    morgan,
    ok(visit({ allowed_actions: ['change_date', 'message_assistant', 'request_person'] })),
  );

  const links = within(await screen.findByTestId('links-group'));
  // Since #64 the assistant is a button of its own, out of the links.
  expect(links.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
    'Ask for a person',
  ]);
  expect(links.queryByRole('button', { name: 'Change the date' })).toBeNull();
  // The way back is the glass capsule.
  expect(screen.getByTestId('back-capsule')).toHaveAccessibleName('Visits');
});

it('makes "Write to the assistant" a button with the brand’s mark, out of the links (#64)', async () => {
  await openVisit(
    morgan,
    ok(visit({ allowed_actions: ['change_date', 'message_assistant', 'request_person'] })),
  );

  const button = await screen.findByRole('button', { name: 'Write to the assistant' });
  expect(
    within(button).getByTestId('assistant-mark', { includeHiddenElements: true }),
  ).toBeTruthy();
  expect(
    within(screen.getByTestId('links-group')).queryByRole('button', {
      name: 'Write to the assistant',
    }),
  ).toBeNull();
  // A secondary button: a surface with the control edge, not a link.
  const look = StyleSheet.flatten(within(button).getByTestId('press-scale').props.style);
  expect(look.borderWidth).toBe(border.control);
});

it('draws the pro’s initials by their name, and a chevron in the way back (#64)', async () => {
  await openVisit(morgan, ok(visit()));

  const facts = within(await screen.findByTestId('visit-facts'));
  expect(facts.getByTestId('avatar', { includeHiddenElements: true })).toHaveTextContent('DR');
  expect(facts.getByText('Dana R.')).toBeOnTheScreen();
  const back = within(screen.getByTestId('back-capsule'));
  expect(back.getByTestId('icon-chevron-left', { includeHiddenElements: true })).toBeTruthy();
  expect(back.getByText('Visits')).toBeOnTheScreen();
});

it('keeps "Ask for a person" as the main button, out of the links, when nobody came (#62)', async () => {
  await openVisit(
    morgan,
    ok(
      visit({
        notice: { code: 'date_passed', label: 'Nobody came' },
        allowed_actions: ['request_person'],
      }),
    ),
  );

  expect(await screen.findByRole('button', { name: 'Ask for a person' })).toBeEnabled();
  expect(screen.queryByTestId('links-group')).toBeNull();
});

it('offers "Write to the assistant" only when the API lists it, and opens the chat', async () => {
  fakeApi({
    'GET /visits/v1': ok(withAssistant()),
    'GET /visits/v1/assistant/messages': { status: 200, body: { data: conversation() } },
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  await fireEvent.press(await screen.findByRole('button', { name: 'Write to the assistant' }));

  expect(await screen.findByRole('heading', { name: 'Assistant' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1/assistant');
});

it('offers "Write to the assistant" with a proposal open, when the API lists it', async () => {
  await openVisit(
    morgan,
    ok(
      openProposal({
        allowed_actions: [
          'accept_proposal',
          'decline_proposal',
          'message_assistant',
          'request_person',
        ],
      }),
    ),
  );

  expect(await screen.findByRole('button', { name: 'Write to the assistant' })).toBeEnabled();
});

it('turns "Write to the assistant" off offline', async () => {
  await openVisit(morgan, ok(withAssistant()));
  expect(await screen.findByRole('button', { name: 'Write to the assistant' })).toBeEnabled();

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getByRole('button', { name: 'Write to the assistant' })).toBeDisabled();
});

it('opens the picker from "Change the date" when the API allows it', async () => {
  fakeApi({
    'GET /visits/v1': ok(movable()),
    'GET /visits/v1/move-options': { status: 200, body: { data: openDays() } },
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  await fireEvent.press(await screen.findByRole('button', { name: 'Change the date' }));

  expect(await screen.findByRole('heading', { name: 'Pick a new date' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/visits/v1/move');
});

it('turns "Change the date" off offline', async () => {
  await openVisit(morgan, ok(movable()));
  expect(await screen.findByRole('button', { name: 'Change the date' })).toBeEnabled();

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getByRole('button', { name: 'Change the date' })).toBeDisabled();
});

it('shows the pro a visit the customer moved: the stitch, who moved it, and the day that left their list', async () => {
  await openVisit(dana, ok(movedFromPicker('pro')));

  const heading = await screen.findByRole('heading', {
    name: 'Morgan moved it to Saturday, January 16',
  });
  expect(heading).toBeOnTheScreen();
  expect(
    screen.getByLabelText('Moved from Thursday, January 14 to Saturday, January 16'),
  ).toBeOnTheScreen();
  // Drawn still: the pro did not just make this change.
  expect(screen.getByTestId('stitch-thread')).toHaveStyle({ width: '100%' });
  expect(screen.getByText('Thursday, January 14 is off your list.')).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.getByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.queryByText(/^Done\./)).toBeNull();
  expect(tappable()).toEqual([]);
});

it('shows the customer a visit they moved earlier as the normal visit', async () => {
  await openVisit(morgan, ok(movedFromPicker()));

  expect(await screen.findByRole('heading', { name: 'Saturday, January 16' })).toBeOnTheScreen();
  expect(screen.queryByText(/^Done\./)).toBeNull();
  expect(screen.queryByText(/moved it to/)).toBeNull();
});

it('tells the customer nobody came, with only "Ask for a person"', async () => {
  await openVisit(
    morgan,
    ok(
      visit({
        notice: { code: 'date_passed', label: 'Nobody came' },
        allowed_actions: ['request_person'],
        blocked_actions: [],
      }),
    ),
  );

  expect(await screen.findByText('Nobody came')).toBeOnTheScreen();
  expect(screen.queryByText('Confirmed')).toBeNull();
  expect(screen.queryByText('Change the date')).toBeNull();
  expect(tappable()).toEqual(['Ask for a person']);
});

it('shows the pro a passed date read only', async () => {
  await openVisit(
    dana,
    ok(
      visit({ notice: { code: 'date_passed', label: 'Date passed' }, allowed_actions: [] }, 'pro'),
    ),
  );

  expect(await screen.findByText('Date passed')).toBeOnTheScreen();
  expect(tappable()).toEqual([]);
});

it.each([
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
] as const)('shows a %s visit read only', async (status, label) => {
  await openVisit(
    morgan,
    ok(
      visit({ status, notice: { code: status, label }, allowed_actions: [], blocked_actions: [] }),
    ),
  );

  expect(await screen.findByText(label)).toBeOnTheScreen();
  expect(tappable()).toEqual([]);
});

it('shows still blocks while the visit loads', async () => {
  await openVisit(morgan, 'never');

  expect(await screen.findByLabelText('Loading this visit')).toBeOnTheScreen();
});

it('says the visit could not load after two retries, and tries again', async () => {
  const failed = problem(500, 'server_error', 'Server error');
  const { calls } = fakeApi({ 'GET /visits/v1': [failed, failed, failed, ok(visit())] });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(
    await screen.findByText('We couldn’t load this visit. Nothing about it has changed.'),
  ).toBeOnTheScreen();
  expect(calls).toHaveLength(3);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
});

it('retries a request that got no answer', async () => {
  const { calls } = fakeApi({ 'GET /visits/v1': ['network', ok(visit())] });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(await screen.findByText('Thursday, January 14')).toBeOnTheScreen();
  expect(calls).toHaveLength(2);
});

it('says a visit that is not there is not available, without retrying, with a way back', async () => {
  const { calls } = fakeApi({
    'GET /visits/v1': [problem(404, 'not_found', 'Not found'), ok(visit())],
    'GET /visits': { status: 200, body: { data: [], meta: { next_cursor: null } } },
  });
  setSession({ token: 'tok', user: morgan });
  await renderRouter('./src/app', { initialUrl: '/visits/v1' });

  expect(await screen.findByText('This visit isn’t available.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(calls).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Back to your visits' }));

  expect(screen).toHavePathname('/visits');
});

// #18: no answer in time (row 8), and another pro took the visit (row 10).

const ranOut =
  'Time to answer ran out, so we’re looking for another pro. Thursday, January 14 stays booked.';
const nothingToDo = 'You don’t have to do anything. The new pro’s name will show up here.';
const kaiTook = 'Kai took your visit. The date is the same.';

/** The texts are drawn in this order, top to bottom. */
function expectInOrder(texts: string[]) {
  const all = screen.getAllByText(/./);
  const positions = texts.map((text) => all.indexOf(screen.getByText(text)));
  expect(positions.every((at) => at >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
}

/** A sentence, not a tag or a note: it sits in no status box. */
function expectPlainSentence(text: string) {
  const boxes = screen.queryAllByRole('status');
  expect(boxes.some((box) => within(box).queryByText(text))).toBe(false);
}

const noHaptic = () => {
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  expect(Haptics.selectionAsync).not.toHaveBeenCalled();
};

describe.each([false, true])('rows 8 and 10 (reduced motion: %s)', (reduced) => {
  beforeEach(() => {
    mockReducedMotion = reduced;
  });

  it('row 8: the status, the kept date, the API’s sentence and that there is nothing to do', async () => {
    await openVisit(morgan, ok(timeRanOut()));

    expect(await screen.findByText(ranOut)).toBeOnTheScreen();
    expectInOrder(['Looking for a pro', 'Thursday, January 14', ranOut, nothingToDo]);
    expect(screen.getByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
    expectPlainSentence(ranOut);
    expect(screen.getByText('Not yet')).toBeOnTheScreen();
    expect(screen.queryByText('Your window')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByRole('button', { name: 'Change the date' })).toBeDisabled();
    expect(
      screen.getByText(
        'We’re looking for another pro. You can change the date once one takes the visit.',
      ),
    ).toBeOnTheScreen();
    expect(tappable()).toEqual(['Ask for a person']);
    noHaptic();
  });

  it('row 10: the new pro and the API’s sentence, with the window and the date kept', async () => {
    await openVisit(morgan, ok(takenByKai()));

    expect(await screen.findByText(kaiTook)).toBeOnTheScreen();
    expectInOrder(['Confirmed', 'Thursday, January 14', kaiTook]);
    expectPlainSentence(kaiTook);
    expect(screen.getByText('Kai M.')).toBeOnTheScreen();
    expect(screen.queryByText('Dana R.')).toBeNull();
    expect(screen.getByText('Your window')).toBeOnTheScreen();
    expect(screen.getByText('Jan 14 to 15')).toBeOnTheScreen();
    expect(tappable()).toEqual(['Change the date', 'Ask for a person']);
    noHaptic();
  });
});

describe('row 8 arriving from a check', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it.each([false, true])(
    'replaces the open dates with row 8, with no haptic, and stops checking (reduced motion: %s)',
    async (reduced) => {
      mockReducedMotion = reduced;
      const { calls } = fakeApi({ 'GET /visits/v1': [ok(openProposal()), ok(timeRanOut())] });
      setSession({ token: 'tok', user: morgan });
      await renderRouter('./src/app', { initialUrl: '/visits/v1' });
      expect(await screen.findByText('Waiting for you')).toBeOnTheScreen();

      await wait(poll.proposal);

      expect(await screen.findByText(ranOut)).toBeOnTheScreen();
      expect(screen.getByText(nothingToDo)).toBeOnTheScreen();
      expect(screen.queryByText('Waiting for you')).toBeNull();
      expect(screen.queryByRole('radio')).toBeNull();
      // A check is not a tap: nothing was picked or confirmed.
      noHaptic();
      await wait(poll.proposal * 3);
      expect(calls.filter((call) => call.path === '/visits/v1')).toHaveLength(2);
    },
  );

  // Through the router, Reanimated writes only the first frame into the style, so this checks that
  // a status fade starts from the right place. Its timing (`state`, or `reducedFade`) is the same
  // `VisitTag` the pro's tag uses, timed in motion-test.tsx.
  it.each([false, true])(
    'the tag is still on open, and its new label starts a fade when the check brings row 8 (reduced motion: %s)',
    async (reduced) => {
      mockReducedMotion = reduced;
      fakeApi({ 'GET /visits/v1': [ok(openProposal()), ok(timeRanOut())] });
      setSession({ token: 'tok', user: morgan });
      await renderRouter('./src/app', { initialUrl: '/visits/v1' });
      await screen.findByText('Waiting for you');
      const tag = () => screen.getByTestId('visit-tag');
      expect(within(tag()).getByText('Waiting for you')).toBeOnTheScreen();
      expect(tag()).toHaveStyle({ opacity: 1, transform: [{ translateY: 0 }] });

      await wait(poll.proposal);
      await screen.findByText(ranOut);

      expect(within(tag()).getByText('Looking for a pro')).toBeOnTheScreen();
      expect(tag()).toHaveStyle({ opacity: 0, transform: [{ translateY: 0 }] });
    },
  );
});

it('row 10 for the new pro: row 1, with no notice and no one else’s dates', async () => {
  await openVisit(kai, ok(takenByKai('pro')));

  expect(await screen.findByText('Morgan’s window')).toBeOnTheScreen();
  expect(screen.getByRole('heading', { name: 'Thursday, January 14' })).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();
  expect(screen.queryByText(/took your visit/)).toBeNull();
  expect(screen.queryByText(/ran out/)).toBeNull();
  expect(screen.queryByText(/offered other days/)).toBeNull();
});

it('goes back to sign-in when the token is no longer valid', async () => {
  await openVisit(morgan, problem(401, 'unauthenticated', 'Unauthenticated'));

  expect(await screen.findByText(brand.config.strings.signInHeading)).toBeOnTheScreen();
  expect(getSession()).toBeNull();
});
