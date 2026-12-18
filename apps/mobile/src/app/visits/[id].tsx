import { useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError, newIdempotencyKey } from '@/api/client';
import type { Proposal, Role, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { AskPersonSheet } from '@/components/ask-person-sheet';
import { VisitBlocks } from '@/components/blocks';
import { DeclineSheet } from '@/components/decline-sheet';
import { Enter } from '@/components/enter';
import { MovedStitch } from '@/components/moved-stitch';
import { OfflineBanner } from '@/components/offline-banner';
import { ProposalOptions } from '@/components/proposal-options';
import { LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { noticeSentence, VisitTag } from '@/components/visit-row';
import { hapticConfirmed, hapticFailed, hapticPicked } from '@/haptics';
import { queryClient, useOnline } from '@/query';
import { useSession } from '@/session';
import { poll } from '@/theme/requests';
import { colors, radius, space, type } from '@/theme/tokens';

type Sheet = 'person' | 'decline' | null;

/**
 * The proposal the customer can answer now. The API says so by listing an answer: a pending proposal
 * past its deadline lists neither, and is drawn as the normal visit.
 */
function answerable(visit: Visit | undefined, role: Role): Proposal | null {
  if (role !== 'customer' || !visit?.proposal) return null;
  const listed = (action: string) => visit.allowed_actions.includes(action);
  return listed('accept_proposal') || listed('decline_proposal') ? visit.proposal : null;
}

/** What still stands when the API answered that the change was not saved. */
function stillStands(visit: Visit) {
  return `We couldn’t save that. Your ${visit.scheduled_date.label} visit still stands. Try again, or ask for a person.`;
}

/** No answer came back, so the change may or may not have been saved. */
const noAnswer = 'We didn’t hear back. Try again to make sure it went through.';

/** One visit, drawn only from what the API sent. The API says which actions exist and why not. */
export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const role = useSession()?.user.role ?? 'customer';
  const online = useOnline();
  // While an answer is saving, a check could only bring back the visit from before it.
  const answering = useIsMutating({ mutationKey: ['answer', id] }) > 0;
  const visit = useQuery({
    queryKey: ['visit', id],
    queryFn: () => api.getVisit(id),
    // An open proposal can close on the pro's side, so it is checked again while it can be answered.
    refetchInterval: (query) =>
      !answering && answerable(query.state.data, role) ? poll.proposal : false,
  });
  const proposal = answerable(visit.data, role);

  const [sheet, setSheet] = useState<Sheet>(null);
  const [changedTitle, setChangedTitle] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [justMoved, setJustMoved] = useState(false);

  /** A 409 sends the visit as it is now: draw it, and say why nothing changed. */
  const showClosed = (title: string) => {
    setChangedTitle(title);
    setSheet(null);
    setPicked(null);
  };
  const showVisit = (now: Visit) => {
    queryClient.setQueryData(['visit', id], now);
    void queryClient.invalidateQueries({ queryKey: ['visits'] });
  };

  const handoff = useChange(id, null, (_: void, key) => api.requestPerson(id, key), {
    onDone: () => setSheet(null),
    onClosed: showClosed,
  });
  const accept = useChange(
    id,
    'answer',
    (to: { proposalId: string; optionId: string }, key) =>
      api.acceptProposal(to.proposalId, to.optionId, key),
    {
      onDone: (moved) => {
        showVisit(moved);
        setPicked(null);
        setJustMoved(true);
      },
      onClosed: showClosed,
    },
  );
  const decline = useChange(
    id,
    'answer',
    (of: { proposalId: string }, key) => api.declineProposal(of.proposalId, key),
    {
      onDone: (now) => {
        showVisit(now);
        setSheet(null);
      },
      onClosed: showClosed,
    },
  );
  // An answer that got no answer back stays the intent: the date and the other answer are locked
  // until the API answers it, so a retry can never become a different request.
  const locked = accept.unanswered || decline.unanswered;
  const pickedOption = proposal?.options.find((option) => option.id === picked) ?? null;

  const actions = visit.data && (
    <Actions
      visit={visit.data}
      online={online}
      personRequested={handoff.mutation.isSuccess}
      onAskPerson={() => {
        handoff.mutation.reset();
        setChangedTitle(null);
        setSheet('person');
      }}
    />
  );

  let body;
  if (visit.data) {
    body = (
      <Enter kind="fade" style={styles.column}>
        {changedTitle ? <Note tone="bad">{changedTitle}</Note> : null}
        {proposal ? (
          <ProposalDetails
            visit={visit.data}
            proposal={proposal}
            picked={pickedOption?.id ?? null}
            online={online}
            saving={accept.mutation.isPending}
            busy={answering}
            acceptLocked={decline.unanswered}
            pickLocked={locked}
            declineLocked={accept.unanswered}
            failure={
              accept.mutation.isPending
                ? null
                : accept.unanswered
                  ? noAnswer
                  : accept.mutation.isError && changedTitle === null
                    ? stillStands(visit.data)
                    : null
            }
            onPick={(optionId) => {
              if (optionId === picked || locked) return;
              accept.mutation.reset();
              setPicked(optionId);
              hapticPicked();
            }}
            onAccept={() => {
              if (!pickedOption) return;
              setChangedTitle(null);
              accept.send({ proposalId: proposal.id, optionId: pickedOption.id });
            }}
            onDecline={() => {
              if (!decline.unanswered) decline.mutation.reset();
              setChangedTitle(null);
              setSheet('decline');
            }}
          />
        ) : (
          <VisitDetails visit={visit.data} role={role} justMoved={justMoved} />
        )}
        {actions}
      </Enter>
    );
  } else if (visit.isPending && visit.fetchStatus === 'paused') {
    body = <Note tone="off">You’re offline. This visit shows up when you have signal.</Note>;
  } else if (visit.isPending) {
    body = <VisitBlocks label="Loading this visit" />;
  } else if (visit.error instanceof ApiError && visit.error.status === 404) {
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
  } else {
    body = (
      <LoadFailed
        message="We couldn’t load this visit. Nothing about it has changed."
        onRetry={() => void visit.refetch()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView
        style={styles.screen}
        aria-hidden={sheet !== null}
        importantForAccessibility={sheet !== null ? 'no-hide-descendants' : 'auto'}
      >
        <ScrollView contentContainerStyle={styles.scroll}>
          <TopBar
            back={{
              label: 'Visits',
              onPress: () => (router.canGoBack() ? router.back() : router.replace('/visits')),
            }}
          />
          <OfflineBanner updatedAt={visit.dataUpdatedAt} />
          {body}
        </ScrollView>
      </SafeAreaView>
      <AskPersonSheet
        visible={sheet === 'person'}
        sending={handoff.mutation.isPending}
        failed={handoff.mutation.isError && changedTitle === null}
        online={online}
        onConfirm={() => handoff.send()}
        onClose={() => setSheet(null)}
      />
      {visit.data && (
        <DeclineSheet
          // It closes on its own if the proposal can no longer be answered while it is open.
          visible={sheet === 'decline' && proposal !== null}
          sending={decline.mutation.isPending}
          failed={
            !decline.mutation.isPending &&
            (decline.unanswered || (decline.mutation.isError && changedTitle === null))
          }
          online={online}
          proFirstName={visit.data.pro?.first_name ?? ''}
          declineLabel={proposal?.decline_label ?? ''}
          failedLabel={decline.unanswered ? noAnswer : stillStands(visit.data)}
          onConfirm={() => {
            if (proposal) decline.send({ proposalId: proposal.id });
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </View>
  );
}

/**
 * A change to the visit, sent as one intent with one key. What it changes travels with the request,
 * so a retry sends exactly what the tap meant, whatever the screen shows by then.
 *
 * - No answer came back: the request may have been saved. The intent and its key stay, and are sent
 *   again by the automatic retry or the next tap, so the API answers with the saved response.
 * - The API answered: it keeps no key for an error, so the next tap is a new intent with a new key.
 *   A 409 carries the visit as it is now, which replaces the one on screen.
 */
function useChange<Change, Result>(
  id: string,
  group: string | null,
  run: (change: Change, key: string) => Promise<Result>,
  { onDone, onClosed }: { onDone: (result: Result) => void; onClosed: (title: string) => void },
) {
  const intent = useRef<{ change: Change; key: string } | null>(null);
  const [unanswered, setUnanswered] = useState(false);
  const mutation = useMutation({
    mutationKey: group ? [group, id] : undefined,
    mutationFn: ({ change, key }: { change: Change; key: string }) => run(change, key),
    // A check of the visit already on its way would bring back the visit from before the change.
    onMutate: () => queryClient.cancelQueries({ queryKey: ['visit', id] }),
    onSuccess: (result) => {
      intent.current = null;
      setUnanswered(false);
      hapticConfirmed();
      onDone(result);
    },
    onError: (error) => {
      hapticFailed();
      if (!(error instanceof ApiError)) {
        setUnanswered(true);
        return;
      }
      intent.current = null;
      setUnanswered(false);
      if (error.visit) {
        queryClient.setQueryData(['visit', id], error.visit);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
        onClosed(error.title);
      }
    },
  });
  return {
    mutation,
    /** True while the last try got no answer: the intent is still open. */
    unanswered,
    /** Sends this change, or, after no answer, the intent still open with its key. */
    send: (change: Change) => {
      intent.current ??= { change, key: newIdempotencyKey() };
      mutation.mutate(intent.current);
    },
  };
}

/**
 * Row 5: the reason and note first, then the dates, then the deadline and what happens with no
 * answer. Every sentence is the API's, except the fixed words around its labels.
 */
function ProposalDetails({
  visit,
  proposal,
  picked,
  online,
  saving,
  busy,
  acceptLocked,
  pickLocked,
  declineLocked,
  failure,
  onPick,
  onAccept,
  onDecline,
}: {
  visit: Visit;
  proposal: Proposal;
  picked: string | null;
  online: boolean;
  saving: boolean;
  busy: boolean;
  acceptLocked: boolean;
  pickLocked: boolean;
  declineLocked: boolean;
  failure: string | null;
  onPick: (optionId: string) => void;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const find = (action: string) => ({
    allowed: visit.allowed_actions.includes(action),
    blocked: visit.blocked_actions.find((blocked) => blocked.action === action),
  });
  const accept = find('accept_proposal');
  const decline = find('decline_proposal');
  const pro = visit.pro?.first_name ?? '';
  const pickedOption = proposal.options.find((option) => option.id === picked);
  const moveLabel = saving
    ? 'Moving…'
    : pickedOption
      ? `Move to ${pickedOption.label}`
      : 'Pick a date first';

  return (
    <>
      <VisitTag visit={visit} />
      <Text style={styles.title} role="heading">
        {proposal.title}
      </Text>
      <Text style={styles.body}>
        <Text style={styles.strong}>{`${proposal.reason.label}.`}</Text>
        {proposal.note ? ` “${proposal.note}”` : null}
      </Text>
      <View style={styles.dates}>
        {accept.allowed && (
          <Text style={styles.label}>
            {proposal.options.length > 1
              ? `Pick one. ${pro} can come any of these days.`
              : `${pro} can come this day.`}
          </Text>
        )}
        <ProposalOptions
          options={proposal.options}
          picked={picked}
          disabled={busy || !online || pickLocked}
          onPick={accept.allowed ? onPick : undefined}
        />
      </View>
      {failure ? <Note tone="bad">{failure}</Note> : null}
      {(accept.allowed || accept.blocked) && (
        <Button
          label={moveLabel}
          variant="main"
          disabled={!accept.allowed || !pickedOption || busy || !online || acceptLocked}
          reason={accept.blocked?.label}
          onPress={onAccept}
        />
      )}
      {(decline.allowed || decline.blocked) && (
        <Button
          label="Ask for another pro"
          disabled={!decline.allowed || busy || !online || declineLocked}
          reason={decline.blocked?.label}
          onPress={onDecline}
        />
      )}
      <Text style={styles.small}>{`${proposal.expires_label} ${proposal.no_answer_label}`}</Text>
    </>
  );
}

function VisitDetails({
  visit,
  role,
  justMoved,
}: {
  visit: Visit;
  role: Role;
  justMoved: boolean;
}) {
  const sentence = noticeSentence(visit);
  const facts: [string, string][] =
    role === 'pro'
      ? [
          ['Customer', visit.customer?.name ?? ''],
          ['Service', visit.service],
          [`${visit.customer?.name ?? 'Customer'}’s window`, visit.window.label],
        ]
      : [
          ['Service', visit.service],
          ['Pro', visit.pro?.name ?? 'Not yet'],
          ...(visit.notice ? [] : [['Your window', visit.window.label] as [string, string]]),
        ];
  // Row 6, right after this session's move: the old date is joined to the new one, once.
  const move = justMoved && visit.last_move?.by === 'customer' ? visit.last_move : null;
  const date = (
    <Text style={styles.date} role="heading">
      {visit.scheduled_date.label}
    </Text>
  );

  let head;
  if (sentence) {
    // Row 7: the status first, then the date that stays, then the API's sentence and what to expect.
    head = (
      <>
        <VisitTag visit={visit} />
        {date}
        <Text style={styles.body}>{sentence}</Text>
        {visit.notice?.code === 'looking_for_pro' && (
          <Text style={styles.body}>
            You don’t have to do anything. The new pro’s name will show up here.
          </Text>
        )}
      </>
    );
  } else if (move) {
    head = (
      <>
        <MovedStitch from={move.from} to={move.to} play />
        <Text style={styles.title} role="heading">
          {`Done. ${visit.pro?.first_name ?? ''} is coming ${visit.scheduled_date.label}.`}
        </Text>
        <VisitTag visit={visit} />
      </>
    );
  } else {
    head = (
      <>
        {date}
        <VisitTag visit={visit} />
      </>
    );
  }

  return (
    <>
      {head}
      <View style={styles.card}>
        {facts.map(([term, value]) => (
          <View key={term} style={styles.fact}>
            <Text style={styles.term}>{term}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

/**
 * Only actions the API lists: allowed ones are buttons, blocked ones are greyed with the API's
 * reason. Changing the date has no screen yet, so it is never tappable here.
 */
function Actions({
  visit,
  online,
  personRequested,
  onAskPerson,
}: {
  visit: Visit;
  online: boolean;
  personRequested: boolean;
  onAskPerson: () => void;
}) {
  const find = (action: string) => ({
    allowed: visit.allowed_actions.includes(action),
    blocked: visit.blocked_actions.find((blocked) => blocked.action === action),
  });
  const change = find('change_date');
  const person = find('request_person');

  return (
    <>
      {(change.allowed || change.blocked) && (
        <Button label="Change the date" disabled reason={change.blocked?.label} />
      )}
      {personRequested ? (
        <>
          <Note tone="ok">Done. A person will read this. The visit stays as it is.</Note>
          <Button label="A person has this visit" variant="link" disabled />
        </>
      ) : (
        (person.allowed || person.blocked) && (
          <Button
            label="Ask for a person"
            // When nobody came, a person is the only way forward, so it is the main button.
            variant={visit.notice?.code === 'date_passed' ? 'main' : 'link'}
            disabled={!person.allowed || !online}
            reason={person.blocked?.label}
            onPress={onAskPerson}
          />
        )
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  column: { gap: space.lg },
  date: { ...type.display, color: colors.text },
  title: { ...type.title, color: colors.text },
  body: { ...type.body, color: colors.text },
  strong: { ...type.bodyStrong, color: colors.text },
  label: { ...type.label, color: colors.text },
  small: { ...type.small, color: colors.textMuted },
  dates: { gap: space.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  term: { ...type.body, color: colors.textMuted },
  value: { ...type.bodyStrong, color: colors.text, flexShrink: 1, textAlign: 'right' },
});
