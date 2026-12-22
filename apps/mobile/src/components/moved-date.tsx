import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { duration, easing, litFor, reducedFade, travel } from '@/theme/motion';
import { useReducedMotion } from '@/theme/reduced-motion';
import { colors, radius, type } from '@/theme/tokens';

/** What a date tile says: "Thu" and "14". */
export type TileDay = { weekday: string | undefined; day: string };

const quick = { duration: duration.quick, easing: easing.standard };

/** 0, then 1 when the new date is in, for `litFor`, and back to 0. It plays once, on mount. */
function useLight() {
  const reduced = useReducedMotion();
  const light = useSharedValue(0);
  useEffect(() => {
    // With reduced motion each step says so, or Reanimated would jump to the last one.
    const { reduceMotion } = reducedFade;
    light.set(
      reduced
        ? withSequence(
            reduceMotion,
            withTiming(1, reducedFade),
            withDelay(litFor, withTiming(0, reducedFade), reduceMotion),
          )
        : withSequence(
            withDelay(duration.quick, withTiming(1, quick)),
            withDelay(litFor, withTiming(0, { duration: duration.state, easing: easing.standard })),
          ),
    );
  }, [light, reduced]);
  return light;
}

/** The light behind a row whose date just moved. It goes first in the card, under its content. */
export function RowLight() {
  const light = useLight();
  const style = useAnimatedStyle(() => ({ opacity: light.get() }));
  return <Animated.View testID="row-light" style={[styles.light, styles.card, style]} />;
}

/**
 * Inside a date tile whose visit just moved (#71): the old day leaves up in `quick`, then the new one
 * rises into its place while the tile fills with the brand's color. `confirm` in all, like the
 * stitch on the visit's own screen. With reduced motion the new day only fades in.
 */
export function MovedDate({
  was,
  now,
  current,
}: {
  was: TileDay;
  now: TileDay;
  /** The tile is already filled: its visit is the one open beside the list. */
  current: boolean;
}) {
  const reduced = useReducedMotion();
  const light = useLight();
  const left = useSharedValue(reduced ? 1 : 0);
  const arrived = useSharedValue(0);
  const rise = reduced ? 0 : travel.rise;

  useEffect(() => {
    if (reduced) {
      arrived.set(withTiming(1, reducedFade));
      return;
    }
    left.set(withTiming(1, { duration: duration.quick, easing: easing.exit }));
    arrived.set(
      withDelay(duration.quick, withTiming(1, { duration: duration.quick, easing: easing.enter })),
    );
  }, [reduced, left, arrived]);

  const mono = current ? colors.onPrimary : colors.textMuted;
  const ink = current ? colors.onPrimary : colors.text;
  const wasStyle = useAnimatedStyle(() => ({
    opacity: 1 - left.get(),
    transform: [{ translateY: -left.get() * rise }],
  }));
  const nowStyle = useAnimatedStyle(() => ({
    opacity: arrived.get(),
    transform: [{ translateY: (1 - arrived.get()) * rise }],
  }));
  const fill = useAnimatedStyle(() => ({ opacity: light.get() }));
  const monoColor = useAnimatedStyle(() => ({
    color: interpolateColor(light.get(), [0, 1], [mono, colors.onPrimary]),
  }));
  const dayColor = useAnimatedStyle(() => ({
    color: interpolateColor(light.get(), [0, 1], [ink, colors.onPrimary]),
  }));

  return (
    <>
      <Animated.View testID="tile-light" style={[styles.light, styles.tile, fill]} />
      <Animated.View testID="day-was" style={[styles.was, wasStyle]}>
        <Text style={[styles.mono, { color: mono }]}>{was.weekday}</Text>
        <Text style={[styles.day, { color: ink }]}>{was.day}</Text>
      </Animated.View>
      <Animated.View testID="day-now" style={[styles.now, nowStyle]}>
        <Animated.Text style={[styles.mono, monoColor]}>{now.weekday}</Animated.Text>
        <Animated.Text style={[styles.day, dayColor]}>{now.day}</Animated.Text>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  light: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  card: { borderRadius: radius.lg, backgroundColor: colors.primarySoft },
  tile: { borderRadius: radius.md, backgroundColor: colors.primary },
  was: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  now: { alignItems: 'center' },
  mono: type.monoLabel,
  day: type.dateTile,
});
