import { StyleSheet, Text, View } from 'react-native';

import type { Proposal, Role, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { Enter } from '@/components/enter';
import { Icon } from '@/components/icon';
import { MovedDate, RowLight } from '@/components/moved-date';
import { PressableScale } from '@/components/pressable-card';
import { Tag, type Tone } from '@/components/screen-state';
import { colors, elevation, radius, size, space, type } from '@/theme/tokens';

const noticeTone: Record<NonNullable<Visit['notice']>['code'], Tone> = {
  date_passed: 'bad',
  completed: 'ok',
  cancelled: 'off',
  answer_needed: 'wait',
  looking_for_pro: 'wait',
  pro_kept_date: 'ok',
  pro_assigned: 'ok',
};

/** Notices written as a full sentence. They sit under the status tag instead of replacing it. */
const sentenceNotices: ReadonlySet<string> = new Set([
  'looking_for_pro',
  'pro_kept_date',
  'pro_assigned',
]);

/** Sentences about a visit that keeps its date and has a pro, so its window still holds. */
const keptNotices: ReadonlySet<string> = new Set(['pro_kept_date', 'pro_assigned']);

/**
 * The customer's window is worth showing: no notice, or one that keeps the date with a pro (rows 9
 * and 10). A past, final or unassigned visit has no window to keep.
 */
export function windowHolds(visit: Visit): boolean {
  return !visit.notice || keptNotices.has(visit.notice.code);
}

/** The API lets the customer pick one of the pro's dates: the visit waits for them. */
export const needsAnswer = (visit: Visit) => visit.allowed_actions.includes('accept_proposal');

/** The notice to show as a sentence under the tag, if the API sent one. */
export function noticeSentence(visit: Visit): string | null {
  return visit.notice && sentenceNotices.has(visit.notice.code) ? visit.notice.label : null;
}

/** Only the colour comes from the status; the words come from the API. */
const statusTone: Record<Visit['status'], Tone> = {
  scheduled: 'ok',
  needs_pro: 'wait',
  completed: 'ok',
  cancelled: 'off',
};

/** A short notice the API wrote wins; otherwise the API's status label. */
export function tagOf(visit: Visit): { tone: Tone; label: string } {
  if (visit.notice && !noticeSentence(visit)) {
    return { tone: noticeTone[visit.notice.code], label: visit.notice.label };
  }
  return { tone: statusTone[visit.status], label: visit.status_label };
}

/**
 * The tag of a visit's row (#71). A confirmed visit that moved says from where, so the list tells
 * it apart from one nobody touched. Its own screen draws both dates, and keeps the status. When it
 * `justMoved` on this list, the words fade in with the new date.
 */
function RowTag({ visit, justMoved }: { visit: Visit; justMoved: boolean }) {
  const plain = visit.status === 'scheduled' && (!visit.notice || noticeSentence(visit) !== null);
  const from = plain ? visit.last_move?.from_label : undefined;
  if (!from) return <VisitTag visit={visit} />;
  return (
    <Enter kind="status" still={!justMoved} key={from} testID="moved-tag" style={styles.moved}>
      <Tag tone={statusTone[visit.status]} label={headingDate(from)} />
    </Enter>
  );
}

/**
 * The visit's tag. With `fade`, it is a status that changed on screen: each new label fades in
 * ("status" in docs/design/identity.md); without it, the tag is drawn still.
 */
export function VisitTag({ visit, fade }: { visit: Visit; fade?: boolean }) {
  const { tone, label } = tagOf(visit);
  if (fade === undefined) return <Tag tone={tone} label={label} />;
  return (
    <Enter kind="status" still={!fade} key={label} testID="visit-tag" style={styles.tag}>
      <Tag tone={tone} label={label} />
    </Enter>
  );
}

/** Who else is on the visit, as the API named them. */
export function otherPerson(visit: Visit, role: Role) {
  if (role === 'pro') return visit.customer ? `For ${visit.customer.name}` : '';
  return visit.pro ? `With ${visit.pro.name}` : 'Pro not assigned yet';
}

// Display only: the tile writes the API's ISO date as its weekday and day. The API's label stays
// in the row, in words. Read in UTC, so the day is the one the API sent. A fixed list rather than
// Intl, so no engine's date support can change it.
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** The pieces of a date tile, from an ISO date such as `2027-01-14`: Thu, 14 and January. */
export function tileOf(iso: string) {
  const day = new Date(`${iso}T00:00:00Z`);
  return {
    weekday: weekdays[day.getUTCDay()],
    day: String(day.getUTCDate()),
    month: months[day.getUTCMonth()],
  };
}

/**
 * The API's date label, for a heading or a narrow line: the day number keeps to its month with a
 * no-break space, so "Tuesday, December 22" wraps after the weekday and never strands the "22".
 */
export function headingDate(label: string) {
  return label.replace(/ (\d+\.?)$/, '\u00A0$1');
}

/**
 * The date as a tile: a quiet mono weekday over a large, tight day number (screens.html). With `was`,
 * the visit just moved from that day, and the tile plays the change.
 */
function DateTile({ iso, was, current }: { iso: string; was?: string; current: boolean }) {
  const { weekday, day } = tileOf(iso);
  return (
    <View testID="date-tile" style={[styles.tile, current && styles.currentTile]} aria-hidden>
      {was ? (
        <MovedDate key={`${was} ${iso}`} was={tileOf(was)} now={tileOf(iso)} current={current} />
      ) : (
        <>
          <Text style={[styles.mono, current && styles.onCurrent]}>{weekday}</Text>
          <Text style={[styles.day, current && styles.onCurrent]}>{day}</Text>
        </>
      )}
    </View>
  );
}

export function VisitRow({
  visit,
  role,
  onPress,
  current = false,
  was,
}: {
  visit: Visit;
  role: Role;
  /** It is the visit open beside the list (#71). */
  current?: boolean;
  /** Its date just changed: the ISO date this list showed before (`useDateMoves`). */
  was?: string;
  onPress: () => void;
}) {
  return (
    <PressableScale
      testID="visit-row"
      aria-current={current ? 'page' : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${visit.service}, ${visit.scheduled_date.label}`}
      onPress={onPress}
      style={(pressed) => [styles.row, pressed && styles.pressed]}
    >
      {was ? <RowLight key={`${was} ${visit.scheduled_date.date}`} /> : null}
      <DateTile iso={visit.scheduled_date.date} was={was} current={current} />
      <View style={styles.text}>
        <Text style={styles.service}>{visit.service}</Text>
        <Text style={styles.who}>{headingDate(visit.scheduled_date.label)}</Text>
        <Text style={styles.who}>{otherPerson(visit, role)}</Text>
        <RowTag visit={visit} justMoved={was !== undefined} />
      </View>
      <Icon name="chevron-right" color={colors.primary} />
    </PressableScale>
  );
}

/**
 * A visit the customer has to answer, first on the phone's list (#71): what happened and until when,
 * in the API's words, over the button that opens it. The top of the card opens it too, like a row.
 */
export function AnswerCard({
  visit,
  proposal,
  onOpen,
}: {
  visit: Visit;
  proposal: Proposal;
  onOpen: () => void;
}) {
  return (
    <View testID="answer-card" style={styles.card}>
      <PressableScale
        testID="visit-row"
        accessibilityRole="button"
        accessibilityLabel={`${visit.service}, ${visit.scheduled_date.label}. ${proposal.title}`}
        onPress={onOpen}
        style={(pressed) => [styles.top, pressed && styles.pressed]}
      >
        <DateTile iso={visit.scheduled_date.date} current={false} />
        <View style={styles.text}>
          <Text style={styles.service}>{headingDate(proposal.title)}</Text>
          <Text style={styles.who}>{visit.service}</Text>
          <VisitTag visit={visit} />
        </View>
      </PressableScale>
      <Text style={styles.who}>{proposal.expires_label}</Text>
      <Button label="Choose a date" variant="main" onPress={onOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    boxShadow: elevation.card,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg, borderRadius: radius.md },
  // A solid card: no outline, set apart by tone and the card shadow (identity.md).
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    padding: space.md,
    paddingRight: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    boxShadow: elevation.card,
  },
  // The open visit is told apart by its tile, since cards have no outline.
  currentTile: { backgroundColor: colors.primary },
  onCurrent: { color: colors.onPrimary },
  pressed: { backgroundColor: colors.primarySoft },
  tile: {
    width: size.dateTile,
    alignSelf: 'stretch',
    minHeight: size.dateTile + space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  mono: { ...type.monoLabel, color: colors.textMuted },
  day: { ...type.dateTile, color: colors.text },
  // The fade wraps the tag, and keeps it as wide as its label.
  tag: { alignSelf: 'flex-start' },
  // One line on a narrow phone: it may run under the chevron, which is level with the lines above.
  moved: { marginRight: -(size.icon + space.lg) },
  text: { flex: 1, gap: space.xs },
  service: { ...type.bodyStrong, color: colors.text },
  who: { ...type.small, color: colors.textMuted },
});
