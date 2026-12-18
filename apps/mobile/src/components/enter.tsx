import { type ReactNode, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/theme/reduced-motion';
import { duration, easing, reducedFade, travel } from '@/theme/motion';

/**
 * - rise: a card or list item arrives. Fades in and rises 8 px.
 * - drop: an error appears. Fades in and drops 4 px.
 * - fade: loaded content replaces the still blocks.
 * - status: a new status label replaces the old one.
 */
type Kind = 'rise' | 'drop' | 'fade' | 'status';

const from: Record<Kind, number> = { rise: travel.rise, drop: -travel.drop, fade: 0, status: 0 };
const timing = {
  rise: { duration: duration.enter, easing: easing.enter },
  drop: { duration: duration.state, easing: easing.enter },
  fade: { duration: duration.quick, easing: easing.standard },
  status: { duration: duration.state, easing: easing.standard },
} as const;

/** Plays once, when it mounts. With reduced motion it only fades, with `reducedFade`. */
export function Enter({
  kind = 'rise',
  style,
  testID,
  children,
}: {
  kind?: Kind;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const offset = reduced ? 0 : from[kind];

  useEffect(() => {
    progress.set(withTiming(1, reduced ? reducedFade : timing[kind]));
  }, [progress, reduced, kind]);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * offset }],
  }));

  return (
    <Animated.View testID={testID} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}
