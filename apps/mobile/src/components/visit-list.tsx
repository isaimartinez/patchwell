import { useInfiniteQuery } from '@tanstack/react-query';
import { router, useFocusEffect, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import type { Role, Visit } from '@/api/types';
import { AssistantTray } from '@/components/assistant-tray';
import { VisitRowBlocks } from '@/components/blocks';
import { Enter } from '@/components/enter';
import { NoticeList } from '@/components/notice-list';
import { OfflineBanner } from '@/components/offline-banner';
import { EmptyCard, LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { AnswerCard, needsAnswer, VisitRow } from '@/components/visit-row';
import { couldNotRefresh, queryClient, useOnline, waitsForSignal } from '@/query';
import { useSession } from '@/session';
import { colors, space, type } from '@/theme/tokens';
import { useDateMoves } from '@/visits/use-date-moves';

const empty: Record<Role, { title: string; body: string }> = {
  customer: {
    title: 'No visits booked',
    body: 'When one is booked, its date and your pro show up here.',
  },
  pro: { title: 'No visits yet', body: 'New ones show up here with the customer’s window.' },
};

/** The signed-in person's visits, next date first, as the API orders them. */
export function useVisits() {
  const visits = useInfiniteQuery({
    queryKey: ['visits'],
    queryFn: ({ pageParam }) => api.listVisits(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.next_cursor,
    // "Back to your visits" opens the list anew, with the rows still in the cache: ask again (#60).
    refetchOnMount: 'always',
  });
  return { ...visits, rows: visits.data?.pages.flatMap((page) => page.data) ?? [] };
}

function refreshLists() {
  void queryClient.invalidateQueries({ queryKey: ['visits'] });
  void queryClient.invalidateQueries({ queryKey: ['notifications'] });
}

/** The API's own words for a visit that is over: its final statuses, and a date that passed. */
const over = (visit: Visit) =>
  visit.status === 'completed' ||
  visit.status === 'cancelled' ||
  visit.notice?.code === 'date_passed';

/**
 * The visits that need no answer, in their groups (#71). Each keeps the API's order, and an empty
 * one is left out.
 */
const groups: { title: string; holds: (visit: Visit) => boolean }[] = [
  { title: 'Coming up', holds: (visit) => !over(visit) },
  { title: 'Earlier', holds: over },
];

/** The rows in their groups, and the title over the first row of each. */
function grouped(rows: Visit[]) {
  const titles = new Map<Visit['id'], string>();
  const ordered = groups.flatMap((group) => {
    const own = rows.filter(group.holds);
    if (own[0]) titles.set(own[0].id, group.title);
    return own;
  });
  return { ordered, titles };
}

/**
 * The list of visits. What needs an answer comes first, then the news, then the other visits (#71).
 *
 * Alone it is the whole screen, grouped only while a visit needs an answer. With `onOpen` it is the
 * side of a wide web window: always grouped, with the `open` visit marked, and a tap opens the visit
 * in the pane.
 */
export function VisitList({
  open = null,
  onOpen,
}: {
  open?: string | null;
  onOpen?: (id: string) => void;
}) {
  const role = useSession()?.user.role ?? 'customer';
  const online = useOnline();
  const visits = useVisits();
  const { rows } = visits;
  const dateMoves = useDateMoves(rows);
  const toAnswer = rows.filter(needsAnswer);
  // With rows loaded, a failed refresh or next page keeps them and says so, over or under them.
  const refreshFailed = rows.length > 0 && couldNotRefresh(visits);
  // After a failed refresh, a row can be from before an offer: only one that asks speaks for itself.
  const upToDate = refreshFailed ? toAnswer : rows;
  const others = rows.filter((row) => !needsAnswer(row));
  const { ordered, titles } =
    onOpen || toAnswer.length > 0
      ? grouped(others)
      : { ordered: others, titles: new Map<Visit['id'], string>() };
  const openRow = (visit: Visit) => {
    const id = String(visit.id);
    if (onOpen) onOpen(id);
    else router.push({ pathname: '/visits/[id]', params: { id } });
  };
  // The assistant answers about one visit. The one that waits for an answer comes first (#71). Then
  // the first, in the API's order, that the API lets the customer write about and still move, so the
  // tray never opens on a visit past its cutoff. With none that can move, the first the customer can
  // write about (#64). With none, no tray. The app only reads the API's actions.
  const canAsk = (row: Visit) => row.allowed_actions.includes('message_assistant');
  const canAskOpen = (row: Visit) => onOpen !== undefined && String(row.id) === open && canAsk(row);
  const askAbout =
    rows.find(canAskOpen) ??
    rows.find((row) => canAsk(row) && needsAnswer(row)) ??
    rows.find((row) => canAsk(row) && row.allowed_actions.includes('change_date')) ??
    rows.find(canAsk);
  // The tray floats over the rows, so the list keeps its height free under the last one.
  const [trayHeight, setTrayHeight] = useState(0);
  // The list stays mounted under a visit, and the other side can change things meanwhile: each
  // return asks for the visits and the notices again. The first opening already asks (#60).
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!opened.current) {
        opened.current = true;
        return;
      }
      refreshLists();
    }, []),
  );
  // Beside the pane it never loses the focus, so each screen opened there counts as a return.
  const path = usePathname();
  const lastPath = useRef(path);
  useEffect(() => {
    if (onOpen && lastPath.current !== path) refreshLists();
    lastPath.current = path;
  }, [onOpen, path]);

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
      {toAnswer.length > 0 ? (
        <View style={styles.answers}>
          <Text style={styles.group} role="heading">
            Needs your answer
          </Text>
          {toAnswer.map((visit) => (
            <Enter key={visit.id}>
              {/* Beside the list the pane has the dates, so there the row is enough. */}
              {visit.proposal && !onOpen ? (
                <AnswerCard visit={visit} proposal={visit.proposal} onOpen={() => openRow(visit)} />
              ) : (
                <VisitRow
                  visit={visit}
                  role={role}
                  current={String(visit.id) === open}
                  was={dateMoves.get(String(visit.id))}
                  onPress={() => openRow(visit)}
                />
              )}
            </Enter>
          ))}
        </View>
      ) : null}
      <NoticeList
        now={{ rows, until: visits.isError ? visits.dataUpdatedAt : null }}
        among={visits.isPending ? null : new Set(upToDate.map((row) => String(row.id)))}
      />
    </View>
  );

  // Beside the open chat, a second place to write would only confuse.
  const tray = askAbout && !(onOpen && path.endsWith('/assistant'));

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

  const moreFailed = visits.isFetchNextPageError;

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        testID="visit-list"
        contentContainerStyle={[
          styles.list,
          tray && { paddingBottom: space.xl + trayHeight + space.md },
        ]}
        data={ordered}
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
            {titles.has(item.id) ? (
              <Text style={[styles.group, styles.groupOver]} role="heading">
                {titles.get(item.id)}
              </Text>
            ) : null}
            <VisitRow
              visit={item}
              role={role}
              current={String(item.id) === open}
              was={dateMoves.get(String(item.id))}
              onPress={() => openRow(item)}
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
      {tray ? (
        <Enter style={styles.tray}>
          <AssistantTray
            visit={askAbout}
            onLayout={(event) => setTrayHeight(event.nativeEvent.layout.height)}
            onOpen={(ask) => {
              const id = String(askAbout.id);
              onOpen?.(id);
              router.push({
                pathname: '/visits/[id]/assistant',
                params: { id, ...(ask ? { ask } : {}) },
              });
            }}
          />
        </Enter>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.xl },
  header: { gap: space.lg },
  answers: { gap: space.sm },
  // Floats over the rows, inside the screen's safe area, as the chat's composer does.
  tray: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.md },
  title: { ...type.title, color: colors.text },
  group: { ...type.label, color: colors.textMuted },
  groupOver: { paddingBottom: space.sm },
});
