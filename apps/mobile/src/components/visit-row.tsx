import { StyleSheet, Text, View } from 'react-native';

import type { Role, Visit } from '@/api/types';
import { Enter } from '@/components/enter';
import { PressableScale } from '@/components/pressable-card';
import { Tag, type Tone } from '@/components/screen-state';
import { border, colors, radius, space, type } from '@/theme/tokens';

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

export function VisitRow({
  visit,
  role,
  onPress,
}: {
  visit: Visit;
  role: Role;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${visit.service}, ${visit.scheduled_date.label}`}
      onPress={onPress}
      style={(pressed) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.text}>
        <Text style={styles.date}>{visit.scheduled_date.label}</Text>
        <Text style={styles.service}>{visit.service}</Text>
        <Text style={styles.who}>{otherPerson(visit, role)}</Text>
        <VisitTag visit={visit} />
      </View>
      <Text style={styles.chevron} aria-hidden>
        ›
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderWidth: border.control,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.primarySoft },
  // The fade wraps the tag, and keeps it as wide as its label.
  tag: { alignSelf: 'flex-start' },
  text: { flex: 1, gap: space.xs },
  date: { ...type.heading, color: colors.text },
  service: { ...type.bodyStrong, color: colors.text },
  who: { ...type.small, color: colors.textMuted },
  chevron: { ...type.heading, color: colors.primary },
});
