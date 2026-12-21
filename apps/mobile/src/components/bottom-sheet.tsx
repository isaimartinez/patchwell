import { type ReactNode, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Enter } from '@/components/enter';
import { duration, easing, reducedFade } from '@/theme/motion';
import { useReducedMotion } from '@/theme/reduced-motion';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { paneColumn } from '@/theme/use-wide';

/**
 * A sheet that asks before anything is sent. It covers the screen it was opened from. While a
 * request is sending it cannot be closed, so one intent sends one request. When it closes it fades
 * out, and taps already reach the screen behind. Test ids: `<testID>-overlay`, `-veil`, `-sheet`.
 */
export function BottomSheet({
  testID,
  visible,
  sending,
  onClose,
  children,
}: {
  testID: string;
  visible: boolean;
  sending: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors, elevation, veil } = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  const opacity = useSharedValue(1);
  useEffect(() => {
    if (visible) {
      opacity.set(1);
      return;
    }
    opacity.set(
      withTiming(0, reduced ? reducedFade : { duration: duration.quick, easing: easing.exit }),
    );
    const timer = setTimeout(() => setMounted(false), duration.quick);
    return () => clearTimeout(timer);
  }, [visible, reduced, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  const close = () => {
    if (!sending) onClose();
  };
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!sending) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, sending, onClose]);

  if (!mounted) return null;

  return (
    <Animated.View
      testID={`${testID}-overlay`}
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.root, fade]}
    >
      <Pressable
        testID={`${testID}-veil`}
        style={[styles.veil, { backgroundColor: veil.color, opacity: veil.opacity }]}
        onPress={close}
        disabled={sending}
        accessible={false}
      />
      <Enter
        testID={`${testID}-sheet`}
        style={[styles.sheet, { backgroundColor: colors.surface, boxShadow: elevation.sheet }]}
      >
        <View
          accessibilityViewIsModal
          aria-modal
          style={[styles.content, { paddingBottom: space.xl + insets.bottom }]}
        >
          {children}
        </View>
      </Enter>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  veil: { ...StyleSheet.absoluteFill },
  sheet: { ...paneColumn, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  content: { gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.xl },
});

/** The sheet's heading. */
export function SheetTitle({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Text style={[text.title, { color: colors.text }]} role="heading">
      {children}
    </Text>
  );
}

/** The sheet's sentence: what happens, and what stays. */
export function SheetBody({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[text.body, { color: colors.text }]}>{children}</Text>;
}

const text = StyleSheet.create({
  title: { ...type.heading },
  body: { ...type.body },
});
