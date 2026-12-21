import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Notification } from '@/api/types';
import { Enter } from '@/components/enter';
import { Tag } from '@/components/screen-state';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The first page of the person's notices, newest first, as the API orders them: what the other
 * side did to a visit (#17). Each card draws the server's title and body.
 *
 * The visits matter more, so the notices never stand in their way: while they load, if they fail,
 * or offline with none loaded, nothing is drawn here.
 */
export function NoticeList() {
  const notices = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.listNotifications(),
    // Drawn only on the list, which can open anew with notices in the cache: ask again (#60).
    refetchOnMount: 'always',
  });
  const list = notices.data?.data ?? [];
  if (list.length === 0) return null;

  return (
    <View style={styles.list}>
      {list.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} />
      ))}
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
