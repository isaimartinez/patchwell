import { type ReactNode, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from '@/theme/reduced-motion';
import { duration, easing, leave, reducedFade, reducedLeave, travel } from '@/theme/motion';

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

/**
 * Plays once, when it mounts. With reduced motion it only fades, with `reducedFade`. With `still` it
 * is already in place, for what was there when the screen opened. With `exit` it fades out when it
 * unmounts (`leave`, or `reducedLeave` with reduced motion).
 */
export function Enter({
  kind = 'rise',
  still = false,
  exit = false,
  style,
  testID,
  children,
}: {
  kind?: Kind;
  still?: boolean;
  exit?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);
  const offset = reduced ? 0 : from[kind];

  useEffect(() => {
    if (!still) progress.set(withTiming(1, reduced ? reducedFade : timing[kind]));
  }, [progress, reduced, kind, still]);

  // Arrived, it leaves no transform, not even one that moves nothing: in Chrome, a transform on a
  // parent stops `backdrop-filter` from blurring what is behind the glass inside it (#71).
  const animated = useAnimatedStyle(() => {
    const left = (1 - progress.get()) * offset;
    return { opacity: progress.get(), transform: left === 0 ? [] : [{ translateY: left }] };
  });

  return (
    <Animated.View
      testID={testID}
      style={[style, animated]}
      exiting={exit ? (reduced ? reducedLeave : leave) : undefined}
    >
      {children}
    </Animated.View>
  );
}
