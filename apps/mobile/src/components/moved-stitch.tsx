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
import { tileOf } from '@/components/visit-row';
import { border, radius, size, space, stitch, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** More dashes than the widest gap between the dates can show. What does not fit is clipped. */
const dashes = Array.from({ length: 40 }, (_, index) => index);

/**
 * The running stitch: a small old date joined to a large new one, and nothing else. With `play`, right after the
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
  const was = tileOf(from.date);
  const now = tileOf(to.date);
  const muted = { color: colors.textMuted };
  const ink = { backgroundColor: colors.primary };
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
      <View testID="stitch-old" style={[styles.tile, { borderColor: colors.border }]}>
        <Text style={[styles.word, muted]}>Was</Text>
        <Text style={[styles.oldDay, muted]}>{was.day}</Text>
        <Text style={[styles.small, muted]}>{`${was.weekday}, ${was.month}`}</Text>
      </View>
      <View style={styles.slot}>
        <View testID="stitch-dot" style={[styles.dot, ink]} />
        <View style={styles.track}>
          <Animated.View testID="stitch-thread" style={[styles.thread, threadStyle]}>
            {dashes.map((index) => (
              <View key={index} testID="stitch-dash" style={[styles.dash, ink]} />
            ))}
          </Animated.View>
        </View>
        <View testID="stitch-dot" style={[styles.dot, ink]} />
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
        <Animated.Text style={[styles.newDay, newText]}>{now.day}</Animated.Text>
        <Animated.Text
          style={[styles.small, newText]}
        >{`${now.weekday}, ${now.month}`}</Animated.Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  tile: {
    minWidth: size.dateTile,
    padding: space.md,
    alignItems: 'center',
    borderRadius: radius.chip,
    borderWidth: border.control,
    overflow: 'hidden',
  },
  now: {
    minWidth: size.dateChip,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    gap: space.xs,
    borderRadius: radius.newDate,
  },
  fill: { ...StyleSheet.absoluteFill },
  word: type.monoLabel,
  oldDay: type.dateTile,
  newDay: type.dateHero,
  small: type.small,
  // The line takes the room the two dates leave, held between two dots (identity.md, Motion).
  slot: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs },
  track: { flex: 1 },
  dot: { width: stitch.dot, height: stitch.dot, borderRadius: stitch.dot / 2 },
  thread: {
    flexDirection: 'row',
    gap: stitch.gap,
    paddingLeft: stitch.gap,
    overflow: 'hidden',
  },
  dash: {
    flexShrink: 0,
    width: stitch.dash,
    height: stitch.thick,
    borderRadius: stitch.thick / 2,
  },
});
