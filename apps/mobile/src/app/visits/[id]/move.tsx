import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError } from '@/api/client';
import type { MoveOption } from '@/api/types';
import { Button } from '@/components/action-button';
import { DayBlocks } from '@/components/blocks';
import { BottomBar, noAnchor } from '@/components/bottom-bar';
import { Enter } from '@/components/enter';
import { needsSignal, OfflineBanner } from '@/components/offline-banner';
import { DayStrip } from '@/components/day-strip';
import { EmptyCard, LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { hapticPicked } from '@/haptics';
import { queryClient, useOnline, waitsForSignal } from '@/query';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { paneColumn } from '@/theme/use-wide';
import { markJustMoved } from '@/visits/just-moved';
import { noAnswer, stillStands, takenSentence, useChange } from '@/visits/use-change';

/** Why the last move did not happen, as the API answered it with a 409. */
type Closed =
  | { kind: 'taken'; label: string }
  | { kind: 'not_movable'; title: string }
  | { kind: 'other'; title: string };

/** A 409 carries the visit as it is now: it replaces the one in the cache before the error shows. */
async function readOptions(id: string) {
  try {
    return await api.moveOptions(id);
  } catch (error) {
    if (error instanceof ApiError && error.visit) {
      queryClient.setQueryData(['visit', id], error.visit);
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
    }
    throw error;
  }
}

/**
 * "Pick a new date": the days the API says this visit can move to now. The app never decides which
 * days are open or whether the visit can move; a 409 says so, with the visit as it is.
 */
export default function MoveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const online = useOnline();
  const [picked, setPicked] = useState<string | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const [closed, setClosed] = useState<Closed | null>(null);
  // After the move, nothing here is asked for again: the days are dropped and the screen goes back.
  const [leaving, setLeaving] = useState(false);
  const sending = useRef<MoveOption | null>(null);
  // The same day, for drawing: after no answer it is the one to send again.
  const [sent, setSent] = useState<MoveOption | null>(null);

  const navigation = useNavigation();
  const visit = useQuery({ queryKey: ['visit', id], queryFn: () => api.getVisit(id) });
  const options = useQuery({
    queryKey: ['move-options', id],
    queryFn: () => readOptions(id),
    // Open days change as others book: each opening asks again, and shows the last list meanwhile.
    staleTime: 0,
    enabled: !leaving,
  });

  // Back to this visit, wherever the picker was opened from.
  const back = () => router.dismissTo({ pathname: '/visits/[id]', params: { id } });

  const move = useChange(
    id,
    'move',
    (option: MoveOption, key) => api.moveVisit(id, option.id, key),
    {
      onDone: (moved) => {
        setLeaving(true);
        queryClient.setQueryData(['visit', id], moved);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
        queryClient.removeQueries({ queryKey: ['move-options', id] });
        // Left before the answer: the visit on screen already shows the new date, and the move is
        // not news to play later.
        if (!navigation.isFocused()) return;
        markJustMoved(id);
        back();
      },
      onClosed: (title, error) => {
        setPicked(null);
        const option = sending.current;
        const canStillMove = error.visit?.allowed_actions.includes('change_date') ?? false;
        if (error.code === 'option_unavailable' && option && canStillMove) {
          // The day filled up first. The rest of the list still holds, so it stays as it is.
          setTaken((days) => [...days, option.id]);
          setClosed({ kind: 'taken', label: option.label });
        } else if (error.code === 'option_unavailable' || error.code === 'visit_not_movable') {
          // The visit itself changed, for one a proposal is open: its blocked reason says why.
          setClosed({ kind: 'not_movable', title });
        } else {
          setClosed({ kind: 'other', title });
          void options.refetch();
        }
      },
    },
  );

  const now = visit.data;
  const busy = move.mutation.isPending;
  // After no answer, the day sent stays the intent until the API answers it.
  const locked = move.unanswered;
  // After no answer, the day sent is the one to send again, even if the list no longer has it.
  const pickedOption =
    (locked ? sent : null) ??
    options.data?.find((option) => option.id === picked && !taken.includes(option.id)) ??
    null;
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
    else if (move.mutation.isError) failure = stillStands(now);
  }

  // Each of these stays true after a new pick, so the sentence stays until the next send, and the
  // button does not jump under the next tap (#60). It names the date that stands, so it goes if
  // that date changes (#71).
  const stands = now?.scheduled_date.date ?? null;
  const [last, setLast] = useState<{ sentence: string; stands: string | null } | null>(null);
  if (failure !== null && (failure !== last?.sentence || stands !== last.stands)) {
    setLast({ sentence: failure, stands });
  }
  const kept = last?.stands === stands ? last.sentence : null;
  const said = busy ? null : (failure ?? kept);

  const onPick = (optionId: string) => {
    if (optionId === picked || locked) return;
    move.mutation.reset();
    setClosed(null);
    setPicked(optionId);
    hapticPicked();
  };
  const onMove = () => {
    if (!pickedOption) return;
    setClosed(null);
    sending.current = pickedOption;
    setSent(pickedOption);
    move.send(pickedOption);
  };

  const text = { color: colors.text };
  const pro = now?.pro?.first_name ?? '';
  let body;
  let bar = null;
  if (now && notMovable !== null) {
    const blocked = now.blocked_actions.find((action) => action.action === 'change_date');
    body = (
      <View style={styles.column}>
        <Note tone="bad">{blocked?.label ?? notMovable}</Note>
        <Button label="Back to the visit" variant="main" onPress={back} />
      </View>
    );
  } else if (now && options.data?.length === 0) {
    body = (
      <View style={styles.column}>
        <OfflineBanner updatedAt={options.dataUpdatedAt} />
        <EmptyCard
          title="No open days"
          body={`${pro} has no open days to move to right now. ${now.scheduled_date.label} stays booked.`}
        />
      </View>
    );
  } else if (now && options.data) {
    body = (
      <Enter kind="fade" style={styles.column}>
        <Text style={[styles.body, text]}>
          {`These are the days ${pro} has open. ${now.scheduled_date.label} stays booked until you move it.`}
        </Text>
        <OfflineBanner updatedAt={options.dataUpdatedAt} />
        <DayStrip
          booked={now.scheduled_date}
          window={{ ...now.window, name: 'Your window' }}
          label="Open days"
          options={options.data}
          picked={pickedOption?.id ?? null}
          taken={taken}
          disabled={busy || !online || locked}
          onPick={onPick}
        />
      </Enter>
    );
    // Under the scroll, so the button is in view however many days there are, and why the last tap
    // did not move the visit sits with it (#71).
    bar = (
      <BottomBar testID="move-bar">
        {said ? <Note tone="bad">{said}</Note> : null}
        <Button
          label={
            busy ? 'Moving…' : pickedOption ? `Move to ${pickedOption.label}` : 'Pick a date first'
          }
          variant="main"
          disabled={!pickedOption || busy || !online}
          reason={online || busy ? undefined : needsSignal}
          onPress={onMove}
        />
      </BottomBar>
    );
  } else if (waitsForSignal(options, online) || waitsForSignal(visit, online)) {
    body = <Note tone="off">You’re offline. The open days show up when you have signal.</Note>;
  } else if (options.isPending || visit.isPending) {
    body = <DayBlocks label="Loading the open days" />;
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
        message="We couldn’t load the open days. Your visit hasn’t changed."
        onRetry={() => {
          if (visit.isError) void visit.refetch();
          void options.refetch();
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        testID="move-scroll"
        style={Platform.OS === 'web' ? noAnchor : undefined}
        contentContainerStyle={styles.scroll}
      >
        <TopBar back={{ label: 'Visit', onPress: back }} />
        <Text style={[styles.title, text]} role="heading">
          Pick a new date
        </Text>
        {body}
      </ScrollView>
      {bar}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { ...paneColumn, gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  column: { gap: space.lg },
  title: { ...type.title },
  body: { ...type.body },
});
