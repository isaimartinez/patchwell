import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import type { LastMove, Visit, VisitActionName } from '@/api/types';
import { Button } from '@/components/action-button';
import { MovedStitch } from '@/components/moved-stitch';
import { noticeSentence, VisitTag } from '@/components/visit-row';
import { VisitFacts } from '@/components/visit-facts';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The pro's two ways to change the date (#17). Either one opens "When can you come?". */
const reschedule: readonly VisitActionName[] = ['move_inside_window', 'propose_dates'];

/**
 * One visit as the pro sees it: the date or the last move, the status, the customer's facts and
 * "I can't make …". Every word about the visit is the API's; the app only says who did what.
 */
export function ProVisit({
  visit,
  justMoved,
  online,
  moving,
}: {
  visit: Visit;
  /** The pro moved it from the picker in this session and the screen is showing it for the first time. */
  justMoved: boolean;
  online: boolean;
  /** A move from the picker is still on its way. */
  moving: boolean;
}) {
  const { colors } = useTheme();
  const text = { color: colors.text };
  const customer = visit.customer;
  const last = visit.last_move;
  const sentence = noticeSentence(visit);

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
    // Row 4: the customer moved it. Drawn still, since the pro did not just make the change.
    head = (
      <>
        <MovedStitch from={last.from} to={last.to} play={false} />
        <Text style={[styles.title, text]} role="heading">
          {`${customer?.first_name ?? ''} moved it to ${visit.scheduled_date.label}`}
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
      {head}
      <VisitFacts
        facts={[
          ['Customer', customer?.name ?? ''],
          ['Service', visit.service],
          [`${customer?.name ?? 'Customer'}’s window`, visit.window.label],
        ]}
      />
      <CantMake visit={visit} online={online} moving={moving} />
    </>
  );
}

/**
 * "I can't make …": open while the API allows either way to change the date. When it blocks both,
 * it stays greyed with the API's first reason. When it lists neither, there is no button.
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
      reason={allowed ? undefined : blocked?.label}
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
});
