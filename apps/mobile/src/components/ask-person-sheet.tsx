import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/action-button';
import { Enter } from '@/components/enter';
import { Note } from '@/components/screen-state';
import { duration, easing, reducedFade } from '@/theme/motion';
import { useReducedMotion } from '@/theme/reduced-motion';
import { colors, elevation, radius, space, type, veil } from '@/theme/tokens';

/**
 * "Ask for a person?": says what happens before anything is sent, and promises no reply time.
 * It covers the screen it was opened from. While a request is sending it cannot be closed, so one
 * intent sends one request. When it closes it fades out, and taps already reach the screen behind.
 */
export function AskPersonSheet({
  visible,
  sending,
  failed,
  online,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  sending: boolean;
  failed: boolean;
  online: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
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
      testID="ask-person-overlay"
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.root, fade]}
    >
      <Pressable
        testID="ask-person-veil"
        style={styles.veil}
        onPress={close}
        disabled={sending}
        accessible={false}
      />
      <Enter testID="ask-person-sheet" style={styles.sheet}>
        <View
          accessibilityViewIsModal
          aria-modal
          style={[styles.content, { paddingBottom: space.xl + insets.bottom }]}
        >
          <Text style={styles.title} role="heading">
            Ask for a person?
          </Text>
          <Text style={styles.body}>
            They will see this visit, so you won’t have to repeat it. The visit stays as it is.
          </Text>
          {failed && (
            <Note tone="bad">We couldn’t send that. The visit stays as it is. Try again.</Note>
          )}
          {!online && <Note tone="off">You’re offline, and this needs signal to send.</Note>}
          <Button
            label={sending ? 'Sending…' : 'Ask for a person'}
            variant="main"
            disabled={sending || !online}
            onPress={onConfirm}
          />
          <Button label="Not now" disabled={sending} onPress={close} />
        </View>
      </Enter>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: veil.color, opacity: veil.opacity },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.patch,
    borderTopRightRadius: radius.patch,
    boxShadow: elevation.sheet,
  },
  content: { gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.xl },
  title: { ...type.heading, color: colors.text },
  body: { ...type.body, color: colors.text },
});
