import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import type { DateLabel } from '@/api/types';
import { duration, easing, reducedFade } from '@/theme/motion';
import { useReducedMotion } from '@/theme/reduced-motion';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The running stitch: an old date joined to a new one, and nothing else. With `play`, right after the
 * API returned the moved visit, it draws from the old date to the new one in `state`, and the new
 * date fills in `quick` from 150, `confirm` in all. With reduced motion it is already drawn and the
 * new date fades in. Without `play` it is drawn still.
 */
export function MovedStitch({ from, to, play }: { from: DateLabel; to: DateLabel; play: boolean }) {
  const reduced = useReducedMotion();
  const draws = play && !reduced;
  const thread = useSharedValue(draws ? 0 : 1);
  const fill = useSharedValue(draws ? 0 : 1);
  const shown = useSharedValue(play && reduced ? 0 : 1);

  useEffect(() => {
    if (!play) return;
    if (reduced) {
      shown.set(withTiming(1, reducedFade));
      return;
    }
    thread.set(withTiming(1, { duration: duration.state, easing: easing.standard }));
    fill.set(
      withDelay(
        duration.quick,
        withTiming(1, { duration: duration.quick, easing: easing.standard }),
      ),
    );
  }, [play, reduced, thread, fill, shown]);

  const { colors } = useTheme();
  const { text, onPrimary } = colors;
  // The opacity grows with the width, so a thread with no width draws nothing, not a border stub.
  const threadStyle = useAnimatedStyle(() => ({
    width: `${thread.get() * 100}%`,
    opacity: thread.get(),
  }));
  const newStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const newText = useAnimatedStyle(() => ({
    color: interpolateColor(fill.get(), [0, 1], [text, onPrimary]),
  }));

  return (
    <View
      accessible
      role="img"
      aria-label={`Moved from ${from.label} to ${to.label}`}
      style={styles.row}
    >
      <View style={[styles.tile, { borderColor: colors.border }]}>
        <Text style={[styles.word, { color: colors.textMuted }]}>Was</Text>
        <Text style={[styles.date, { color: colors.textMuted }]}>{from.label}</Text>
      </View>
      <View style={styles.slot}>
        <Animated.View
          testID="stitch-thread"
          style={[styles.thread, { borderColor: colors.primary }, threadStyle]}
        />
      </View>
      <Animated.View
        testID="stitch-new"
        style={[
          styles.tile,
          styles.now,
          { borderColor: colors.primary, backgroundColor: colors.surface },
          newStyle,
        ]}
      >
        <Animated.View
          testID="stitch-fill"
          style={[styles.fill, { backgroundColor: colors.primary }, fillStyle]}
        />
        <Animated.Text style={[styles.word, newText]}>Now</Animated.Text>
        <Animated.Text style={[styles.date, newText]}>{to.label}</Animated.Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  tile: {
    flex: 1,
    minHeight: size.dateChip,
    padding: space.md,
    gap: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
    borderWidth: border.control,
    overflow: 'hidden',
  },
  now: { borderRadius: radius.newDate },
  fill: { ...StyleSheet.absoluteFill },
  word: { ...type.small, textAlign: 'center' },
  date: { ...type.label, textAlign: 'center' },
  // Wide enough to read as a line between the two dates, and no wider.
  slot: { width: space['3xl'], paddingHorizontal: space.xs },
  // A dashed line in `primary`, like the stitch on the name patch. Top and bottom edges make it 3 px.
  thread: {
    height: 0,
    borderWidth: border.control,
    borderStyle: 'dashed',
  },
});
