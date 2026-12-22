import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { VisitBlocks } from '@/components/blocks';
import { useVisits, VisitList } from '@/components/visit-list';
import { useOnline, waitsForSignal } from '@/query';
import { space } from '@/theme/tokens';
import { useWide } from '@/theme/use-wide';

/** The signed-in person's visits. On a wide web window the list is already on the left (#71). */
export default function Visits() {
  return useWide() ? <FirstVisit /> : <VisitList />;
}

/** With no visit open, the pane opens the one that waits for an answer, or the next one. */
function FirstVisit() {
  const visits = useVisits();
  const online = useOnline();
  const { rows } = visits;
  // Only the first answer is waited for: the checks after it are silent (#71).
  const asking = visits.isFetching && !visits.isFetchedAfterMount;
  const loading = asking && !waitsForSignal(visits, online);
  const first = rows.find((row) => row.allowed_actions.includes('accept_proposal')) ?? rows[0];
  // Rows from the cache can name a visit that is gone, so a fresh answer comes first.
  if (first && !asking) {
    return <Redirect href={{ pathname: '/visits/[id]', params: { id: String(first.id) } }} />;
  }
  // The list says why there is none: still loading, offline, failed or empty.
  return (
    <View style={styles.pane}>{loading ? <VisitBlocks label="Loading a visit" /> : null}</View>
  );
}

const styles = StyleSheet.create({ pane: { flex: 1, padding: space.xl } });
