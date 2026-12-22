import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import type { Notification, User, Visit } from '@/api/types';
import { queryClient } from '@/query';
import { setSession } from '@/session';
import {
  dana,
  deadlineNotices,
  fakeApi,
  morgan,
  movable,
  movedByCustomer,
  movedByPro,
  notification,
  openProposal,
  problem,
  proposal,
  proVisit,
  type Reply,
  visit,
  withdrawn,
} from '@/testing/fake-api';
import { backToPhone, onWeb } from '@/testing/window';
import { poll } from '@/theme/requests';

// What needs an answer comes before what is only news, on the visit list (#71).

afterEach(backToPhone);

const page = (data: unknown[]) => ({ status: 200, body: { data, meta: { next_cursor: null } } });
const later = movable({
  id: 'v2',
  service: 'Hedge trimming',
  scheduled_date: { date: '2027-01-08', label: 'Friday, January 8' },
});
const past = visit({
  id: 'v3',
  service: 'Leaf cleanup',
  scheduled_date: { date: '2027-01-04', label: 'Monday, January 4' },
  status: 'completed',
  notice: { code: 'completed', label: 'Done' },
  allowed_actions: [],
});

const offered = (visitId = 'v1') =>
  notification({
    id: `offered-${visitId}`,
    code: 'dates_offered',
    title: 'Dana can’t make it',
    body: 'Pick one of two dates by Tuesday, January 12, 3:00 pm.',
    visit_id: visitId,
  });
const reminder = deadlineNotices.answerReminder();
/** News that nothing on its visit can contradict. */
const news = (n: number) =>
  notification({ id: `news-${n}`, code: 'customer_declined', title: `News ${n}`, visit_id: 'v2' });

async function openList(
  visits: Visit[] | Reply,
  notices: Notification[] = [],
  user: User = morgan,
  url = '/visits',
) {
  setSession({ token: 'tok', user });
  fakeApi({
    'GET /visits': Array.isArray(visits) ? page(visits) : visits,
    'GET /visits/v1': { status: 200, body: { data: openProposal() } },
    'GET /visits/v2': { status: 200, body: { data: later } },
    'GET /notifications': page(notices),
  });
  await renderRouter('./src/app', { initialUrl: url });
}

/** Every heading on the list, from the top. */
const order = () =>
  screen
    .getAllByRole('heading')
    .map((node) => [node.props.children as unknown].flat().join('').replace(/\s+/g, ' '));

describe('on a phone', () => {
  it('puts the visit that waits for an answer first, over the news and the other visits', async () => {
    await openList([later, openProposal(), past], [news(1)]);

    await screen.findByRole('heading', { name: 'News 1' });
    expect(order()).toEqual(['Your visits', 'Needs your answer', 'News 1', 'Coming up', 'Earlier']);
  });

  it('says until when, and its button opens the visit', async () => {
    await openList([later, openProposal()]);

    const card = within(await screen.findByTestId('answer-card'));
    expect(card.getByText(/Dana can’t make Thursday/)).toBeOnTheScreen();
    expect(card.getByText('Answer by Tuesday, January 12, 3:00 pm.')).toBeOnTheScreen();
    expect(card.getByText('Waiting for you')).toBeOnTheScreen();
    await fireEvent.press(card.getByRole('button', { name: 'Choose a date' }));

    expect(screen).toHavePathname('/visits/v1');
  });

  it('draws that visit once, and keeps its row as a way in', async () => {
    await openList([later, openProposal()]);
    await screen.findByTestId('answer-card');

    const rows = screen.getAllByTestId('visit-row');
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      'Lawn mowing, Thursday, January 14. Dana can’t make Thursday, January 14',
      'Hedge trimming, Friday, January 8',
    ]);
    await fireEvent.press(rows[0]!);
    expect(screen).toHavePathname('/visits/v1');
  });

  it('reads the API’s action, not the proposal: past its deadline, nothing asks', async () => {
    await openList([
      visit({ proposal: proposal(), allowed_actions: ['request_person'] }),
      openProposal({ id: 'v2', allowed_actions: ['request_person'] }),
    ]);

    await screen.findAllByTestId('visit-row');
    expect(screen.queryByTestId('answer-card')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Needs your answer' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Coming up' })).toBeNull();
  });
});

describe('a notice that asks for an answer', () => {
  it.each([
    ['waits, since its card says it better', openProposal()],
    ['was answered', movedByCustomer()],
    ['had its dates withdrawn', withdrawn()],
  ])('is not drawn when its visit %s', async (_, now) => {
    await openList([now], [offered(), reminder, news(1)]);

    await screen.findByRole('heading', { name: 'News 1' });
    await screen.findAllByTestId('visit-row');
    expect(screen.queryByText('Dana can’t make it')).toBeNull();
    expect(screen.queryByText(reminder.title)).toBeNull();
    // Nor is it counted as an earlier one.
    expect(screen.queryByRole('button', { name: /earlier notice/ })).toBeNull();
  });

  it('is kept in view when its visit is not among the ones loaded', async () => {
    await openList([later], [news(1), news(2), offered('v9')]);

    expect(await screen.findByRole('heading', { name: 'Dana can’t make it' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '1 earlier notice' })).toBeOnTheScreen();
  });

  it('waits for the visits, so it never shows and then goes', async () => {
    await openList('never', [offered(), news(1)]);

    expect(await screen.findByRole('heading', { name: 'News 1' })).toBeOnTheScreen();
    expect(screen.queryByText('Dana can’t make it')).toBeNull();
  });

  it('is drawn when the visits could not load', async () => {
    await openList(problem(403, 'forbidden', 'No'), [offered()]);

    expect(await screen.findByText(/We couldn’t load your visits/)).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'Dana can’t make it' })).toBeOnTheScreen();
  });

  it('is drawn when its visit could not be refreshed, and the row is from before the offer', async () => {
    await openList([visit()]);
    await screen.findAllByTestId('visit-row');
    fakeApi({
      'GET /visits': problem(429, 'too_many_requests', 'Slow down'),
      'GET /notifications': page([offered()]),
    });
    const updatedAt = Date.now() - poll.quiet;
    await act(async () => queryClient.setQueryData(['visits'], (now) => now, { updatedAt }));

    await act(async () => void queryClient.refetchQueries());

    expect(await screen.findByText('We couldn’t refresh your visits.')).toBeOnTheScreen();
    expect(await screen.findByRole('heading', { name: 'Dana can’t make it' })).toBeOnTheScreen();
  });
});

describe('the news', () => {
  const stands = { code: 'pro_kept_date' as const, label: 'Thursday, January 14 stands.' };

  it('about a visit that waits for an answer now is not drawn, since the visit says it better', async () => {
    const old = notification({
      code: 'moved_by_pro',
      title: 'Dana moved your visit',
      visit_id: 'v1',
    });
    await openList([openProposal(), later], [old, news(1)]);

    await screen.findByTestId('answer-card');
    expect(await screen.findByRole('heading', { name: 'News 1' })).toBeOnTheScreen();
    expect(screen.queryByText(old.title)).toBeNull();
    expect(screen.queryByRole('button', { name: /earlier notice/ })).toBeNull();
  });

  it.each([
    ['is drawn while its visit still says so', visit({ notice: stands }), true],
    ['is not drawn once the customer picked another day', movedByCustomer(), false],
    ['is drawn when its visit is not among the ones loaded', later, true],
  ])('that the pro can make it after all %s', async (_, now, drawn) => {
    const kept = notification({ code: 'pro_kept_date', title: 'Dana can make it after all' });
    await openList([now], [notification({ id: 'n9', title: 'News 9', visit_id: 'v9' }), kept]);

    await screen.findByRole('heading', { name: 'News 9' });
    await screen.findAllByTestId('visit-row');
    // Behind the button, or not there at all.
    expect(screen.queryAllByRole('button', { name: '1 earlier notice' })).toHaveLength(
      drawn ? 1 : 0,
    );
  });

  it.each([
    ['just now', 0],
    ['a minute ago', poll.quiet],
  ])('newer than the visits stays when they fail to refresh, loaded %s', async (_, age) => {
    await openList([openProposal()]);
    await screen.findByTestId('answer-card');
    const updatedAt = Date.now() - age;
    const at = (ms: number) => new Date(updatedAt + ms).toISOString();
    const kept = { code: 'pro_kept_date' as const, title: 'Dana can make it after all' };
    fakeApi({
      'GET /visits': problem(429, 'too_many_requests', 'Slow down'),
      'GET /notifications': page([
        notification({ ...kept, created_at: at(5_000) }),
        notification({ id: 'n0', title: 'From before', created_at: at(-60_000) }),
      ]),
    });
    await act(async () => queryClient.setQueryData(['visits'], (now) => now, { updatedAt }));

    await act(async () => void queryClient.refetchQueries());

    expect(await screen.findByRole('heading', { name: kept.title })).toBeOnTheScreen();
    // What the visit already contradicted when it was loaded stays out.
    expect(screen.queryByRole('button', { name: /earlier notice/ })).toBeNull();
  });

  it('that the pro can make it after all waits for the visits, so it never shows and then goes', async () => {
    const kept = notification({ code: 'pro_kept_date', title: 'Dana can make it after all' });
    await openList('never', [kept, news(1)]);

    expect(await screen.findByRole('heading', { name: 'News 1' })).toBeOnTheScreen();
    expect(screen.queryByText(kept.title)).toBeNull();
  });

  it('that the pro can make it after all is drawn once per visit, the last time', async () => {
    const kept = (id: string, body: string) =>
      notification({ id, code: 'pro_kept_date', title: 'Dana can make it after all', body });
    await openList(
      [visit({ notice: stands })],
      [kept('n2', 'Thursday, January 14 stands.'), kept('n1', 'Tuesday, January 12 stands.')],
    );

    expect(await screen.findByText('Thursday, January 14 stands.')).toBeOnTheScreen();
    await screen.findAllByTestId('visit-row');
    expect(screen.queryByRole('button', { name: /earlier notice/ })).toBeNull();
  });

  const own = {
    from: { date: '2027-01-15', label: 'Friday, January 15' },
    to: { date: '2027-01-14', label: 'Thursday, January 14' },
    by: 'customer' as const,
    reason: null,
    note: null,
    inside_window: true,
    picked_offer: false,
    at: '2027-01-11T19:00:00Z',
  };
  const moved = notification({ title: 'Dana moved your visit' });
  const before = { ...moved, created_at: '2027-01-11T17:00:00Z' };
  const picked = notification({ code: 'customer_picked', title: 'Morgan picked Saturday' });

  it.each([
    ['the pro moved it stays while that is its last move', moved, movedByPro(), morgan, true],
    [
      'the pro moved it goes once the customer did',
      moved,
      visit({ last_move: own }),
      morgan,
      false,
    ],
    ['the pro moved it goes with a new pro', moved, visit({ last_move: null }), morgan, false],
    ['the pro moved it goes once the pro moved it again', before, movedByPro(), morgan, false],
    ['a date was picked stays while it stands', picked, movedByCustomer(), dana, true],
    [
      'a date was picked goes once the customer took another',
      picked,
      visit({ last_move: own }),
      dana,
      false,
    ],
    ['a date was picked goes once the pro moved it', picked, movedByPro('pro'), dana, false],
    [
      'a date was picked goes once another offer was',
      { ...picked, created_at: before.created_at },
      movedByCustomer(),
      dana,
      false,
    ],
    ['it moved stays when its visit is not among the ones loaded', moved, later, morgan, true],
  ])('that %s', async (_, notice, now, user, drawn) => {
    await openList([now], [notification({ ...news(9), visit_id: 'v9' }), notice], user);

    await screen.findByRole('heading', { name: 'News 9' });
    await screen.findAllByTestId('visit-row');
    expect(screen.queryAllByRole('button', { name: '1 earlier notice' })).toHaveLength(
      drawn ? 1 : 0,
    );
  });

  it('that the pro moved it is drawn once per visit, the last time', async () => {
    const older = { ...moved, id: 'n0', title: 'Dana moved your visit before' };
    await openList([movedByPro()], [moved, older]);

    expect(await screen.findByRole('heading', { name: moved.title })).toBeOnTheScreen();
    await screen.findAllByTestId('visit-row');
    expect(screen.queryByRole('button', { name: /earlier notice/ })).toBeNull();
  });

  it('shows the newest, and the earlier ones behind one button', async () => {
    await openList([proVisit()], [news(3), news(2), news(1)], dana);

    expect(await screen.findByRole('heading', { name: 'News 3' })).toBeOnTheScreen();
    expect(screen.queryByText('News 2')).toBeNull();
    const more = screen.getByRole('button', { name: '2 earlier notices' });
    expect(more).toBeCollapsed();
    const hidden = { includeHiddenElements: true };
    expect(within(more).getByTestId('icon-chevron-down', hidden)).toBeTruthy();

    await fireEvent.press(more);

    expect(screen.getByRole('heading', { name: 'News 2' })).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'News 1' })).toBeOnTheScreen();
    const less = screen.getByRole('button', { name: 'Hide earlier notices' });
    expect(less).toBeExpanded();
    await fireEvent.press(less);
    expect(screen.queryByText('News 2')).toBeNull();
  });

  it('has no button with only one', async () => {
    await openList([proVisit()], [news(1)], dana);

    await screen.findByRole('heading', { name: 'News 1' });
    expect(screen.queryByRole('button', { name: /earlier/ })).toBeNull();
  });
});

it('on a wide window the order is the same, and the visit opens beside the list with no button', async () => {
  onWeb(1440);
  await openList([later, openProposal(), past], [news(1)], morgan, '/visits/v2');

  const side = within(screen.getByTestId('visit-side'));
  await side.findByRole('heading', { name: 'News 1' });
  await side.findAllByTestId('visit-row');
  expect(side.getAllByRole('heading').map((node) => String(node.props.children))).toEqual([
    'Your visits',
    'Needs your answer',
    'News 1',
    'Coming up',
    'Earlier',
  ]);
  expect(side.queryByRole('button', { name: 'Choose a date' })).toBeNull();
});
