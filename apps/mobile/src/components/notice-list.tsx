import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Notification } from '@/api/types';
import { Button } from '@/components/action-button';
import { Enter } from '@/components/enter';
import { Tag } from '@/components/screen-state';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The notices that ask the customer to pick a date. The others only tell what happened. */
const asks: ReadonlySet<Notification['code']> = new Set(['dates_offered', 'answer_reminder']);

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
 * The rest is news: the newest is in view, and the earlier ones are behind a button.
 */
export function NoticeList({ among }: { among: ReadonlySet<string> | null }) {
  const [all, setAll] = useState(false);
  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.listNotifications(),
    // Drawn only on the list, which can open anew with notices in the cache: ask again (#60).
    refetchOnMount: 'always',
  });
  const list = (notices.data?.data ?? []).filter(
    (notice) => !asks.has(notice.code) || (among !== null && !among.has(notice.visit_id)),
  );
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
