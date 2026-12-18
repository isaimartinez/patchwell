// The shapes of docs/system-design.md, section 7. The app reads them and holds no rules of its own.

export type Role = 'customer' | 'pro';

export type User = { id: number | string; name: string; role: Role; brand: string };

export type Session = { token: string; user: User };

export type VisitStatus = 'scheduled' | 'needs_pro' | 'completed' | 'cancelled';

/**
 * Why the visit is past or final, or waits for an answer. The label is written by the server for
 * the person reading it.
 */
export type Notice = {
  code: 'date_passed' | 'completed' | 'cancelled' | 'answer_needed' | 'looking_for_pro';
  label: string;
};

/** A date as the API sends it: the day, and the words to show for it. */
export type DateLabel = { date: string; label: string };

export type Reason = { code: string; label: string };

export type ProposalStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'withdrawn';

/** A day offered in a proposal. The id is opaque: the app sends it back and never builds a date. */
export type ProposalOption = {
  id: string;
  date: string;
  label: string;
  /** The pieces of the label for a date chip, written by the server: "Sat", "16", "January". */
  parts: { weekday: string; day: string; month: string };
};

/**
 * A day the visit can move to now ("Moving a visit", added in #15). With a proposal open, these are
 * its dates. The id is opaque and goes back to `move` as it came.
 */
export type MoveOption = ProposalOption & {
  /** The day is inside the visit's current window. */
  inside_window: boolean;
};

/** Someone on the visit. The first name comes from the API, so the app never splits a name. */
export type Person = { name: string; first_name: string };

/** The visit's latest proposal ("The proposal in a visit", added in #13). Every label is the server's. */
export type Proposal = {
  id: string;
  status: ProposalStatus;
  title: string;
  reason: Reason;
  note: string | null;
  expires_at: string;
  expires_label: string;
  no_answer_label: string;
  decline_label: string;
  options: ProposalOption[];
};

/** The visit's last move, with who made it and why. */
export type LastMove = {
  from: DateLabel;
  to: DateLabel;
  by: 'customer' | 'pro';
  reason: Reason | null;
  note: string | null;
  at: string;
};

export type BlockedAction = { action: string; code: string; label: string };

export type Visit = {
  id: string | number;
  status: VisitStatus;
  /** The status in words, written by the server. */
  status_label: string;
  service: string;
  scheduled_date: DateLabel;
  window: { start: string; end: string; label: string };
  /** Customer view. */
  pro?: Person | null;
  /** Pro view. */
  customer?: Person;
  notice: Notice | null;
  last_move: LastMove | null;
  proposal: Proposal | null;
  allowed_actions: string[];
  blocked_actions: BlockedAction[];
};

export type Page<T> = { data: T[]; meta: { next_cursor: string | null } };

/** A date of a draft: the day, its words, and the pieces for a date tile. */
export type DraftDate = DateLabel & { parts: ProposalOption['parts'] };

export type DraftStatus = 'pending' | 'confirmed' | 'discarded' | 'expired';

/**
 * A change the assistant prepared ("The assistant", added in #16). Nothing has moved: only the
 * customer's confirm moves the visit. `line` and `confirm_label` are the server's words.
 */
export type ChangeDraft = {
  id: string;
  status: DraftStatus;
  /** The visit's date as it is now. */
  from: DraftDate;
  to: DraftDate;
  pro: Person;
  line: string;
  confirm_label: string;
  expires_at: string;
};

export type AssistantMessage = {
  id: string | number;
  role: 'customer' | 'assistant';
  body: string;
  created_at: string;
};

/** `GET /visits/{visit}/assistant/messages`: the last messages, oldest first. */
export type Conversation = {
  messages: AssistantMessage[];
  /** The pending draft still in time, or null. */
  draft: ChangeDraft | null;
  /** Anyone asked for a person on this visit, from the button or the assistant. */
  handed_off: boolean;
};

/** `POST /visits/{visit}/assistant/messages`: the reply, the pending draft and the handoff. */
export type AssistantReply = {
  reply: string;
  draft: ChangeDraft | null;
  handed_off: boolean;
};

/** application/problem+json */
export type Problem = {
  type?: string;
  title?: string;
  status?: number;
  code?: string;
  errors?: Record<string, string[]>;
  /** A 409 includes the visit as it is now. */
  visit?: Visit;
};
