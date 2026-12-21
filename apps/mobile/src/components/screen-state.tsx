import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/action-button';
import { Enter } from '@/components/enter';
import { Icon, type IconName } from '@/components/icon';
import { colors, elevation, radius, space, type } from '@/theme/tokens';

export type Tone = 'ok' | 'wait' | 'bad' | 'off';

// Status is never color alone: each tone has an icon and a word (#64).
const mark: Record<Tone, IconName | null> = {
  ok: 'check',
  wait: 'clock',
  bad: 'alert',
  off: null,
};

const tones = {
  ok: { color: colors.success, backgroundColor: colors.successSoft },
  wait: { color: colors.warning, backgroundColor: colors.warningSoft },
  bad: { color: colors.error, backgroundColor: colors.errorSoft },
  off: { color: colors.text, backgroundColor: colors.disabled },
} as const;

/** A short status label: "Confirmed", "Nobody came". */
export function Tag({ tone, label }: { tone: Tone; label: string }) {
  const { color, backgroundColor } = tones[tone];
  const icon = mark[tone];
  return (
    <View style={[styles.tag, { backgroundColor }]}>
      {icon ? <Icon name={icon} color={color} small /> : null}
      <Text style={[styles.tagText, { color }]}>{label}</Text>
    </View>
  );
}

/** A sentence with a status: what failed and what still stands. Errors drop in. */
export function Note({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { color, backgroundColor } = tones[tone];
  const icon = mark[tone];
  return (
    <Enter kind={tone === 'bad' ? 'drop' : 'fade'}>
      <View
        style={[styles.note, { backgroundColor }]}
        role={tone === 'bad' ? 'alert' : 'status'}
        accessibilityLiveRegion="polite"
      >
        {icon ? (
          // Level with the first line of the sentence.
          <View style={styles.noteIcon}>
            <Icon name={icon} color={color} />
          </View>
        ) : null}
        <Text style={[styles.noteText, styles.grow, { color }]}>{children}</Text>
      </View>
    </Enter>
  );
}

export function EmptyCard({ title, body }: { title: string; body: string }) {
  return (
    <Enter style={styles.card}>
      <Text style={styles.cardTitle} role="heading">
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
    </Enter>
  );
}

export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.stack}>
      <Note tone="bad">{message}</Note>
      <Button label="Try again" variant="main" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: radius.sm,
    // The design's tag: a little more room after the label than before the mark.
    paddingLeft: space.sm,
    paddingRight: space.md,
    paddingVertical: space.xs,
  },
  tagText: { ...type.label },
  note: {
    flexDirection: 'row',
    gap: space.sm,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  noteText: { ...type.body },
  noteIcon: { height: type.body.lineHeight, justifyContent: 'center' },
  grow: { flex: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
    boxShadow: elevation.card,
  },
  cardTitle: { ...type.heading, color: colors.text },
  body: { ...type.body, color: colors.text },
  stack: { gap: space.lg },
});
