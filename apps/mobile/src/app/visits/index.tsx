import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { Role } from '@/api/types';
import { VisitRowBlocks } from '@/components/blocks';
import { Enter } from '@/components/enter';
import { NoticeList } from '@/components/notice-list';
import { OfflineBanner } from '@/components/offline-banner';
import { EmptyCard, LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { VisitRow } from '@/components/visit-row';
import { queryClient, useOnline, waitsForSignal } from '@/query';
import { useSession } from '@/session';
import { colors, space, type } from '@/theme/tokens';

const empty: Record<Role, { title: string; body: string }> = {
  customer: {
    title: 'No visits booked',
    body: 'When one is booked, its date and your pro show up here.',
  },
  pro: { title: 'No visits yet', body: 'New ones show up here with the customer’s window.' },
};

/** The signed-in person's visits, next date first, as the API orders them. */
export default function Visits() {
  const role = useSession()?.user.role ?? 'customer';
  const online = useOnline();
  const visits = useInfiniteQuery({
    queryKey: ['visits'],
    queryFn: ({ pageParam }) => api.listVisits(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
    // "Back to your visits" opens the list anew, with the rows still in the cache: ask again (#60).
    refetchOnMount: 'always',
  });
  const rows = visits.data?.pages.flatMap((page) => page.data) ?? [];
  // The list stays mounted under a visit, and the other side can change things meanwhile: each
  // return asks for the visits and the notices again. The first opening already asks (#60).
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!opened.current) {
        opened.current = true;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['visits'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }, []),
  );

  const header = (
    <View style={styles.header}>
      <TopBar
        right={{
          label: 'Sign out',
          // Signing out revokes the token on the server, so it waits for signal.
          disabled: !online,
          onPress: () => void api.signOut().catch(() => {}),
        }}
      />
      <Text style={styles.title} role="heading">
        Your visits
      </Text>
      <OfflineBanner updatedAt={visits.dataUpdatedAt} />
      <NoticeList />
    </View>
  );

  let body = null;
  if (waitsForSignal(visits, online)) {
    body = <Note tone="off">You’re offline. Your visits show up when you have signal.</Note>;
  } else if (visits.isPending) {
    body = <VisitRowBlocks label="Loading your visits" />;
  } else if (visits.isError && rows.length === 0) {
    body = (
      <LoadFailed
        message="We couldn’t load your visits. Nothing about them has changed."
        onRetry={() => void visits.refetch()}
      />
    );
  } else if (rows.length === 0) {
    body = <EmptyCard {...empty[role]} />;
  }

  // With rows loaded, a failed refresh or next page keeps them and says so, under or over them.
  const refreshFailed = visits.isRefetchError && rows.length > 0;
  const moreFailed = visits.isFetchNextPageError;

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        testID="visit-list"
        contentContainerStyle={styles.list}
        data={rows}
        keyExtractor={(visit) => String(visit.id)}
        ListHeaderComponent={
          <>
            {header}
            {body}
            {refreshFailed && (
              <LoadFailed
                message="We couldn’t refresh your visits."
                onRetry={() => void visits.refetch()}
              />
            )}
          </>
        }
        renderItem={({ item }) => (
          <Enter>
            <VisitRow
              visit={item}
              role={role}
              onPress={() =>
                router.push({ pathname: '/visits/[id]', params: { id: String(item.id) } })
              }
            />
          </Enter>
        )}
        ListFooterComponent={
          visits.isFetchingNextPage ? (
            <VisitRowBlocks label="Loading more visits" />
          ) : moreFailed ? (
            <LoadFailed
              message="We couldn’t load more visits."
              onRetry={() => void visits.fetchNextPage()}
            />
          ) : undefined
        }
        onEndReached={() => {
          if (visits.hasNextPage && !visits.isFetchingNextPage) void visits.fetchNextPage();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  header: { gap: space.lg },
  title: { ...type.title, color: colors.text },
});
