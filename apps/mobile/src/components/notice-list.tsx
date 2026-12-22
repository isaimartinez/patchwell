import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Notification, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { Enter } from '@/components/enter';
import { Tag } from '@/components/screen-state';
import { needsAnswer } from '@/components/visit-row';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The notices that ask the customer to pick a date. The others only tell what happened. */
const asks: ReadonlySet<Notification['code']> = new Set(['dates_offered', 'answer_reminder']);

/** The visits. When their refresh failed, `until` is when they were last right, by the device. */
type Loaded = { rows: readonly Visit[]; until: number | null };

/**
 * News that names the visit's date, and what the API says on the visit while that is still its date
 * (#71). Another change since then makes it false: a date someone moved again is not the visit's.
 * The server writes the news after the move it tells, so news from before the last move is older.
 */
const holds: Partial<Record<Notification['code'], (visit: Visit, at: string) => boolean>> = {
  pro_kept_date: ({ notice }) => notice?.code === 'pro_kept_date',
  moved_by_pro: ({ last_move: move }, at) => move?.by === 'pro' && !isBefore(at, move.at),
  customer_picked: ({ last_move: move }, at) =>
    move?.picked_offer === true && !isBefore(at, move.at),
};

const isBefore = (one: string, other: string) => Date.parse(one) < Date.parse(other);

/**
 * News that its own visit no longer agrees with (#71). While the visit waits for an answer, the news
 * is from before that. After a refresh that failed, the visits say nothing about news newer than them.
 */
function isOver(notice: Notification, { rows, until }: Loaded) {
  const visit = rows.find((row) => String(row.id) === notice.visit_id);
  if (!visit || (until !== null && Date.parse(notice.created_at) > until)) return false;
  return needsAnswer(visit) || holds[notice.code]?.(visit, notice.created_at) === false;
}

/**
 * The first page of the person's notices, newest first, as the API orders them: what the other
 * side did to a visit (#17). Each card draws the server's title and body.
 *
 * The visits matter more, so the notices never stand in their way: while they load, if they fail,
 * or offline with none loaded, nothing is drawn here.
 *
 * Its words never change, so a notice that asks for an answer still asks once the visit was answered
 * (#71). It is drawn only when its visit is not `among` the ones loaded: there, the visit itself says
 * what it needs now. `among` is null while the visits load, and such a notice waits for them.
 *
 * The rest is news: the newest is in view, and the earlier ones are behind a button. `now` are the
 * visits as they are now, which can say that a piece of news is over.
 */
export function NoticeList({ among, now }: { among: ReadonlySet<string> | null; now: Loaded }) {
  const [all, setAll] = useState(false);
  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.listNotifications(),
    // Drawn only on the list, which can open anew with notices in the cache: ask again (#60).
    refetchOnMount: 'always',
  });
  const list = (notices.data?.data ?? []).filter((notice, at, every) => {
    if (asks.has(notice.code)) return among !== null && !among.has(notice.visit_id);
    if (holds[notice.code]) {
      // It can stop being true, so it waits for the visits too. Only the last one names the date.
      const same = (one: Notification) =>
        one.code === notice.code && one.visit_id === notice.visit_id;
      if (among === null || every.findIndex(same) !== at) return false;
    }
    return !isOver(notice, now);
  });
  if (list.length === 0) return null;

  const [, ...earlier] = list.filter((notice) => !asks.has(notice.code));
  const shown = all ? list : list.filter((notice) => !earlier.includes(notice));
  const count = earlier.length;

  return (
    <View style={styles.list}>
      {shown.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} />
      ))}
      {count > 0 ? (
        <Button
          label={
            all ? 'Hide earlier notices' : `${count} earlier ${count === 1 ? 'notice' : 'notices'}`
          }
          variant="link"
          expanded={all}
          onPress={() => setAll(!all)}
        />
      ) : null}
    </View>
  );
}

function NoticeCard({ notice }: { notice: Notification }) {
  const { colors, elevation } = useTheme();
  return (
    <Enter style={[styles.card, { backgroundColor: colors.surface, boxShadow: elevation.card }]}>
      <Tag tone="off" label="Notice" />
      <Text style={[styles.title, { color: colors.text }]} role="heading">
        {notice.title}
      </Text>
      <Text style={[styles.body, { color: colors.text }]}>{notice.body}</Text>
    </Enter>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.lg },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  title: { ...type.heading },
  body: { ...type.body },
});
