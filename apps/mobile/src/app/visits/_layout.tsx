import { Redirect, router, Stack, usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { VisitList } from '@/components/visit-list';
import { queryClient } from '@/query';
import { useSession } from '@/session';
import { radius, size, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useWide } from '@/theme/use-wide';
import { usePolling } from '@/visits/use-polling';

/** The visit in the address: `/visits/v1`, and every screen opened from it. */
const openVisit = (path: string) => /^\/visits\/([^/]+)/.exec(path)?.[1] ?? null;

/**
 * Visits need a signed-in person. Without one, including after a 401, it is back to sign-in.
 *
 * On a wide web window (#71) the list stays on the left, and the same stack of screens is the pane
 * on the right. Everywhere else the stack is the whole screen, and the list is its first one.
 */
export default function VisitsLayout() {
  const session = useSession();
  const wide = useWide();
  const { colors } = useTheme();
  const path = usePathname();
  const open = openVisit(path);
  usePolling(open, wide || open === null);
  if (!session) return <Redirect href="/" />;

  const show = (id: string) => {
    const at = (visit: string) => ({ pathname: '/visits/[id]', params: { id: visit } }) as const;
    // Its new date or its chat closes, and what the person had picked on the visit stays.
    if (open && path !== `/visits/${open}`) router.dismissTo(at(open));
    if (id === open) return;
    // The row may know something the pane does not yet, so the visit is asked for again.
    void queryClient.invalidateQueries({ queryKey: ['visit', id] });
    router.push(at(id));
  };

  return (
    <View style={[styles.screen, wide && styles.wide]}>
      {wide ? (
        <View testID="visit-side" role="navigation" aria-label="Your visits" style={styles.side}>
          <VisitList open={open} onOpen={show} />
        </View>
      ) : null}
      <View
        testID="visit-pane"
        role={wide ? 'main' : undefined}
        style={[styles.screen, wide && styles.pane]}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            // On a wide window the brand's wash shows through, as it does around the list.
            contentStyle: { backgroundColor: wide ? 'transparent' : colors.background },
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wide: { flexDirection: 'row', gap: space.sm, padding: space.lg },
  side: { width: size.side },
  // A sheet rises inside the pane, so its corners are the pane's.
  pane: { borderRadius: radius.sheet, overflow: 'hidden' },
});
