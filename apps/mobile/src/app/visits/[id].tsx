import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError, newIdempotencyKey } from '@/api/client';
import type { Role, Visit } from '@/api/types';
import { Button } from '@/components/action-button';
import { AskPersonSheet } from '@/components/ask-person-sheet';
import { VisitBlocks } from '@/components/blocks';
import { Enter } from '@/components/enter';
import { OfflineBanner } from '@/components/offline-banner';
import { LoadFailed, Note } from '@/components/screen-state';
import { TopBar } from '@/components/top-bar';
import { VisitTag } from '@/components/visit-row';
import { hapticConfirmed, hapticFailed } from '@/haptics';
import { queryClient, useOnline } from '@/query';
import { useSession } from '@/session';
import { colors, radius, space, type } from '@/theme/tokens';

/** One visit, drawn only from what the API sent. The API says which actions exist and why not. */
export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const role = useSession()?.user.role ?? 'customer';
  const online = useOnline();
  const visit = useQuery({ queryKey: ['visit', id], queryFn: () => api.getVisit(id) });

  const [asking, setAsking] = useState(false);
  const [changedTitle, setChangedTitle] = useState<string | null>(null);
  // One key per intent. A request that got no answer is sent again with the same key, by the retry
  // or by the next tap, and the API answers with the saved response if the first one got through.
  // After any answer the API keeps no key, so the next tap is a new request with a new key.
  const intentKey = useRef<string | null>(null);
  const handoff = useMutation({
    mutationFn: (key: string) => api.requestPerson(id, key),
    onSuccess: () => {
      intentKey.current = null;
      setAsking(false);
      hapticConfirmed();
    },
    onError: (error) => {
      hapticFailed();
      if (!(error instanceof ApiError)) return;
      intentKey.current = null;
      if (error.visit) {
        // A 409 sends the visit as it is now: draw it, and say why nothing was sent.
        queryClient.setQueryData(['visit', id], error.visit);
        void queryClient.invalidateQueries({ queryKey: ['visits'] });
        setChangedTitle(error.title);
        setAsking(false);
      }
    },
  });
  const confirm = () => {
    intentKey.current ??= newIdempotencyKey();
    handoff.mutate(intentKey.current);
  };

  let body;
  if (visit.data) {
    body = (
      <Enter kind="fade" style={styles.column}>
        <VisitDetails visit={visit.data} role={role} />
        {changedTitle ? <Note tone="bad">{changedTitle}</Note> : null}
        <Actions
          visit={visit.data}
          online={online}
          personRequested={handoff.isSuccess}
          onAskPerson={() => {
            handoff.reset();
            setChangedTitle(null);
            setAsking(true);
          }}
        />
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
        aria-hidden={asking}
        importantForAccessibility={asking ? 'no-hide-descendants' : 'auto'}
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
        visible={asking}
        sending={handoff.isPending}
        failed={handoff.isError && changedTitle === null}
        online={online}
        onConfirm={confirm}
        onClose={() => setAsking(false)}
      />
    </View>
  );
}

function VisitDetails({ visit, role }: { visit: Visit; role: Role }) {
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

  return (
    <>
      <Text style={styles.date} role="heading">
        {visit.scheduled_date.label}
      </Text>
      <VisitTag visit={visit} />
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
            variant={visit.notice ? 'main' : 'link'}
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
