import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError } from '@/api/client';
import type { MoveOption, VisitActionName } from '@/api/types';
import { Button } from '@/components/action-button';
import { DayBlocks } from '@/components/blocks';
import { Enter } from '@/components/enter';
import { OfflineBanner } from '@/components/offline-banner';
import { ProposalOptions } from '@/components/proposal-options';
import { ReasonOptions } from '@/components/reason-options';
import { EmptyCard, LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { hapticPicked } from '@/haptics';
import { queryClient, useOnline } from '@/query';
import { reschedule } from '@/theme/requests';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { markJustMoved } from '@/visits/just-moved';
import { noAnswer, stillStands, takenSentence, useChange } from '@/visits/use-change';

/** The pro's two ways to change the date. A 409 names the one blocked, with the API's reason. */
const ways: readonly VisitActionName[] = ['move_inside_window', 'propose_dates'];

/** Why the last move did not happen, as the API answered it with a 409. */
type Closed =
  | { kind: 'taken'; label: string }
  | { kind: 'not_movable'; title: string }
  | { kind: 'other'; title: string };

/** One tap's move: the day, the reason and the note, sent as they were when tapped. */
type Intent = { option: MoveOption; reason: string; note: string | null };

/** A 409 carries the visit as it is now: it replaces the one in the cache before the error shows. */
async function readOptions(id: string) {
  try {
    return await api.rescheduleOptions(id);
  } catch (error) {
    if (error instanceof ApiError && error.visit) {
      queryClient.setQueryData(['visit', id], error.visit);
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
    }
    throw error;
  }
}

/**
 * "When can you come?": the pro's days with room that the API lists, the reasons it lists, and a
 * note for the customer. A day inside the customer's window moves the visit right away. Which days
 * exist, and whether the visit can move at all, is the API's to say.
 *
 * The days are kept as a list of picks, so the days outside the window (#17, PR D) can join it.
 */
export default function RescheduleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const online = useOnline();
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [taken, setTaken] = useState<string[]>([]);
  const [closed, setClosed] = useState<Closed | null>(null);
  // After the move, nothing here is asked for again: the days are dropped and the screen goes back.
  const [leaving, setLeaving] = useState(false);
  const sending = useRef<Intent | null>(null);
  // The same intent, for drawing: after no answer it is the one to send again.
  const [sent, setSent] = useState<Intent | null>(null);

  const navigation = useNavigation();
  const visit = useQuery({ queryKey: ['visit', id], queryFn: () => api.getVisit(id) });
  const options = useQuery({
    queryKey: ['reschedule-options', id],
    queryFn: () => readOptions(id),
    // Days fill up as others book: each opening asks again, and shows the last list meanwhile.
    staleTime: 0,
    enabled: !leaving,
  });

  // Back to this visit, wherever the picker was opened from.
  const back = () => router.dismissTo({ pathname: '/visits/[id]', params: { id } });

  const move = useChange(
    id,
    'move',
    (intent: Intent, key) =>
      api.moveVisit(id, intent.option.id, key, { reason: intent.reason, note: intent.note }),
    {
      onDone: (moved) => {
        setLeaving(true);
        queryClient.setQueryData(['visit', id], moved);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
        queryClient.removeQueries({ queryKey: ['reschedule-options', id] });
        // Left before the answer: the visit on screen already shows the new date.
        if (!navigation.isFocused()) return;
        markJustMoved(id);
        back();
      },
      onClosed: (title, error) => {
        setPicked([]);
        const option = sending.current?.option;
        const canStillMove = error.visit?.allowed_actions.includes('move_inside_window') ?? false;
        if (error.code === 'option_unavailable' && option && canStillMove) {
          // The day filled up first. The rest of the list, the reason and the note still hold.
          setTaken((days) => [...days, option.id]);
          setClosed({ kind: 'taken', label: option.label });
        } else if (error.code === 'option_unavailable' || error.code === 'visit_not_movable') {
          setClosed({ kind: 'not_movable', title });
        } else {
          // approval_required, visit_changed: the visit's window or days moved on. Ask again.
          setClosed({ kind: 'other', title });
          void options.refetch();
        }
      },
    },
  );

  const now = visit.data;
  const name = now?.customer?.first_name ?? '';
  const busy = move.mutation.isPending;
  // After no answer, the intent sent stays until the API answers it.
  const locked = move.unanswered;
  const off = busy || !online || locked;
  const inside = options.data?.options.filter((option) => option.inside_window) ?? [];
  // After no answer, the day sent is the one to send again, even if the list no longer has it.
  const pickedOption =
    (locked ? sent?.option : null) ??
    inside.find((option) => picked.includes(option.id) && !taken.includes(option.id)) ??
    null;
  const invalid =
    move.mutation.error instanceof ApiError && move.mutation.error.status === 422
      ? (move.mutation.error.errors ?? {})
      : null;
  const reasonError = invalid?.reason?.[0] ?? null;
  const noteError = invalid?.note?.[0] ?? null;
  const notMovable =
    closed?.kind === 'not_movable'
      ? closed.title
      : options.error instanceof ApiError && options.error.code === 'visit_not_movable'
        ? options.error.title
        : null;

  let failure: string | null = null;
  if (now && !busy) {
    if (locked) failure = noAnswer;
    else if (closed?.kind === 'taken') failure = takenSentence(closed.label, now);
    else if (closed?.kind === 'other') failure = closed.title;
    else if (invalid && (reasonError || noteError)) failure = null;
    else if (move.mutation.isError) failure = stillStands(now);
  }

  const trimmed = note.trim();
  // The API says which reasons need a note; the button asks for it before the API has to.
  const noteRequired =
    options.data?.reasons.find((entry) => entry.code === reason)?.note_required ?? false;
  const missing = !pickedOption
    ? 'Pick a date first'
    : !reason
      ? 'Pick a reason first'
      : noteRequired && !trimmed
        ? 'Add a note first'
        : null;
  const noteLabel = noteRequired ? `Note for ${name}` : `Note for ${name} (optional)`;

  /** Any edit starts a new intent: the last answer no longer describes what is on screen. */
  const edit = () => {
    move.mutation.reset();
    setClosed(null);
  };
  const onPick = (optionId: string) => {
    if (picked.includes(optionId) || locked) return;
    edit();
    setPicked([optionId]);
    hapticPicked();
  };
  const onReason = (code: string) => {
    if (code === reason || locked) return;
    edit();
    setReason(code);
  };
  const onNote = (text: string) => {
    if (locked) return;
    if (move.mutation.isError) edit();
    setNote(text);
  };
  const onMove = () => {
    if (!pickedOption || !reason || missing) return;
    setClosed(null);
    const intent = { option: pickedOption, reason, note: trimmed === '' ? null : trimmed };
    sending.current = intent;
    setSent(intent);
    move.send(intent);
  };

  const text = { color: colors.text };
  const muted = { color: colors.textMuted };
  let body;
  let bar = null;
  if (now && notMovable !== null) {
    const blocked = now.blocked_actions.find((entry) =>
      ways.includes(entry.action as VisitActionName),
    );
    body = (
      <View style={styles.column}>
        <Note tone="bad">{blocked?.label ?? notMovable}</Note>
        <Button label="Back to the visit" variant="main" onPress={back} />
      </View>
    );
  } else if (now && options.data && inside.length === 0) {
    body = (
      <View style={styles.column}>
        <OfflineBanner updatedAt={options.dataUpdatedAt} />
        <EmptyCard
          title="No days with room"
          body={`You have no days with room to move it to right now. ${now.scheduled_date.label} stays booked.`}
        />
      </View>
    );
  } else if (now && options.data) {
    const windowLabel = `Inside ${name}’s window`;
    body = (
      <Enter kind="fade" style={styles.column}>
        <OfflineBanner updatedAt={options.dataUpdatedAt} />
        {failure ? <Note tone="bad">{failure}</Note> : null}
        <View style={styles.section}>
          <Text style={[styles.label, text]}>{windowLabel}</Text>
          <Text style={[styles.small, muted]}>
            {`${name} already agreed to these days, so it moves right away.`}
          </Text>
          <ProposalOptions
            label={windowLabel}
            options={inside}
            picked={pickedOption?.id ?? null}
            taken={taken}
            disabled={off}
            onPick={onPick}
          />
        </View>
        <View style={styles.section}>
          <Text style={[styles.label, text]}>What happened?</Text>
          <ReasonOptions
            label="What happened?"
            reasons={options.data.reasons}
            picked={locked ? (sent?.reason ?? null) : reason}
            disabled={off}
            onPick={onReason}
          />
          {reasonError ? <FieldError>{reasonError}</FieldError> : null}
        </View>
        <View style={styles.section}>
          <Text style={[styles.label, text]}>{noteLabel}</Text>
          <TextInput
            accessibilityLabel={noteLabel}
            aria-label={noteLabel}
            value={note}
            onChangeText={onNote}
            maxLength={reschedule.noteLength}
            multiline
            editable={!off}
            placeholder="For example: the mower is in the shop"
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor: noteError ? colors.error : colors.border,
                backgroundColor: off ? colors.disabled : colors.surface,
              },
            ]}
          />
          {noteError ? <FieldError>{noteError}</FieldError> : null}
        </View>
      </Enter>
    );
    bar = (
      <View
        style={[styles.bar, { backgroundColor: colors.background, borderColor: colors.divider }]}
      >
        {missing ? null : (
          <Enter kind="status">
            <Text style={[styles.small, text]}>
              {`This moves right away. ${name} will see your reason.`}
            </Text>
          </Enter>
        )}
        <Button
          label={busy ? 'Moving…' : (missing ?? `Move to ${pickedOption?.label ?? ''}`)}
          variant="main"
          disabled={missing !== null || busy || !online}
          onPress={onMove}
        />
      </View>
    );
  } else if (
    (options.isPending && options.fetchStatus === 'paused') ||
    (visit.isPending && visit.fetchStatus === 'paused')
  ) {
    body = <Note tone="off">You’re offline. Your days show up when you have signal.</Note>;
  } else if (options.isPending || visit.isPending) {
    body = <DayBlocks label="Loading your days" />;
  } else if (options.error instanceof ApiError && options.error.status === 404) {
    // Missing, or someone else's: the API answers both the same way, and retrying will not help.
    body = (
      <View style={styles.column}>
        <Note tone="off">This visit isn’t available.</Note>
        <Button
          label="Back to your visits"
          variant="main"
          onPress={() => router.replace('/visits')}
        />
      </View>
    );
  } else if (options.error instanceof ApiError && options.error.status === 403) {
    body = (
      <View style={styles.column}>
        <Note tone="off">{options.error.title}</Note>
        <Button label="Back to the visit" variant="main" onPress={back} />
      </View>
    );
  } else {
    body = (
      <LoadFailed
        message="We couldn’t load your days. Your visit hasn’t changed."
        onRetry={() => {
          if (visit.isError) void visit.refetch();
          void options.refetch();
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TopBar back={{ label: 'Visit', onPress: back }} />
        <Text style={[styles.title, text]} role="heading">
          When can you come?
        </Text>
        {body}
      </ScrollView>
      {bar}
    </SafeAreaView>
  );
}

/** The API's message for one field, under it. It drops in like any error. */
function FieldError({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Enter kind="drop">
      <Text style={[styles.small, { color: colors.error }]} role="alert">
        {children}
      </Text>
    </Enter>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  column: { gap: space.xl },
  section: { gap: space.sm },
  title: { ...type.title },
  label: { ...type.label },
  small: { ...type.small },
  input: {
    ...type.body,
    minHeight: size.control + space['2xl'],
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.input,
    borderWidth: border.control,
    textAlignVertical: 'top',
  },
  bar: {
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.lg,
    borderTopWidth: border.hairline,
  },
});
