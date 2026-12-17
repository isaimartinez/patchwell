// The shapes of docs/system-design.md, section 7. The app reads them and holds no rules of its own.

export type Role = 'customer' | 'pro';

export type User = { id: number | string; name: string; role: Role; brand: string };

export type Session = { token: string; user: User };

export type VisitStatus = 'scheduled' | 'needs_pro' | 'completed' | 'cancelled';

/** Why the visit is past or final. The label is written by the server for the person reading it. */
export type Notice = { code: 'date_passed' | 'completed' | 'cancelled'; label: string };

export type BlockedAction = { action: string; code: string; label: string };

export type Visit = {
  id: string | number;
  status: VisitStatus;
  /** The status in words, written by the server. */
  status_label: string;
  service: string;
  scheduled_date: { date: string; label: string };
  window: { start: string; end: string; label: string };
  /** Customer view. */
  pro?: { name: string } | null;
  /** Pro view. */
  customer?: { name: string };
  notice: Notice | null;
  last_move: null;
  proposal: null;
  allowed_actions: string[];
  blocked_actions: BlockedAction[];
};

export type Page<T> = { data: T[]; meta: { next_cursor: string | null } };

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
