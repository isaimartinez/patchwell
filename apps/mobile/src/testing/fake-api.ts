import type {
  AssistantMessage,
  ChangeDraft,
  Conversation,
  MoveOption,
  Notification,
  OfferLimit,
  Proposal,
  RescheduleReason,
  Role,
  User,
  Visit,
} from '@/api/types';

// A stand-in for the API in tests. Only tests import this file.

export type Answer = { status: number; body?: unknown; headers?: Record<string, string> };

/** An answer, no answer at all ('network'), one that never comes, or one the test sends later. */
export type Reply = Answer | 'network' | 'never' | (() => Promise<Answer>);

export type Call = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
};

/**
 * Replaces `fetch`. Keys are "METHOD /path" without the base URL; a key without "?" also matches
 * the path with any query. A list of replies is used in order, and the last one repeats.
 */
export function fakeApi(routes: Record<string, Reply | Reply[]>) {
  const calls: Call[] = [];
  const used: Record<string, number> = {};

  const fake = jest.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1/, '');
    const headers = (init.headers ?? {}) as Record<string, string>;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, headers, body });

    const key =
      `${method} ${path}` in routes ? `${method} ${path}` : `${method} ${path.split('?')[0]}`;
    const route = routes[key];
    if (route === undefined) throw new Error(`No fake reply for ${method} ${path}`);
    const list = Array.isArray(route) ? route : [route];
    const index = Math.min(used[key] ?? 0, list.length - 1);
    used[key] = (used[key] ?? 0) + 1;
    const listed = list[index] as Reply;

    if (listed === 'network') throw new TypeError('Network request failed');
    if (listed === 'never') return new Promise<never>(() => {});
    const reply = typeof listed === 'function' ? await listed() : listed;
    const replyHeaders = reply.headers ?? {};
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      headers: { get: (name: string) => replyHeaders[name.toLowerCase()] ?? null },
      json: async () => reply.body,
    };
  });

  globalThis.fetch = fake as unknown as typeof fetch;
  return { fetch: fake, calls };
}

export function problem(
  status: number,
  code: string,
  title: string,
  headers?: Record<string, string>,
) {
  return {
    status,
    headers: { 'content-type': 'application/problem+json', ...headers },
    body: { type: 'about:blank', title, status, code },
  };
}

export const morgan: User = { id: 1, name: 'Morgan', role: 'customer', brand: 'patchwell' };
export const dana: User = { id: 2, name: 'Dana', role: 'pro', brand: 'patchwell' };
/** The brand's spare pro, who takes a visit after Dana left it (#18). */
export const kai: User = { id: 3, name: 'Kai', role: 'pro', brand: 'patchwell' };

/** Row 1 as the API would send it. */
export function visit(overrides: Partial<Visit> = {}, role: Role = 'customer'): Visit {
  return {
    id: 'v1',
    status: 'scheduled',
    status_label: 'Confirmed',
    service: 'Lawn mowing',
    scheduled_date: { date: '2027-01-14', label: 'Thursday, January 14' },
    window: { start: '2027-01-14', end: '2027-01-15', label: 'Jan 14 to 15' },
    ...(role === 'customer'
      ? { pro: { name: 'Dana R.', first_name: 'Dana' } }
      : { customer: { name: 'Morgan', first_name: 'Morgan' } }),
    notice: null,
    last_move: null,
    proposal: null,
    allowed_actions: role === 'customer' ? ['request_person'] : [],
    blocked_actions: [],
    ...overrides,
  };
}

/** A proposal as section 7 sends it ("The proposal in a visit"), from Dana for Thursday, January 14. */
export function proposal(overrides: Partial<Proposal> = {}): Proposal {
  return {
    id: 'p1',
    status: 'pending',
    title: 'Dana can’t make Thursday, January 14',
    reason: { code: 'equipment', label: 'Equipment problem' },
    note: 'Mower is in the shop until Saturday.',
    expires_at: '2027-01-12T21:00:00Z',
    expires_label: 'Answer by Tuesday, January 12, 3:00 pm.',
    no_answer_label:
      'With no answer, Thursday, January 14 stays booked and we look for another pro.',
    decline_label:
      'Thursday, January 14 stays booked. Dana leaves this visit and we look for someone else. We can’t be sure we’ll find one for that day.',
    withdraw_label: null,
    options: [
      {
        id: 'po_16',
        date: '2027-01-16',
        label: 'Saturday, January 16',
        parts: { weekday: 'Sat', day: '16', month: 'January' },
      },
      {
        id: 'po_18',
        date: '2027-01-18',
        label: 'Monday, January 18',
        parts: { weekday: 'Mon', day: '18', month: 'January' },
      },
    ],
    ...overrides,
  };
}

/** Row 5 for the customer: a proposal open and in time. */
export function openProposal(overrides: Partial<Visit> = {}): Visit {
  return visit({
    proposal: proposal(),
    notice: { code: 'answer_needed', label: 'Waiting for you' },
    allowed_actions: ['accept_proposal', 'decline_proposal', 'request_person'],
    blocked_actions: [
      { action: 'change_date', code: 'proposal_open', label: 'Answer Dana’s dates first' },
    ],
    ...overrides,
  });
}

/** Row 6: what accept answers, the visit moved to Saturday, January 16. */
export function movedByCustomer(): Visit {
  return visit({
    scheduled_date: { date: '2027-01-16', label: 'Saturday, January 16' },
    window: { start: '2027-01-16', end: '2027-01-16', label: 'Jan 16' },
    proposal: proposal({ status: 'accepted' }),
    last_move: {
      from: { date: '2027-01-14', label: 'Thursday, January 14' },
      to: { date: '2027-01-16', label: 'Saturday, January 16' },
      by: 'customer',
      reason: { code: 'equipment', label: 'Equipment problem' },
      note: 'Mower is in the shop until Saturday.',
      inside_window: false,
      picked_offer: true,
      at: '2027-01-11T18:00:00Z',
    },
    // Changing the date is #15, so the API lists only what exists.
    allowed_actions: ['request_person'],
  });
}

/** Row 7: what decline answers, the date kept and no pro. */
export function lookingForPro(): Visit {
  return visit({
    status: 'needs_pro',
    status_label: 'Looking for a pro',
    pro: null,
    notice: {
      code: 'looking_for_pro',
      label: 'You asked for another pro. Thursday, January 14 stays booked while we look for one.',
    },
    proposal: proposal({ status: 'declined' }),
    allowed_actions: ['request_person'],
    blocked_actions: [
      {
        action: 'change_date',
        code: 'looking_for_pro',
        label: 'We’re looking for another pro. You can change the date once one takes the visit.',
      },
    ],
  });
}

/**
 * Row 8 (#18): Morgan did not answer Dana's dates in time. The API reuses `looking_for_pro` with
 * the expiry's words, and Dana can no longer read the visit (404).
 */
export function timeRanOut(): Visit {
  const row7 = lookingForPro();
  return {
    ...row7,
    notice: {
      code: 'looking_for_pro',
      label:
        'Time to answer ran out, so we’re looking for another pro. Thursday, January 14 stays booked.',
    },
    proposal: proposal({ status: 'expired' }),
  };
}

/**
 * Row 10 (#18): Kai took the visit on the date it kept. The customer reads `pro_assigned`, and Kai
 * sees row 1: no notice, and no proposal, since the latest one is Dana's.
 */
export function takenByKai(role: Role = 'customer'): Visit {
  if (role === 'pro')
    return visit({ allowed_actions: ['move_inside_window', 'propose_dates'] }, 'pro');
  return visit({
    pro: { name: 'Kai M.', first_name: 'Kai' },
    notice: { code: 'pro_assigned', label: 'Kai took your visit. The date is the same.' },
    proposal: proposal({ status: 'expired' }),
    allowed_actions: ['change_date', 'request_person'],
  });
}

/** Row 9: the pro withdrew, so the original date stands. */
export function withdrawn(): Visit {
  return visit({ proposal: proposal({ status: 'withdrawn' }) });
}

/** A 409 as section 7 sends it: the title to show and the visit as it is now. */
export function conflict(code: string, title: string, now: Visit) {
  return {
    status: 409,
    headers: { 'content-type': 'application/problem+json' },
    body: { type: 'about:blank', title, status: 409, code, visit: now },
  };
}

/** Row 1 with the move open ("Moving a visit", added in #15). */
export function movable(overrides: Partial<Visit> = {}): Visit {
  return visit({ allowed_actions: ['change_date', 'request_person'], ...overrides });
}

export const pastCutoff =
  'Changes closed on Tuesday, January 12 at 10:00 am, two days before the visit. A person can still help.';

/** Row 2: past the cutoff, so the date can no longer change here. */
export function closedForChanges(overrides: Partial<Visit> = {}): Visit {
  return visit({
    allowed_actions: ['request_person'],
    blocked_actions: [{ action: 'change_date', code: 'past_cutoff', label: pastCutoff }],
    ...overrides,
  });
}

/** Dana's open days, as `GET /visits/v1/move-options` sends them, sorted by date. */
export function openDays(): MoveOption[] {
  const day = (id: string, n: string, weekday: string, label: string): MoveOption => ({
    id,
    date: `2027-01-${n}`,
    label,
    parts: { weekday, day: n, month: 'January' },
    inside_window: false,
  });
  return [
    day('pd_16', '16', 'Sat', 'Saturday, January 16'),
    day('pd_18', '18', 'Mon', 'Monday, January 18'),
    day('pd_19', '19', 'Tue', 'Tuesday, January 19'),
  ];
}

/** What `POST /visits/v1/move` answers: moved by the customer to Saturday, January 16, with no reason. */
export function movedFromPicker(role: Role = 'customer'): Visit {
  return visit(
    {
      scheduled_date: { date: '2027-01-16', label: 'Saturday, January 16' },
      window: { start: '2027-01-16', end: '2027-01-16', label: 'Jan 16' },
      last_move: {
        from: { date: '2027-01-14', label: 'Thursday, January 14' },
        to: { date: '2027-01-16', label: 'Saturday, January 16' },
        by: 'customer',
        reason: null,
        note: null,
        inside_window: false,
        picked_offer: false,
        at: '2027-01-10T18:00:00Z',
      },
      allowed_actions: role === 'customer' ? ['change_date', 'request_person'] : [],
    },
    role,
  );
}

/** Row 1 with the assistant on ("The assistant", added in #16). */
export function withAssistant(overrides: Partial<Visit> = {}): Visit {
  return visit({
    allowed_actions: ['change_date', 'message_assistant', 'request_person'],
    ...overrides,
  });
}

/** A draft as section 7 sends it: Thursday, January 14 to Saturday, January 16, with Dana. */
export function changeDraft(overrides: Partial<ChangeDraft> = {}): ChangeDraft {
  return {
    id: 'd1',
    status: 'pending',
    from: {
      date: '2027-01-14',
      label: 'Thursday, January 14',
      parts: { weekday: 'Thu', day: '14', month: 'January' },
    },
    to: {
      date: '2027-01-16',
      label: 'Saturday, January 16',
      parts: { weekday: 'Sat', day: '16', month: 'January' },
    },
    pro: { name: 'Dana R.', first_name: 'Dana' },
    line: 'Nothing has changed yet.',
    confirm_label: 'Move to Saturday',
    expires_at: '2027-01-11T15:15:00Z',
    ...overrides,
  };
}

export function chatMessage(
  id: number,
  role: AssistantMessage['role'],
  body: string,
): AssistantMessage {
  return { id, role, body, created_at: `2027-01-11T15:0${id}:00Z` };
}

/** What `GET /visits/v1/assistant/messages` answers: nothing written yet, unless overridden. */
export function conversation(overrides: Partial<Conversation> = {}): Conversation {
  return { messages: [], draft: null, handed_off: false, ...overrides };
}

/** Row 1 for Dana, with both of the pro's ways to change the date open (#17). */
export function proVisit(overrides: Partial<Visit> = {}): Visit {
  return visit({ allowed_actions: ['move_inside_window', 'propose_dates'], ...overrides }, 'pro');
}

/** `meta.offer` of the pro's move-options: how many days one offer holds, and the API's sentence. */
export function offerLimit(): OfferLimit {
  return { max: 3, hint: 'Offer up to three. Morgan picks one.' };
}

/** The fixed reasons, as `meta.reasons` of the pro's move-options sends them. */
export function reasons(): RescheduleReason[] {
  return [
    { code: 'weather', label: 'Bad weather', note_required: false },
    { code: 'equipment', label: 'Equipment problem', note_required: false },
    { code: 'health', label: 'Health', note_required: false },
    { code: 'running_behind', label: 'Running behind', note_required: false },
    { code: 'no_access', label: 'Can’t get in', note_required: false },
    { code: 'other', label: 'Other', note_required: true },
  ];
}

/** Dana's days with room: Friday inside Morgan's window (Jan 14 to 15), then two outside it. */
export function proDays(): MoveOption[] {
  const day = (n: string, weekday: string, label: string, inside: boolean): MoveOption => ({
    id: `pd_${n}`,
    date: `2027-01-${n}`,
    label,
    parts: { weekday, day: n, month: 'January' },
    inside_window: inside,
  });
  return [
    day('15', 'Fri', 'Friday, January 15', true),
    day('16', 'Sat', 'Saturday, January 16', false),
    day('18', 'Mon', 'Monday, January 18', false),
  ];
}

/** Row 3: Dana moved it inside the window to Friday, January 15, for the weather. */
export function movedByPro(role: Role = 'customer', overrides: Partial<Visit> = {}): Visit {
  return visit(
    {
      scheduled_date: { date: '2027-01-15', label: 'Friday, January 15' },
      last_move: {
        from: { date: '2027-01-14', label: 'Thursday, January 14' },
        to: { date: '2027-01-15', label: 'Friday, January 15' },
        by: 'pro',
        reason: { code: 'weather', label: 'Bad weather' },
        note: 'Heavy rain all Thursday.',
        inside_window: true,
        picked_offer: false,
        at: '2027-01-11T18:00:00Z',
      },
      allowed_actions:
        role === 'customer' ? ['change_date', 'request_person'] : ['move_inside_window'],
      ...overrides,
    },
    role,
  );
}

/** Dana's offer as the pro reads it: the same proposal, in the pro's words (#17). */
export function proProposal(overrides: Partial<Proposal> = {}): Proposal {
  return proposal({
    title: 'Dates sent. Thursday, January 14 is still yours.',
    expires_label: 'Morgan has until Tuesday, January 12, 3:00 pm.',
    no_answer_label: 'With no answer, this visit goes to another pro.',
    decline_label: 'If Morgan asks for another pro, this visit leaves your list.',
    withdraw_label: 'I can make Thursday, January 14 after all',
    ...overrides,
  });
}

/** Row 5 for the pro: Dana's dates wait for Morgan, and Dana can take them back. */
export function datesSent(overrides: Partial<Visit> = {}): Visit {
  const open = 'Your dates are waiting for Morgan';
  return proVisit({
    proposal: proProposal(),
    notice: { code: 'answer_needed', label: 'Waiting for Morgan' },
    allowed_actions: ['withdraw_proposal'],
    blocked_actions: [
      { action: 'move_inside_window', code: 'proposal_open', label: open },
      { action: 'propose_dates', code: 'proposal_open', label: open },
    ],
    ...overrides,
  });
}

/** Dana's offer once it closed, as the pro reads it: no way back, and a title in the past. */
export function closedProProposal(status: Proposal['status']): Proposal {
  return proProposal({
    status,
    title: 'You offered other days for Thursday, January 14',
    withdraw_label: null,
  });
}

/** Row 6 for the pro: Morgan picked Saturday, January 16 from Dana's dates. */
export function pickedForPro(): Visit {
  const picked = movedByCustomer();
  return visit(
    {
      scheduled_date: picked.scheduled_date,
      window: picked.window,
      last_move: picked.last_move,
      proposal: closedProProposal('accepted'),
      // The accept leaves a window of the picked day alone, so only an offer can move it (#17).
      allowed_actions: ['propose_dates'],
    },
    'pro',
  );
}

/** A pending offer past its deadline, waiting for #18 to close it: the pro reads it closed. */
export function lateOffer(): Visit {
  return proVisit({ proposal: closedProProposal('pending'), allowed_actions: [] });
}

const keptForProLabel = 'You kept Thursday, January 14. The dates you offered are closed.';

/** Row 9: Dana took the dates back, so Thursday, January 14 stands. Each side reads its own words. */
export function keptDate(role: Role = 'customer'): Visit {
  return visit(
    {
      proposal: role === 'pro' ? closedProProposal('withdrawn') : proposal({ status: 'withdrawn' }),
      notice: {
        code: 'pro_kept_date',
        label:
          role === 'pro'
            ? keptForProLabel
            : 'Dana can make it after all. Thursday, January 14 stands.',
      },
      allowed_actions:
        role === 'pro'
          ? ['move_inside_window', 'propose_dates']
          : ['change_date', 'request_person'],
    },
    role,
  );
}

export const limitLabel =
  'You’ve offered dates twice for this visit. You can still move it inside Morgan’s window.';

/**
 * Row 11 as the seed has it: the second offer was taken back, so the date stands and only the move
 * inside the window is left.
 */
export function twoOffersUsed(): Visit {
  return proVisit({
    proposal: closedProProposal('withdrawn'),
    notice: { code: 'pro_kept_date', label: keptForProLabel },
    allowed_actions: ['move_inside_window'],
    blocked_actions: [
      { action: 'propose_dates', code: 'proposal_limit_reached', label: limitLabel },
    ],
  });
}

export const oneDayLimitLabel = 'You’ve offered dates twice for this visit.';

/** Row 11 in a window of one day: no move inside it either, so the API allows nothing. */
export function twoOffersUsedOneDay(): Visit {
  return proVisit({
    window: { start: '2027-01-14', end: '2027-01-14', label: 'Jan 14' },
    proposal: closedProProposal('withdrawn'),
    notice: { code: 'pro_kept_date', label: keptForProLabel },
    allowed_actions: [],
    blocked_actions: [
      { action: 'propose_dates', code: 'proposal_limit_reached', label: oneDayLimitLabel },
    ],
  });
}

/** A notice as `GET /notifications` sends it. */
export function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 'n1',
    code: 'moved_by_pro',
    title: 'Dana moved your visit to Friday, January 15',
    body: 'It’s still inside your window. Bad weather.',
    visit_id: 'v1',
    created_at: '2027-01-11T18:00:00Z',
    ...overrides,
  };
}

/** #18's stored notices, in the API's words for Thursday, January 14 and Dana's two dates. */
export const deadlineNotices = {
  /** To Morgan, halfway to the deadline. */
  answerReminder: (): Notification =>
    notification({
      id: 'n2',
      code: 'answer_reminder',
      title: 'Dana is waiting for your answer',
      body: 'Pick Saturday, January 16 or Monday, January 18 by Tuesday, January 12, 3:00 pm.',
    }),
  /** To Morgan, once the deadline passed. */
  timeRanOut: (): Notification =>
    notification({
      id: 'n3',
      code: 'time_ran_out',
      title: 'Time to answer ran out',
      body: 'Thursday, January 14 stays booked. We’re looking for another pro.',
    }),
  /** To Dana, once the deadline passed: the visit left her list, so opening it answers 404. */
  noAnswer: (): Notification =>
    notification({
      id: 'n4',
      code: 'no_answer',
      title: 'No answer from Morgan in time',
      body: 'Thursday, January 14’s visit left your list, and the day is free again.',
    }),
  /** To Morgan, once Kai took the visit. */
  proAssigned: (): Notification =>
    notification({
      id: 'n5',
      code: 'pro_assigned',
      title: 'Kai took your visit',
      body: 'Thursday, January 14 stays the same.',
    }),
};
