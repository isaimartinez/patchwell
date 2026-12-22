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
  code:
    | 'date_passed'
    | 'completed'
    | 'cancelled'
    | 'answer_needed'
    /** Rows 7 and 8: the customer asked for another pro, or time to answer ran out (#18). */
    | 'looking_for_pro'
    /** Row 9: the pro withdrew the dates they offered and kept the date (#17). */
    | 'pro_kept_date'
    /** Row 10, to the customer: another pro took the visit on the same date (#18). */
    | 'pro_assigned';
  label: string;
};

/**
 * What a visit can do now, in `allowed_actions` and `blocked_actions`. The pro's three are #17's:
 * move inside the customer's window, offer other dates, and take the offer back.
 */
export type VisitActionName =
  | 'change_date'
  | 'accept_proposal'
  | 'decline_proposal'
  | 'message_assistant'
  | 'request_person'
  | 'move_inside_window'
  | 'propose_dates'
  | 'withdraw_proposal';

/** A date as the API sends it: the day, and the words to show for it. */
export type DateLabel = { date: string; label: string };

export type Reason = { code: string; label: string };

/**
 * Why the pro can't make it: one of the fixed list, sent in `meta.reasons` of the pro's
 * move-options with the words to show. The app types none of the labels, and the API says which
 * reasons need a note.
 */
export type RescheduleReason = Reason & { note_required: boolean };

/** The days a pro can move to or offer, and the reasons to pick from (#17). */
/** How many days one offer holds, and the sentence that says so, from the setting the API checks. */
export type OfferLimit = { max: number; hint: string };

export type RescheduleOptions = {
  options: MoveOption[];
  reasons: RescheduleReason[];
  offer: OfferLimit;
};

/** What the pro says with a move or an offer. A note is required only when the API says so. */
export type RescheduleWhy = { reason: string; note: string | null };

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
  /**
   * The pro's "I can make … after all" (#17); null for the customer. Only the button's words: the
   * button shows while `withdraw_proposal` is allowed, whatever this holds.
   */
  withdraw_label: string | null;
  options: ProposalOption[];
};

/** The visit's last move, with who made it and why. */
export type LastMove = {
  from: DateLabel;
  /** "Moved from Sun 27", for the visit's row (#71). An API from before it sends none. */
  from_label?: string;
  to: DateLabel;
  by: 'customer' | 'pro';
  reason: Reason | null;
  note: string | null;
  /** The new date is inside the customer's window, as the server computed it (#17). */
  inside_window: boolean;
  /**
   * True only when the customer picked one of the pro's dates (#17). A later move of their own reads
   * false while the accepted proposal is still the latest.
   */
  picked_offer: boolean;
  at: string;
};

export type BlockedAction = { action: string; code: string; label: string };

/**
 * A stored notice for the signed-in person (#17, #18). Title and body are the server's words, and
 * the app draws every code the same way.
 */
export type Notification = {
  id: string;
  code:
    | 'dates_offered'
    | 'moved_by_pro'
    | 'pro_kept_date'
    | 'customer_picked'
    | 'customer_declined'
    /** To the customer, halfway to the deadline (#18). */
    | 'answer_reminder'
    /** To the customer, once the deadline passed (#18). */
    | 'time_ran_out'
    /** To the pro, once the deadline passed and the visit left their list (#18). */
    | 'no_answer'
    /** To the customer, once another pro took the visit (#18). */
    | 'pro_assigned';
  title: string;
  body: string;
  /**
   * Always sent, even when the visit is no longer the reader's (a pro who left it): opening it then
   * answers 404, so a notice is read where it is, not followed.
   */
  visit_id: string;
  created_at: string;
};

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

export type OfferedDays = { reply: string; options: ProposalOption[] };

/** `POST /visits/{visit}/assistant/messages`: the reply, the pending draft and the handoff. */
export type AssistantReply = {
  reply: string;
  draft: ChangeDraft | null;
  handed_off: boolean;
  /**
   * The days the reply offers, in date order, with the reply without the sentence that only lists
   * them (#71). Null when it offers none; missing while the API has it switched off.
   */
  offered_days?: OfferedDays | null;
};

/** `POST /visits/{visit}/proposals`: one to three days outside the window, with the reason (#17). */
export type ProposeDatesBody = RescheduleWhy & { option_ids: string[] };

/** A 422's messages by field, as Laravel writes them: `{ "note": ["…"] }`. */
export type FieldErrors = Partial<Record<string, string[]>>;

/** application/problem+json */
export type Problem = {
  type?: string;
  title?: string;
  status?: number;
  code?: string;
  errors?: FieldErrors;
  /** A 409 includes the visit as it is now. */
  visit?: Visit;
};
