import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { LastMove, Proposal, Visit, VisitActionName } from '@/api/types';
import { Button } from '@/components/action-button';
import { MovedStitch } from '@/components/moved-stitch';
import { ProposalOptions } from '@/components/proposal-options';
import { Note } from '@/components/screen-state';
import { noticeSentence, VisitTag } from '@/components/visit-row';
import { VisitFacts } from '@/components/visit-facts';
import { queryClient } from '@/query';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { noAnswer, stillStandsForPro, useChange } from '@/visits/use-change';

/** The pro's two ways to change the date (#17). Either one opens "When can you come?". */
const reschedule: readonly VisitActionName[] = ['move_inside_window', 'propose_dates'];

/** The pro's offer while it waits for the customer: "Dates sent" (row 5). */
export function waitingOffer(visit: Visit | undefined): Proposal | null {
  return visit?.proposal?.status === 'pending' ? visit.proposal : null;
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
  // A 409 sent the visit as it is now: it is drawn, and its title says why nothing changed.
  const [closedTitle, setClosedTitle] = useState<string | null>(null);

  const withdraw = useChange(
    id,
    'withdraw',
    (proposalId: string, key) => api.withdrawProposal(proposalId, key),
    {
      onDone: (now) => {
        queryClient.setQueryData(['visit', id], now);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
      },
      onClosed: (title) => setClosedTitle(title),
    },
  );
  const failure = withdraw.mutation.isPending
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
        ['Customer', customer?.name ?? ''],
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
        <VisitTag visit={visit} />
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
              setClosedTitle(null);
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
        <VisitTag visit={visit} />
        <Text style={[styles.date, text]} role="heading">
          {visit.scheduled_date.label}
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
        <VisitTag visit={visit} />
      </>
    );
  } else if (last?.by === 'customer') {
    // Row 6 when the customer picked one of the pro's dates, row 4 when they moved it themselves.
    // Drawn still, since the pro did not just make the change.
    const verb = visit.proposal?.status === 'accepted' ? 'picked' : 'moved it to';
    head = (
      <>
        <MovedStitch from={last.from} to={last.to} play={false} />
        <Text style={[styles.title, text]} role="heading">
          {`${customer?.first_name ?? ''} ${verb} ${last.to.label}`}
        </Text>
        <Text style={[styles.body, text]}>{`${last.from.label} is off your list.`}</Text>
        <VisitTag visit={visit} />
      </>
    );
  } else {
    head = (
      <>
        <Text style={[styles.date, text]} role="heading">
          {visit.scheduled_date.label}
        </Text>
        <VisitTag visit={visit} />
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
 * "still inside your window" only when the API says the new date is.
 */
export function MovedByProHead({ visit, move }: { visit: Visit; move: LastMove }) {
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
      <VisitTag visit={visit} />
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
