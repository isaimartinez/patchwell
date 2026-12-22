import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError } from '@/api/client';
import type { MoveOption, Visit, VisitActionName } from '@/api/types';
import { Button } from '@/components/action-button';
import { DayBlocks } from '@/components/blocks';
import { Enter } from '@/components/enter';
import { OfflineBanner } from '@/components/offline-banner';
import { DayStrip } from '@/components/day-strip';
import { ReasonOptions } from '@/components/reason-options';
import { EmptyCard, LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { hapticPicked } from '@/haptics';
import { queryClient, useOnline, waitsForSignal } from '@/query';
import { reschedule } from '@/theme/requests';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { paneColumn } from '@/theme/use-wide';
import { markJustMoved } from '@/visits/just-moved';
import { noAnswer, stillStandsForPro, takenSentence, useChange } from '@/visits/use-change';

/**
 * On the web, a browser keeps a scroll that sits at its end pinned to the end: when the bar under it
 * grows, the days move up under the pro's finger (#60). React Native has no such anchoring, and
 * its style type has no key for the CSS property, so the web gets it here.
 */
const noAnchor = { overflowAnchor: 'none' } as ViewStyle;

/** The pro's two ways to change the date. A 409 names the one blocked, with the API's reason. */
const ways: readonly VisitActionName[] = ['move_inside_window', 'propose_dates'];

/** Why the last change did not happen, as the API answered it with a 409. */
type Closed =
  | { kind: 'taken'; label: string }
  | { kind: 'not_movable'; title: string }
  | { kind: 'other'; title: string };

/**
 * One tap's change, sent as it was when tapped: one day inside the window moves the visit, and
 * days outside it are offered to the customer.
 */
type Intent = { days: MoveOption[]; inside: boolean; reason: string; note: string | null };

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

function send(id: string, intent: Intent, key: string): Promise<Visit> {
  const why = { reason: intent.reason, note: intent.note };
  const [first] = intent.days;
  if (intent.inside && first) return api.moveVisit(id, first.id, key, why);
  return api.proposeDates(id, { option_ids: intent.days.map((day) => day.id), ...why }, key);
}

/**
 * "Change the date": the pro's days with room that the API lists, the reasons it lists, and a
 * note for the customer. A day inside the customer's window moves the visit right away; up to three
 * other days are offered, and the customer picks one. Which days exist, and whether the visit can
 * move or take an offer at all, is the API's to say.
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
  // After the change, nothing here is asked for again: the days are dropped and the screen goes back.
  const [leaving, setLeaving] = useState(false);
  const sending = useRef<Intent | null>(null);
  // The same intent, for drawing: after no answer it is the one to send again.
  const [sent, setSent] = useState<Intent | null>(null);
  // After one of several days was gone, until the days are listed again.
  const [reloading, setReloading] = useState(false);
  // The bar only grows. A send, an unpick or a shorter status line would take a line out of it,
  // and at the end of the scroll the browser would pull the days down under the next tap (#60).
  const [barHeight, setBarHeight] = useState(0);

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

  const change = useChange(id, 'move', (intent: Intent, key) => send(id, intent, key), {
    onDone: (now) => {
      setLeaving(true);
      queryClient.setQueryData(['visit', id], now);
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.removeQueries({ queryKey: ['reschedule-options', id] });
      // Left before the answer: the visit on screen already shows what changed.
      if (!navigation.isFocused()) return;
      // A move plays the stitch on the visit. An offer moves nothing: the visit says "Dates sent".
      if (sending.current?.inside) markJustMoved(id);
      back();
    },
    onClosed: (title, error) => {
      const intent = sending.current;
      // With several days sent, the API does not say which one is gone. The picks stay, and the
      // days asked for again below drop the one no longer listed (#60). Any other 409 clears them.
      const allowed = (action: VisitActionName) =>
        error.visit?.allowed_actions.includes(action) ?? false;
      const way: VisitActionName = intent?.inside ? 'move_inside_window' : 'propose_dates';
      const several =
        error.code === 'option_unavailable' && (intent?.days.length ?? 0) > 1 && allowed(way);
      if (!several) setPicked([]);
      const [only] = intent?.days.length === 1 ? intent.days : [];
      if (error.code === 'option_unavailable' && only && allowed(way)) {
        // The one day sent is not open. The API says so for a full day, one out of range or a bad
        // id alike, so the days are asked for again: one still listed reads "Taken", one gone is gone.
        setTaken((days) => [...days, only.id]);
        setClosed({ kind: 'taken', label: only.label });
        void options.refetch();
      } else if (error.code === 'visit_not_movable' || !ways.some(allowed)) {
        // Neither way is open now: its blocked reason says why.
        setClosed({ kind: 'not_movable', title });
      } else {
        // The days or the window moved on, or offers ran out: say why, and ask for the days again.
        const blocked = error.visit?.blocked_actions.find((entry) => entry.action === way);
        setClosed({ kind: 'other', title: blocked?.label ?? title });
        const reload = options.refetch();
        if (several) {
          // The gone day is among the picks until the days come back: nothing is sent meanwhile.
          setReloading(true);
          void reload.finally(() => setReloading(false));
        }
      }
    },
  });

  const now = visit.data;
  const name = now?.customer?.first_name ?? '';
  const busy = change.mutation.isPending;
  // After no answer, the intent sent stays until the API answers it.
  const locked = change.unanswered;
  const off = busy || !online || locked;
  const listed = options.data?.options ?? [];
  const inside = listed.filter((option) => option.inside_window);
  const outside = listed.filter((option) => !option.inside_window);
  // How many days one offer holds is the API's setting, sent with the days.
  const offerMax = options.data?.offer.max ?? 0;
  // After no answer, the days sent are the ones to send again, even if the list no longer has them.
  const days =
    locked && sent
      ? sent.days
      : listed.filter((option) => picked.includes(option.id) && !taken.includes(option.id));
  const [first] = days;
  const offering = first !== undefined && !first.inside_window;
  const outsidePicked = days.filter((day) => !day.inside_window).map((day) => day.id);
  const invalid =
    change.mutation.error instanceof ApiError && change.mutation.error.status === 422
      ? (change.mutation.error.errors ?? {})
      : null;
  const reasonError = invalid?.reason?.[0] ?? null;
  const noteError = invalid?.note?.[0] ?? null;
  // The visit says which ways are open to this reader. With neither, this screen has nothing to offer,
  // whoever opened it: a customer at this address, or a pro whose dates are waiting.
  // Once a change is done the screen goes back, so the visit it made is not read here.
  const noWay =
    now !== undefined && !leaving && !ways.some((way) => now.allowed_actions.includes(way));
  const notMovable =
    closed?.kind === 'not_movable'
      ? closed.title
      : options.error instanceof ApiError && options.error.code === 'visit_not_movable'
        ? options.error.title
        : noWay
          ? 'This isn’t available to you.'
          : null;

  let failure: string | null = null;
  if (now && !busy) {
    if (locked) failure = noAnswer;
    else if (closed?.kind === 'taken') failure = takenSentence(closed.label, now);
    else if (closed?.kind === 'other') failure = closed.title;
    // In the bar too: above the days it would push them down, then back up under the next tap (#60).
    else if (reasonError) failure = reasonError;
    else if (noteError) failure = null;
    else if (change.mutation.isError) failure = stillStandsForPro(now);
  }
  // Each of these stays true after a new pick, so the sentence stays until the next send (#60).
  const [lastFailure, setLastFailure] = useState<string | null>(null);
  if (failure !== null && failure !== lastFailure) setLastFailure(failure);
  const said = busy ? null : (failure ?? lastFailure);

  const trimmed = note.trim();
  // The API says which reasons need a note; the button asks for it before the API has to.
  const noteRequired =
    options.data?.reasons.find((entry) => entry.code === reason)?.note_required ?? false;
  const missing = !reason
    ? 'Pick a reason first'
    : !first
      ? 'Pick a date first'
      : noteRequired && !trimmed
        ? 'Add a note first'
        : null;
  const noteLabel = noteRequired ? `Note for ${name}` : `Note for ${name} (optional)`;
  let action = '';
  if (busy) action = sent?.inside ? 'Moving…' : 'Sending…';
  else if (missing) action = missing;
  else if (!offering) action = `Move to ${first?.label ?? ''}`;
  else action = days.length > 1 ? `Offer ${days.length} dates` : `Offer ${first?.label ?? ''}`;

  /** Any edit starts a new intent: the last answer no longer describes what is on screen. */
  const edit = () => {
    change.mutation.reset();
    setClosed(null);
  };
  /** A day inside the window: the only pick, so it clears any days offered. */
  const onPickInside = (optionId: string) => {
    if (picked.includes(optionId) || locked) return;
    edit();
    setPicked([optionId]);
    hapticPicked();
  };
  /** A day outside the window: on or off, with the other outside days, up to the API's limit. */
  const onToggleOutside = (optionId: string) => {
    if (locked) return;
    edit();
    if (outsidePicked.includes(optionId)) {
      setPicked(outsidePicked.filter((day) => day !== optionId));
      return;
    }
    if (outsidePicked.length >= offerMax) return;
    setPicked([...outsidePicked, optionId]);
    hapticPicked();
  };
  const onReason = (code: string) => {
    if (code === reason || locked) return;
    edit();
    setReason(code);
  };
  const onNote = (text: string) => {
    if (locked) return;
    if (change.mutation.isError) edit();
    setNote(text);
  };
  const onSend = () => {
    if (!first || !reason || missing) return;
    setClosed(null);
    setLastFailure(null);
    const intent = { days, inside: !offering, reason, note: trimmed === '' ? null : trimmed };
    sending.current = intent;
    setSent(intent);
    change.send(intent);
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
  } else if (now && options.data && listed.length === 0) {
    body = (
      <View style={styles.column}>
        <OfflineBanner updatedAt={options.dataUpdatedAt} />
        {/* Why the last try did not go through stays, even when no days are left to pick. */}
        {said ? <Note tone="bad">{said}</Note> : null}
        <EmptyCard
          title="No days with room"
          body={`You have no days with room to move it to right now. ${now.scheduled_date.label} stays booked.`}
        />
      </View>
    );
  } else if (now && options.data) {
    const windowLabel = `Inside ${name}’s window`;
    const customerWindow = { ...now.window, name: `${name}’s window` };
    body = (
      <Enter kind="fade" style={styles.column}>
        <OfflineBanner updatedAt={options.dataUpdatedAt} />
        {/* First, since the pro just said they can’t make it. Under the days it was out of sight (#71). */}
        <View style={styles.section}>
          <Text style={[styles.label, text]}>What happened?</Text>
          <ReasonOptions
            label="What happened?"
            reasons={options.data.reasons}
            picked={locked ? (sent?.reason ?? null) : reason}
            disabled={off}
            onPick={onReason}
          />
        </View>
        {inside.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.label, text]}>{windowLabel}</Text>
            <Text style={[styles.small, muted]}>
              {`${name} already agreed to these days, so it moves right away.`}
            </Text>
            <DayStrip
              label={windowLabel}
              booked={now.scheduled_date}
              // The strip below marks it when there is one.
              window={outside.length === 0 ? customerWindow : undefined}
              elsewhere={{ options: outside, word: 'Below' }}
              options={inside}
              picked={offering ? null : (first?.id ?? null)}
              taken={taken}
              disabled={off}
              onPick={onPickInside}
            />
          </View>
        )}
        {outside.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.label, text]}>Other days</Text>
            <Text style={[styles.small, muted]}>{options.data.offer.hint}</Text>
            <DayStrip
              multiple
              label="Other days"
              booked={now.scheduled_date}
              window={customerWindow}
              elsewhere={{ options: inside, word: 'Above' }}
              options={outside}
              picked={outsidePicked}
              full={outsidePicked.length >= offerMax}
              taken={taken}
              disabled={off}
              onPick={onToggleOutside}
            />
          </View>
        )}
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
    // Why the last try did not go through sits with the button, under the scroll, not above the
    // days, so the next tap lands where the pro aims (#60).
    bar = (
      <View
        testID="reschedule-bar"
        onLayout={(event) => {
          const { height } = event.nativeEvent.layout;
          if (height > barHeight) setBarHeight(height);
        }}
        style={[
          styles.bar,
          {
            minHeight: barHeight,
            backgroundColor: colors.background,
            borderColor: colors.divider,
          },
        ]}
      >
        <View style={styles.barColumn}>
          {said ? <Note tone="bad">{said}</Note> : null}
          {missing ? null : (
            <Enter kind="status" key={offering ? 'offer' : 'move'}>
              <Text style={[styles.small, text]}>
                {offering
                  ? `Nothing moves yet. ${now.scheduled_date.label} is still yours until ${name} answers.`
                  : `This moves right away. ${name} will see your reason.`}
              </Text>
            </Enter>
          )}
          <Button
            label={action}
            variant="main"
            disabled={missing !== null || busy || !online || reloading}
            onPress={onSend}
          />
        </View>
      </View>
    );
  } else if (waitsForSignal(options, online) || waitsForSignal(visit, online)) {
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
      {/* The note and the bar under it stay above the iOS keyboard, as in the assistant. */}
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          testID="reschedule-scroll"
          style={Platform.OS === 'web' ? noAnchor : undefined}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <TopBar back={{ label: 'Visit', onPress: back }} />
          <Text style={[styles.title, text]} role="heading">
            Change the date
          </Text>
          {body}
        </ScrollView>
        {bar}
      </KeyboardAvoidingView>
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
  scroll: { ...paneColumn, gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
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
    paddingTop: space.md,
    paddingBottom: space.lg,
    borderTopWidth: border.hairline,
  },
  barColumn: { ...paneColumn, gap: space.sm, paddingHorizontal: space.xl },
});
