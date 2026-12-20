import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/theme/reduced-motion';
import { duration, easing, pressScale, spring } from '@/theme/motion';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  /** The look while pressed changes at once, with or without reduced motion. */
  style: (pressed: boolean) => StyleProp<ViewStyle>;
  children: ReactNode;
  /**
   * A toggle's state. React Native's types leave it out, but react-native-web writes it to the DOM;
   * on iOS and Android, pass `accessibilityState.selected` with it.
   */
  'aria-pressed'?: boolean;
};

/**
 * Anything you can tap: it scales to 0.97 while pressed and springs back. With reduced motion only
 * the color changes. The tap itself never waits for the animation.
 */
export function PressableScale({ style, onPressIn, onPressOut, children, ...rest }: Props) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      {...rest}
      onPressIn={(event) => {
        if (!reduced)
          scale.set(withTiming(pressScale, { duration: duration.quick, easing: easing.standard }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.set(withSpring(1, spring.press));
        onPressOut?.(event);
      }}
    >
      {({ pressed }) => (
        <Animated.View testID="press-scale" style={[style(pressed), animated]}>
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}
