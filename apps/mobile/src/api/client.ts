import { randomUUID } from 'expo-crypto';

import { ApiError } from '@/api/errors';
import type {
  AssistantReply,
  ChangeDraft,
  Conversation,
  MoveOption,
  Notification,
  Page,
  Problem,
  ProposeDatesBody,
  RescheduleOptions,
  OfferLimit,
  RescheduleReason,
  RescheduleWhy,
  Session,
  Visit,
} from '@/api/types';
import { brand } from '@/brand';
import { clearSession, forgetInTab, getSession, setSession } from '@/session';

export { ApiError, isNetworkError } from '@/api/errors';

const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

/** One per tap. Retries of that tap send the same key, so the API returns the saved response. */
export function newIdempotencyKey() {
  return randomUUID();
}

type Options = { body?: unknown; idempotencyKey?: string };

async function request<T>(method: string, path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getSession()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (!response.ok) {
    const problem: Problem = await response.json().catch(() => ({}));
    if (response.status === 401) clearSession();
    const retryAfter = Number(response.headers.get('retry-after'));
    throw new ApiError(
      response.status,
      problem.code ?? 'unknown',
      problem.title ?? '',
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
      problem.visit ?? null,
      problem.errors ?? null,
    );
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  async signIn(email: string): Promise<Session> {
    const { data } = await request<{ data: Session }>('POST', '/auth/token', {
      body: { email, brand: brand.id },
    });
    const session = { token: data.token, user: data.user };
    setSession(session);
    return session;
  },

  async signOut(): Promise<void> {
    forgetInTab();
    try {
      await request<void>('DELETE', '/auth/token');
    } finally {
      clearSession();
    }
  },

  listVisits(cursor?: string): Promise<Page<Visit>> {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return request<Page<Visit>>('GET', `/visits${query}`);
  },

  async getVisit(id: string): Promise<Visit> {
    const { data } = await request<{ data: Visit }>('GET', `/visits/${encodeURIComponent(id)}`);
    return data;
  },

  /** Picks one of the proposal's dates. The answer is the moved visit. */
  async acceptProposal(
    proposalId: string,
    optionId: string,
    idempotencyKey: string,
  ): Promise<Visit> {
    const { data } = await request<{ data: Visit }>(
      'POST',
      `/proposals/${encodeURIComponent(proposalId)}/accept`,
      { body: { option_id: optionId }, idempotencyKey },
    );
    return data;
  },

  /** Asks for another pro. The answer is the visit, now looking for a pro. */
  async declineProposal(proposalId: string, idempotencyKey: string): Promise<Visit> {
    const { data } = await request<{ data: Visit }>(
      'POST',
      `/proposals/${encodeURIComponent(proposalId)}/decline`,
      { idempotencyKey },
    );
    return data;
  },

  /** The days this visit can move to now, sorted by date. It can be empty. */
  async moveOptions(id: string): Promise<MoveOption[]> {
    const { data } = await request<{ data: MoveOption[] }>(
      'GET',
      `/visits/${encodeURIComponent(id)}/move-options`,
    );
    return data;
  },

  /**
   * The pro's days with room and the reasons to pick from (#17). Days outside the customer's window
   * come only while offering dates is allowed.
   */
  async rescheduleOptions(id: string): Promise<RescheduleOptions> {
    const { data, meta } = await request<{
      data: MoveOption[];
      meta: { reasons: RescheduleReason[]; offer: OfferLimit };
    }>('GET', `/visits/${encodeURIComponent(id)}/move-options`);
    return { options: data, reasons: meta.reasons, offer: meta.offer };
  },

  /**
   * Moves the visit to one of its move options. The answer is the moved visit. The pro sends why
   * (#17); the customer sends nothing more.
   */
  async moveVisit(
    id: string,
    optionId: string,
    idempotencyKey: string,
    why?: RescheduleWhy,
  ): Promise<Visit> {
    const { data } = await request<{ data: Visit }>(
      'POST',
      `/visits/${encodeURIComponent(id)}/move`,
      { body: { option_id: optionId, ...why }, idempotencyKey },
    );
    return data;
  },

  /** The pro offers days outside the window. The answer is the visit with its new proposal. */
  async proposeDates(id: string, body: ProposeDatesBody, idempotencyKey: string): Promise<Visit> {
    const { data } = await request<{ data: Visit }>(
      'POST',
      `/visits/${encodeURIComponent(id)}/proposals`,
      { body, idempotencyKey },
    );
    return data;
  },

  /** The pro takes their offer back and keeps the date. The answer is the visit. */
  async withdrawProposal(proposalId: string, idempotencyKey: string): Promise<Visit> {
    const { data } = await request<{ data: Visit }>(
      'POST',
      `/proposals/${encodeURIComponent(proposalId)}/withdraw`,
      { idempotencyKey },
    );
    return data;
  },

  /** The signed-in person's notices, newest first. */
  listNotifications(cursor?: string): Promise<Page<Notification>> {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return request<Page<Notification>>('GET', `/notifications${query}`);
  },

  /** The visit's chat: the last messages, the draft still waiting, and whether a person has it. */
  async assistantMessages(id: string): Promise<Conversation> {
    const { data } = await request<{ data: Conversation }>(
      'GET',
      `/visits/${encodeURIComponent(id)}/assistant/messages`,
    );
    return data;
  },

  /**
   * Writes to the assistant. No Idempotency-Key: a message never changes the visit, and sent twice
   * it at most replaces the draft (design, section 7).
   */
  async sendAssistantMessage(id: string, body: string): Promise<AssistantReply> {
    const { data } = await request<{ data: AssistantReply }>(
      'POST',
      `/visits/${encodeURIComponent(id)}/assistant/messages`,
      { body: { body } },
    );
    return data;
  },

  /** The customer's tap on the draft. The answer is the moved visit. */
  async confirmDraft(draftId: string, idempotencyKey: string): Promise<Visit> {
    const { data } = await request<{ data: Visit }>(
      'POST',
      `/change-drafts/${encodeURIComponent(draftId)}/confirm`,
      { idempotencyKey },
    );
    return data;
  },

  /** "Not this". The answer is the draft, now discarded. */
  async discardDraft(draftId: string, idempotencyKey: string): Promise<ChangeDraft> {
    const { data } = await request<{ data: ChangeDraft }>(
      'POST',
      `/change-drafts/${encodeURIComponent(draftId)}/discard`,
      { idempotencyKey },
    );
    return data;
  },

  async requestPerson(id: string, idempotencyKey: string): Promise<void> {
    await request<unknown>('POST', `/visits/${encodeURIComponent(id)}/handoff`, {
      body: { reason: 'asked_for_person' },
      idempotencyKey,
    });
  },
};
