import { StyleSheet, Text, View } from 'react-native';

import type { ChangeDraft, DateLabel, DraftDate, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { MovedStitch } from '@/components/moved-stitch';
import { needsSignal } from '@/components/offline-banner';
import { Note } from '@/components/screen-state';
import { border, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * "Change ready": the visit's date now and the new one with "to" between them, never the stitch,
 * since nothing has moved. The line under them is the server's. Only the main button moves the
 * visit. Test id: `draft-card`.
 */
export function DraftCard({
  draft,
  saving,
  offline,
  disabled,
  confirmLocked,
  discardLocked,
  failure,
  onConfirm,
  onDiscard,
}: {
  draft: ChangeDraft;
  /** The confirm is on its way. */
  saving: boolean;
  /** Said under its button, which is off then. */
  offline: boolean;
  /** Offline, a message on its way, or "Not this" on its way. */
  disabled: boolean;
  /** "Not this" got no answer: it stays the intent until the API answers it. */
  confirmLocked: boolean;
  /** The confirm got no answer: it stays the intent until the API answers it. */
  discardLocked: boolean;
  failure: string | null;
  onConfirm: () => void;
  onDiscard: () => void;
}) {
  const { colors, elevation } = useTheme();
  return (
    <View
      testID="draft-card"
      style={[styles.card, { backgroundColor: colors.surface, boxShadow: elevation.cardAsk }]}
    >
      <View
        accessible
        role="img"
        aria-label={`From ${draft.from.label} to ${draft.to.label}`}
        style={styles.row}
      >
        <Tile word="Now" date={draft.from} fresh={false} />
        <Text style={[styles.to, { color: colors.textMuted }]}>to</Text>
        <Tile word="New" date={draft.to} fresh />
      </View>
      <Text style={[styles.body, { color: colors.text }]}>
        {`${draft.to.label}, with ${draft.pro.name}`}
      </Text>
      <Text style={[styles.strong, { color: colors.text }]}>{draft.line}</Text>
      {failure ? <Note tone="bad">{failure}</Note> : null}
      <Button
        label={saving ? 'Moving…' : draft.confirm_label}
        variant="main"
        disabled={saving || disabled || confirmLocked}
        reason={offline && !saving && !confirmLocked ? needsSignal : undefined}
        onPress={onConfirm}
      />
      <Button label="Not this" disabled={saving || disabled || discardLocked} onPress={onDiscard} />
    </View>
  );
}

function Tile({ word, date, fresh }: { word: string; date: DraftDate; fresh: boolean }) {
  const { colors } = useTheme();
  const color = fresh ? colors.primary : colors.text;
  return (
    <View
      style={[
        styles.tile,
        fresh
          ? {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primary,
              borderWidth: border.strong,
            }
          : { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.words}>
        <Text style={[styles.word, { color }]}>{word}</Text>
        <Text style={[styles.word, { color }]}>{date.parts.weekday}</Text>
      </View>
      <Text style={[styles.day, { color }]}>{date.parts.day}</Text>
    </View>
  );
}

/**
 * "Confirmed": drawn only from the visit the confirm returned. The stitch plays once, here, as the
 * proof that the visit moved.
 */
export function DraftDone({ visit, from }: { visit: Visit; from: DateLabel }) {
  const { colors } = useTheme();
  const move = visit.last_move ?? { from, to: visit.scheduled_date };
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <MovedStitch from={move.from} to={move.to} play />
      <Text style={[styles.heading, { color: colors.text }]} role="heading">
        {`Done. ${visit.pro?.first_name ?? ''} is coming ${visit.scheduled_date.label}.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tile: {
    flex: 1,
    padding: space.md,
    gap: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
    borderWidth: border.control,
  },
  words: { flexDirection: 'row', gap: space.xs },
  word: { ...type.monoLabel },
  day: { ...type.dateCard },
  to: { ...type.monoLabel },
  body: { ...type.body },
  strong: { ...type.bodyStrong },
  heading: { ...type.heading },
});
