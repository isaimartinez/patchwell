import { useEffect } from 'react';
import { StyleSheet, Text, type TextStyle, useWindowDimensions, View } from 'react-native';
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
const enough = 40;

/**
 * The running stitch: a small old date joined to a large new one, and nothing else. With `play`, right after the
 * API returned the moved visit, it draws from the old date to the new one in `state`, and the new
 * date fills in `quick` from 150, `confirm` in all. With reduced motion it is already drawn and the
 * new date fades in. Without `play` it is drawn still.
 */
export function MovedStitch({
  from,
  to,
  play,
  onPrimary: onPanel = false,
  days,
}: {
  from: DateLabel;
  to: DateLabel;
  play: boolean;
  /** It sits on `primary` (#71), so its colors are the other way around. */
  onPrimary?: boolean;
  /** Other sizes for the two day numbers: the entry's grow with the window (#71). */
  days?: { was: TextStyle; now: TextStyle };
}) {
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

  // The entry's panel has no widest size, so there the dashes could cross the whole window (#71).
  const { width } = useWindowDimensions();
  const count = days ? Math.ceil(width / (stitch.dash + stitch.gap)) : enough;
  const dashes = Array.from({ length: count }, (_, index) => index);

  const { colors } = useTheme();
  const line = onPanel ? colors.stitchOnPrimary : colors.primary;
  const filled = onPanel ? colors.onPrimary : colors.primary;
  const empty = onPanel ? colors.onPrimary : colors.text;
  const inside = onPanel ? colors.primary : colors.onPrimary;
  const was = tileOf(from.date);
  const now = tileOf(to.date);
  const muted = { color: onPanel ? colors.onPrimary : colors.textMuted };
  const ink = { backgroundColor: line };
  // The opacity grows with the width, so a thread with no width draws nothing, not a border stub.
  const threadStyle = useAnimatedStyle(() => ({
    width: `${thread.get() * 100}%`,
    opacity: thread.get(),
  }));
  const newStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const newText = useAnimatedStyle(() => ({
    color: interpolateColor(fill.get(), [0, 1], [empty, inside]),
  }));

  return (
    <View
      accessible
      role="img"
      aria-label={`Moved from ${from.label} to ${to.label}`}
      style={styles.row}
    >
      <View
        testID="stitch-old"
        style={[styles.tile, { borderColor: onPanel ? line : colors.border }]}
      >
        <Text style={[styles.word, muted]}>{`Was ${was.weekday}`}</Text>
        <Text style={[styles.oldDay, days?.was, muted]}>{was.day}</Text>
        <Text style={[styles.small, muted]}>{was.month}</Text>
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
          {
            borderColor: filled,
            backgroundColor: onPanel ? 'transparent' : colors.surface,
          },
          newStyle,
        ]}
      >
        <Animated.View
          testID="stitch-fill"
          style={[styles.fill, { backgroundColor: filled }, fillStyle]}
        />
        <Animated.Text style={[styles.word, newText]}>{`Now ${now.weekday}`}</Animated.Text>
        <Animated.Text style={[styles.newDay, days?.now, newText]}>{now.day}</Animated.Text>
        <Animated.Text style={[styles.small, newText]}>{now.month}</Animated.Text>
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
