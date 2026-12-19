import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import type { RescheduleReason } from '@/api/types';
import { PressableScale } from '@/components/pressable-card';
import { duration, easing, reducedFade } from '@/theme/motion';
import { useReducedMotion } from '@/theme/reduced-motion';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * "What happened?": the reasons the API listed, as a radio group named `label`. Each one is the
 * API's word. Picking one fills it in `state`, or with `reducedFade` under reduced motion. Only a
 * picked date buzzes, so a reason does not.
 */
export function ReasonOptions({
  reasons,
  picked,
  disabled,
  onPick,
  label,
}: {
  reasons: RescheduleReason[];
  picked: string | null;
  disabled: boolean;
  onPick: (code: string) => void;
  label: string;
}) {
  return (
    <View style={styles.wrap} role="radiogroup" aria-label={label}>
      {reasons.map((reason) => (
        <ReasonChip
          key={reason.code}
          reason={reason}
          picked={reason.code === picked}
          disabled={disabled}
          onPress={() => onPick(reason.code)}
        />
      ))}
    </View>
  );
}

function ReasonChip({
  reason,
  picked,
  disabled,
  onPress,
}: {
  reason: RescheduleReason;
  picked: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const fill = useSharedValue(picked ? 1 : 0);
  useEffect(() => {
    fill.set(
      withTiming(
        picked ? 1 : 0,
        reduced ? reducedFade : { duration: duration.state, easing: easing.standard },
      ),
    );
  }, [picked, reduced, fill]);

  const greyed = disabled && !picked;
  const { text, textMuted, onPrimary } = colors;
  const from = greyed ? textMuted : text;
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(fill.get(), [0, 1], [from, onPrimary]),
  }));

  return (
    <PressableScale
      role="radio"
      aria-checked={picked}
      accessibilityLabel={reason.label}
      accessibilityState={{ checked: picked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={() => [
        styles.chip,
        greyed
          ? { backgroundColor: colors.disabled, borderColor: colors.disabled }
          : { backgroundColor: colors.surface, borderColor: colors.border },
        picked && { borderColor: colors.primary },
      ]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: colors.primary }, fillStyle]} />
      {picked && (
        <Animated.Text style={[styles.label, textStyle]} aria-hidden>
          ✓
        </Animated.Text>
      )}
      <Animated.Text style={[styles.label, textStyle]}>{reason.label}</Animated.Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: size.touch,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: radius.md,
    borderWidth: border.control,
    overflow: 'hidden',
  },
  fill: { ...StyleSheet.absoluteFill },
  label: { ...type.label },
});
