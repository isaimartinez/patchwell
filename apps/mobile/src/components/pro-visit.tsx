import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { LastMove, Proposal, Visit, VisitActionName } from '@/api/types';
import { Button } from '@/components/action-button';
import { MovedStitch } from '@/components/moved-stitch';
import { ProposalOptions } from '@/components/proposal-options';
import { Note } from '@/components/screen-state';
import { headingDate, noticeSentence, tagOf, VisitTag } from '@/components/visit-row';
import { VisitFacts } from '@/components/visit-facts';
import { queryClient } from '@/query';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { noAnswer, stillStandsForPro, useChange } from '@/visits/use-change';

/** The pro's two ways to change the date (#17). Either one opens "When can you come?". */
const reschedule: readonly VisitActionName[] = ['move_inside_window', 'propose_dates'];

/**
 * The pro's offer while it waits for the customer: "Dates sent" (row 5). The API says so by letting
 * the pro take the dates back, or with its notice that the customer is answering. A pending offer
 * past its deadline has neither, and reads closed.
 */
export function waitingOffer(visit: Visit | undefined): Proposal | null {
  if (!visit?.proposal) return null;
  const waiting =
    visit.allowed_actions.includes('withdraw_proposal') || visit.notice?.code === 'answer_needed';
  return waiting ? visit.proposal : null;
}

/**
 * One visit as the pro sees it: the date, the last move or the dates sent, the status, the
 * customer's facts, and the ways to change it. Every word about the visit is the API's; the app
 * only says who did what.
 */
export function ProVisit({
  id,
  visit,
  justMoved,
  online,
  moving,
}: {
  id: string;
  visit: Visit;
  /** The pro moved it from the picker in this session and the screen is showing it for the first time. */
  justMoved: boolean;
  online: boolean;
  /** A move or an offer from the picker is still on its way. */
  moving: boolean;
}) {
  const { colors } = useTheme();
  const text = { color: colors.text };
  const customer = visit.customer;
  const last = visit.last_move;
  const sentence = noticeSentence(visit);
  const offer = waitingOffer(visit);

  // The tag is still when the screen opens. Once its label changes on screen (the offer, the
  // withdraw, a check), each new label fades in.
  const { label: tagLabel } = tagOf(visit);
  const [seenTag, setSeenTag] = useState(tagLabel);
  const [tagChanged, setTagChanged] = useState(false);
  if (tagLabel !== seenTag) {
    setSeenTag(tagLabel);
    setTagChanged(true);
  }

  // Each note belongs to the visit it was written about. The query keeps the same object while a
  // check brings back the same visit, so a note goes away as soon as the visit on screen changes:
  // a check, a move from the picker, or the visit a 409 sent being replaced.
  const [closed, setClosed] = useState<{ title: string; of: Visit | undefined } | null>(null);
  const [sentWith, setSentWith] = useState<Visit | null>(null);
  const withdraw = useChange(
    id,
    'withdraw',
    (proposalId: string, key) => api.withdrawProposal(proposalId, key),
    {
      onDone: (now) => {
        queryClient.setQueryData(['visit', id], now);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
      },
      // The visit the 409 sent is already in the cache: the title belongs to that one.
      onClosed: (title) => setClosed({ title, of: queryClient.getQueryData<Visit>(['visit', id]) }),
    },
  );
  const closedTitle = closed?.of === visit ? closed.title : null;
  const failure =
    withdraw.mutation.isPending || sentWith !== visit
      ? null
      : withdraw.unanswered
        ? noAnswer
        : withdraw.mutation.isError && closedTitle === null
          ? stillStandsForPro(visit)
          : null;
  const notes = (
    <>
      {closedTitle ? <Note tone="bad">{closedTitle}</Note> : null}
      {failure ? <Note tone="bad">{failure}</Note> : null}
    </>
  );
  const facts = (
    <VisitFacts
      facts={[
        ['Customer', customer?.name ?? '', Boolean(customer)],
        ['Service', visit.service],
        [`${customer?.name ?? 'Customer'}’s window`, visit.window.label],
      ]}
    />
  );

  if (offer) {
    // Row 5: the dates wait for the customer. Nothing moved, so the date still stands.
    const allowed = visit.allowed_actions.includes('withdraw_proposal');
    const blocked = visit.blocked_actions.find((entry) => entry.action === 'withdraw_proposal');
    const label = offer.withdraw_label ?? `I can make ${visit.scheduled_date.label} after all`;
    return (
      <>
        <VisitTag visit={visit} fade={tagChanged} />
        <Text style={[styles.title, text]} role="heading">
          {offer.title}
        </Text>
        {notes}
        <View style={styles.dates}>
          <Text style={[styles.label, text]}>You offered</Text>
          <ProposalOptions options={offer.options} picked={null} disabled />
        </View>
        <Text style={[styles.small, { color: colors.textMuted }]}>
          {`${offer.expires_label} ${offer.no_answer_label}`}
        </Text>
        {facts}
        {(allowed || blocked) && (
          <Button
            label={withdraw.mutation.isPending ? 'Taking them back…' : label}
            disabled={!allowed || !online || withdraw.mutation.isPending}
            reason={blocked?.label}
            onPress={() => {
              setClosed(null);
              setSentWith(visit);
              withdraw.send(offer.id);
            }}
          />
        )}
      </>
    );
  }

  let head;
  if (sentence) {
    head = (
      <>
        <VisitTag visit={visit} fade={tagChanged} />
        <Text style={[styles.date, text]} role="heading">
          {headingDate(visit.scheduled_date.label)}
        </Text>
        <Text style={[styles.body, text]}>{sentence}</Text>
      </>
    );
  } else if (last?.by === 'pro') {
    // Row 3: the pro's own move. Right after it, the stitch plays and says it is done, once.
    head = (
      <>
        <MovedStitch key={last.at} from={last.from} to={last.to} play={justMoved} />
        <Text style={[styles.title, text]} role="heading">
          {justMoved
            ? `Done. You moved it to ${visit.scheduled_date.label}.`
            : `You moved it to ${last.to.label}`}
        </Text>
        {justMoved && (
          <Text style={[styles.body, text]}>{`${customer?.first_name ?? ''} was told why.`}</Text>
        )}
        <VisitTag visit={visit} fade={tagChanged} />
      </>
    );
  } else if (last?.by === 'customer') {
    // Row 6 when the API says the customer picked one of the pro's dates, row 4 for any move of
    // their own, even with the accepted offer still the latest. Drawn still: the pro did not move it.
    const verb = last.picked_offer ? 'picked' : 'moved it to';
    head = (
      <>
        <MovedStitch from={last.from} to={last.to} play={false} />
        <Text style={[styles.title, text]} role="heading">
          {`${customer?.first_name ?? ''} ${verb} ${last.to.label}`}
        </Text>
        <Text style={[styles.body, text]}>{`${last.from.label} is off your list.`}</Text>
        <VisitTag visit={visit} fade={tagChanged} />
      </>
    );
  } else {
    // With nothing else to say, an offer that no longer waits says what it was, in the API's words:
    // one past its deadline reads "You offered other days for …".
    head = (
      <>
        <Text style={[styles.date, text]} role="heading">
          {headingDate(visit.scheduled_date.label)}
        </Text>
        {visit.proposal ? <Text style={[styles.body, text]}>{visit.proposal.title}</Text> : null}
        <VisitTag visit={visit} fade={tagChanged} />
      </>
    );
  }

  return (
    <>
      {notes}
      {head}
      {facts}
      <CantMake visit={visit} online={online} moving={moving} />
    </>
  );
}

/**
 * "I can't make …": open while the API allows either way to change the date, greyed when it blocks
 * both. The API's first reason shows under it, so with one way blocked it says why that way is gone.
 * When it lists neither, there is no button.
 */
function CantMake({ visit, online, moving }: { visit: Visit; online: boolean; moving: boolean }) {
  const allowed = visit.allowed_actions.some((action) =>
    reschedule.includes(action as VisitActionName),
  );
  const blocked = visit.blocked_actions.find((entry) =>
    reschedule.includes(entry.action as VisitActionName),
  );
  if (!allowed && !blocked) return null;

  return (
    <Button
      label={`I can’t make ${visit.scheduled_date.label}`}
      disabled={!allowed || !online || moving}
      reason={blocked?.label}
      onPress={() =>
        router.push({ pathname: '/visits/[id]/reschedule', params: { id: String(visit.id) } })
      }
    />
  );
}

/**
 * Row 3 for the customer: the pro moved the visit. Drawn still, with the pro's reason and note, and
 * "still inside your window" only when the API says the new date is. With `fadeTag`, the status
 * changed on screen and its new label fades in.
 */
export function MovedByProHead({
  visit,
  move,
  fadeTag = false,
}: {
  visit: Visit;
  move: LastMove;
  fadeTag?: boolean;
}) {
  const { colors } = useTheme();
  const text = { color: colors.text };
  return (
    <>
      <MovedStitch from={move.from} to={move.to} play={false} />
      <Text style={[styles.title, text]} role="heading">
        {`${visit.pro?.first_name ?? ''} moved it to ${move.to.label}`}
      </Text>
      <Text style={[styles.body, text]}>
        {move.inside_window ? `${move.to.label} is still inside your window. ` : null}
        {move.reason ? <Text style={styles.strong}>{`${move.reason.label}.`}</Text> : null}
        {move.note ? ` “${move.note}”` : null}
      </Text>
      <VisitTag visit={visit} fade={fadeTag} />
    </>
  );
}

const styles = StyleSheet.create({
  date: { ...type.display },
  title: { ...type.title },
  body: { ...type.body },
  strong: { ...type.bodyStrong },
  label: { ...type.label },
  small: { ...type.small },
  dates: { gap: space.sm },
});
