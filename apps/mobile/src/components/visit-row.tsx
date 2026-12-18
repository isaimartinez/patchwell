import { StyleSheet, Text, View } from 'react-native';

import type { Role, Visit } from '@/api/types';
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
};

/** Notices written as a full sentence. They sit under the status tag instead of replacing it. */
const sentenceNotices: ReadonlySet<string> = new Set(['looking_for_pro', 'pro_kept_date']);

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
export function VisitTag({ visit }: { visit: Visit }) {
  if (visit.notice && !noticeSentence(visit)) {
    return <Tag tone={noticeTone[visit.notice.code]} label={visit.notice.label} />;
  }
  return <Tag tone={statusTone[visit.status]} label={visit.status_label} />;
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
  text: { flex: 1, gap: space.xs },
  date: { ...type.heading, color: colors.text },
  service: { ...type.bodyStrong, color: colors.text },
  who: { ...type.small, color: colors.textMuted },
  chevron: { ...type.heading, color: colors.primary },
});
