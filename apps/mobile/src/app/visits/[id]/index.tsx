import { useIsMutating, useMutationState, useQuery } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError } from '@/api/client';
import type { Proposal, Role, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { AskPersonSheet } from '@/components/ask-person-sheet';
import { VisitBlocks } from '@/components/blocks';
import { DeclineSheet } from '@/components/decline-sheet';
import { Enter } from '@/components/enter';
import { AssistantMark } from '@/components/monogram';
import { needsSignal, OfflineBanner } from '@/components/offline-banner';
import { MovedByProHead, ProVisit } from '@/components/pro-visit';
import { DayStrip } from '@/components/day-strip';
import { LoadFailed, Note } from '@/components/screen-state';
import { LinksGroup } from '@/components/glass';
import { FloatingBar, TopBar } from '@/components/top-bar';
import { type Fact, VisitFacts } from '@/components/visit-facts';
import { VisitHead } from '@/components/visit-head';
import { noticeSentence, tagOf, windowHolds } from '@/components/visit-row';
import { hapticPicked } from '@/haptics';
import { couldNotRefresh, queryClient, useOnline, waitsForSignal } from '@/query';
import { useSession } from '@/session';
import { colors, space, type } from '@/theme/tokens';
import { paneColumn, useWide } from '@/theme/use-wide';
import { takeJustMoved } from '@/visits/just-moved';
import { noAnswer, stillStands, useChange } from '@/visits/use-change';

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

/** What the list and the notices show of a visit: its status and its notice, in the API's words. */
function statusOf(visit: Visit) {
  return JSON.stringify([visit.status, visit.status_label, visit.notice]);
}

/** The visits and the notices, asked for again after a visit changed on the server. */
function refreshLists() {
  void queryClient.invalidateQueries({ queryKey: ['visits'] });
  void queryClient.invalidateQueries({ queryKey: ['notifications'] });
}

/** The API's answer for a visit that is missing or no longer the reader's. */
function notFound(error: unknown) {
  return error instanceof ApiError && error.status === 404;
}

/** One visit, drawn only from what the API sent. The API says which actions exist and why not. */
export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const role = useSession()?.user.role ?? 'customer';
  const online = useOnline();
  const wide = useWide();
  // While an answer or a withdraw is saving, a check could only bring back the visit from before it.
  const answering =
    useIsMutating({ mutationKey: ['answer', id] }) +
      useIsMutating({ mutationKey: ['withdraw', id] }) >
    0;
  // One move at a time: a move still on its way would be followed by a second with its own key.
  const moving = useIsMutating({ mutationKey: ['move', id] }) > 0;
  // The pro's withdraw answered 404: the visit left their list (the customer asked for another pro).
  const lostOnWithdraw = useMutationState({
    filters: { mutationKey: ['withdraw', id] },
    select: (mutation) => mutation.state.error,
  }).some(notFound);
  const visit = useQuery({
    queryKey: ['visit', id],
    queryFn: () => api.getVisit(id),
  });
  // A 404 wins over the visit kept from before it: what is left is no longer this reader's.
  const gone = lostOnWithdraw || notFound(visit.error);
  // A visit that is gone, or whose status or notice changed on screen (a check, a 409), changed on
  // the server: its row in the list is old, and a notice may say why. Both are asked for again.
  const shown = visit.data ? statusOf(visit.data) : null;
  const lastShown = useRef<string | null>(null);
  useEffect(() => {
    const before = lastShown.current;
    lastShown.current = shown ?? before;
    if (gone || (before !== null && shown !== null && shown !== before)) refreshLists();
  }, [gone, shown]);
  const proposal = answerable(visit.data, role);

  // The tag is still when the screen opens. Once its label changes on screen, each new label fades in.
  const tagLabel = visit.data ? tagOf(visit.data).label : null;
  const [seenTag, setSeenTag] = useState(tagLabel);
  const [tagChanged, setTagChanged] = useState(false);
  if (tagLabel !== seenTag) {
    setSeenTag(tagLabel);
    if (seenTag !== null) setTagChanged(true);
  }

  const [sheet, setSheet] = useState<Sheet>(null);
  // The sheet asks about a proposal: with none left to answer it is closed, not only out of sight, or
  // the pro's next dates would open it again.
  if (sheet === 'decline' && proposal === null) setSheet(null);
  // Why the last tap changed nothing, and the offer that was open by then: new dates start clean.
  const [closed, setClosed] = useState<{ title: string; offer: string | null } | null>(null);
  const changedTitle =
    closed && (proposal === null || proposal.id === closed.offer) ? closed.title : null;
  const [picked, setPicked] = useState<string | null>(null);
  const [justMoved, setJustMoved] = useState(false);
  // Back from the picker with the visit it moved: the stitch plays as the visit comes into view.
  // Each return asks again, so back from the picker without a move, "Done" is gone: once per move.
  useFocusEffect(
    useCallback(() => {
      setJustMoved(takeJustMoved(id));
    }, [id]),
  );

  /** A 409 sends the visit as it is now: draw it, and say why nothing changed. */
  const showClosed = (title: string) => {
    const now = queryClient.getQueryData<Visit>(['visit', id]);
    setClosed({ title, offer: answerable(now, role)?.id ?? null });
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
  // The pro offered again, so the offer before it is closed: what was sent about it is over, and an
  // answer that was never heard back must not lock the new dates.
  const { forget: forgetAccept } = accept;
  const { forget: forgetDecline } = decline;
  const offer = proposal?.id ?? null;
  const lastOffer = useRef<string | null>(null);
  useEffect(() => {
    if (offer === null) return;
    if (lastOffer.current !== null && lastOffer.current !== offer) {
      forgetAccept();
      forgetDecline();
    }
    lastOffer.current = offer;
  }, [offer, forgetAccept, forgetDecline]);
  // An answer that got no answer back stays the intent: the date and the other answer are locked
  // until the API answers it, so a retry can never become a different request.
  const locked = accept.unanswered || decline.unanswered;
  const pickedOption = proposal?.options.find((option) => option.id === picked) ?? null;

  const actions = visit.data && (
    <Actions
      visit={visit.data}
      online={online}
      moving={moving}
      personRequested={handoff.mutation.isSuccess}
      onAskPerson={() => {
        handoff.mutation.reset();
        setClosed(null);
        setSheet('person');
      }}
    />
  );

  let body;
  if (gone) {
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
  } else if (visit.data) {
    body = (
      <Enter kind="fade" style={styles.column}>
        {changedTitle ? <Note tone="bad">{changedTitle}</Note> : null}
        {proposal ? (
          <ProposalDetails
            visit={visit.data}
            proposal={proposal}
            fadeTag={tagChanged}
            picked={pickedOption?.id ?? null}
            online={online}
            saving={accept.mutation.isPending}
            busy={answering}
            acceptLocked={decline.unanswered}
            pickLocked={locked}
            declineLocked={accept.unanswered}
            failure={
              accept.mutation.isPending || decline.unanswered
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
              setClosed(null);
              accept.send({ proposalId: proposal.id, optionId: pickedOption.id });
            }}
            onDecline={() => {
              if (!decline.unanswered) decline.mutation.reset();
              setClosed(null);
              setSheet('decline');
            }}
          />
        ) : role === 'pro' ? (
          <ProVisit
            id={id}
            visit={visit.data}
            justMoved={justMoved}
            online={online}
            moving={moving}
          />
        ) : (
          <VisitDetails visit={visit.data} justMoved={justMoved} fadeTag={tagChanged} />
        )}
        {actions}
      </Enter>
    );
  } else if (waitsForSignal(visit, online)) {
    body = <Note tone="off">You’re offline. This visit shows up when you have signal.</Note>;
  } else if (visit.isPending) {
    body = <VisitBlocks label="Loading this visit" />;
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
        <ScrollView
          contentContainerStyle={styles.scroll}
          stickyHeaderIndices={wide ? undefined : [0]}
        >
          {/* On a wide web window the list is in view, so there is nothing to go back to (#71). */}
          {wide ? (
            <View style={styles.top} />
          ) : (
            <FloatingBar>
              <TopBar
                back={{
                  label: 'Visits',
                  onPress: () => (router.canGoBack() ? router.back() : router.replace('/visits')),
                }}
              />
            </FloatingBar>
          )}
          <OfflineBanner updatedAt={visit.dataUpdatedAt} />
          {!gone && couldNotRefresh(visit) ? (
            <LoadFailed
              message="We couldn’t refresh this visit."
              onRetry={() => void visit.refetch()}
            />
          ) : null}
          {body}
        </ScrollView>
      </SafeAreaView>
      <AskPersonSheet
        visible={sheet === 'person'}
        sending={handoff.mutation.isPending}
        failed={handoff.mutation.isError && changedTitle === null}
        online={online}
        withChat={visit.data?.allowed_actions.includes('message_assistant') ?? false}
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
 * Row 5: the reason and note first, then the dates, then the deadline and what happens with no
 * answer. Every sentence is the API's, except the fixed words around its labels.
 */
function ProposalDetails({
  visit,
  proposal,
  fadeTag,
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
  /** The status changed on screen: its new label fades in. */
  fadeTag: boolean;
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
      <VisitHead
        visit={visit}
        fadeTag={fadeTag}
        tagFirst
        title={proposal.title}
        body={[
          <Fragment key="why">
            <Text style={styles.strong}>{`${proposal.reason.label}.`}</Text>
            {proposal.note ? ` “${proposal.note}”` : null}
          </Fragment>,
        ]}
      />
      <View style={styles.dates}>
        {accept.allowed && (
          <Text style={styles.label}>
            {proposal.options.length > 1
              ? `${acceptLocked ? '' : 'Pick one. '}${pro} can come any of these days.`
              : `${pro} can come this day.`}
          </Text>
        )}
        <DayStrip
          booked={visit.scheduled_date}
          window={{ ...visit.window, name: 'Your window' }}
          options={proposal.options}
          picked={picked}
          disabled={busy || !online || pickLocked}
          onPick={accept.allowed ? onPick : undefined}
        />
      </View>
      {failure ? <Note tone="bad">{failure}</Note> : null}
      {acceptLocked ? (
        <Note tone="bad">
          We didn’t hear back about another pro, so the dates are locked. Tap “Ask for another pro”
          to send it again.
        </Note>
      ) : accept.allowed || accept.blocked ? (
        <Button
          label={moveLabel}
          variant="main"
          disabled={!accept.allowed || !pickedOption || busy || !online || acceptLocked}
          reason={accept.blocked?.label ?? (online || busy ? undefined : needsSignal)}
          onPress={onAccept}
        />
      ) : null}
      {(decline.allowed || decline.blocked) && (
        <Button
          label="Ask for another pro"
          disabled={!decline.allowed || busy || !online || declineLocked}
          reason={
            decline.blocked?.label ?? (acceptLocked && !online && !busy ? needsSignal : undefined)
          }
          onPress={onDecline}
        />
      )}
      <Text style={styles.small}>{`${proposal.expires_label} ${proposal.no_answer_label}`}</Text>
    </>
  );
}

/**
 * The customer's visit. The pro's is in `ProVisit`. With `fadeTag`, the status changed on screen
 * (a check, a 409, an answer) and its new label fades in.
 */
function VisitDetails({
  visit,
  justMoved,
  fadeTag,
}: {
  visit: Visit;
  justMoved: boolean;
  fadeTag: boolean;
}) {
  const sentence = noticeSentence(visit);
  const facts: Fact[] = [
    ['Service', visit.service],
    visit.pro ? ['Pro', visit.pro.name, true] : ['Pro', 'Not yet'],
    ...(windowHolds(visit) ? [['Your window', visit.window.label] as Fact] : []),
  ];
  // Row 6, right after this session's move: the old date is joined to the new one, once.
  const move = justMoved && visit.last_move?.by === 'customer' ? visit.last_move : null;
  // Row 3: the pro moved it.
  const byPro = visit.last_move?.by === 'pro' ? visit.last_move : null;

  let head;
  if (sentence) {
    // Row 7: the status first, then the date that stays, then the API's sentence and what to expect.
    const looking = 'You don’t have to do anything. The new pro’s name will show up here.';
    head = (
      <VisitHead
        visit={visit}
        fadeTag={fadeTag}
        tagFirst
        body={visit.notice?.code === 'looking_for_pro' ? [sentence, looking] : [sentence]}
      />
    );
  } else if (move) {
    head = (
      <VisitHead
        visit={visit}
        fadeTag={fadeTag}
        move={{ ...move, play: true }}
        title={`Done. ${visit.pro?.first_name ?? ''} is coming ${visit.scheduled_date.label}.`}
      />
    );
  } else if (byPro) {
    head = <MovedByProHead visit={visit} move={byPro} fadeTag={fadeTag} />;
  } else {
    head = <VisitHead visit={visit} fadeTag={fadeTag} />;
  }

  return (
    <>
      {head}
      <VisitFacts facts={facts} />
    </>
  );
}

/**
 * Only actions the API lists: allowed ones are buttons, blocked ones are greyed with the API's
 * reason. Changing the date opens the picker, and writing to the assistant opens the chat.
 */
function Actions({
  visit,
  online,
  moving,
  personRequested,
  onAskPerson,
}: {
  visit: Visit;
  online: boolean;
  /** A move from the picker is still on its way. */
  moving: boolean;
  personRequested: boolean;
  onAskPerson: () => void;
}) {
  const find = (action: string) => ({
    allowed: visit.allowed_actions.includes(action),
    blocked: visit.blocked_actions.find((blocked) => blocked.action === action),
  });
  const change = find('change_date');
  const person = find('request_person');
  const assistant = visit.allowed_actions.includes('message_assistant');
  // When nobody came, a person is the only way forward, so it is the main button, out of the links.
  const personIsMain = visit.notice?.code === 'date_passed';
  const askPerson = (person.allowed || person.blocked) && (
    <Button
      label="Ask for a person"
      variant={personIsMain ? 'main' : 'link'}
      disabled={!person.allowed || !online}
      reason={person.blocked?.label}
      onPress={onAskPerson}
    />
  );

  return (
    <>
      {(change.allowed || change.blocked) && (
        <Button
          label="Change the date"
          disabled={!change.allowed || !online || moving}
          reason={change.blocked?.label}
          onPress={() =>
            router.push({ pathname: '/visits/[id]/move', params: { id: String(visit.id) } })
          }
        />
      )}
      {/* The assistant is a button of its own, with its mark, not a link (#64). */}
      {assistant && (
        <Button
          label="Write to the assistant"
          icon={<AssistantMark />}
          disabled={!online}
          onPress={() =>
            router.push({ pathname: '/visits/[id]/assistant', params: { id: String(visit.id) } })
          }
        />
      )}
      {personRequested && (
        <Note tone="ok">Done. A person will read this. The visit stays as it is.</Note>
      )}
      {!personRequested && personIsMain && askPerson}
      {/* The links float as one pane of glass (identity.md, "Glass layer"). */}
      <LinksGroup>
        {personRequested ? (
          <Button label="A person has this visit" variant="link" disabled />
        ) : (
          !personIsMain && askPerson
        )}
      </LinksGroup>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { ...paneColumn, gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  column: { gap: space.lg },
  top: { height: space.sm },
  date: { ...type.display, color: colors.text },
  title: { ...type.title, color: colors.text },
  body: { ...type.body, color: colors.text },
  strong: { ...type.bodyStrong },
  label: { ...type.label, color: colors.text },
  small: { ...type.small, color: colors.textMuted },
  dates: { gap: space.sm },
});
