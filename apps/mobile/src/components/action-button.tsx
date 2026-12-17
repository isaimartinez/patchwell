import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/pressable-card';
import { border, colors, radius, size, space, type } from '@/theme/tokens';

type Variant = 'main' | 'secondary' | 'link';

/**
 * A button that says what it does. A blocked one stays in place, greyed out, with the API's reason
 * under it.
 */
export function Button({
  label,
  onPress,
  variant = 'secondary',
  disabled = false,
  reason,
  testID,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  reason?: string;
  testID?: string;
}) {
  return (
    <View style={styles.wrap}>
      <PressableScale
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={reason}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={(pressed) => [
          styles.base,
          styles[variant],
          pressed && pressedStyles[variant],
          disabled && (variant === 'link' ? styles.linkDisabled : styles.disabled),
        ]}
      >
        <Text
          style={[
            styles.label,
            variant === 'main' && styles.mainLabel,
            disabled && styles.disabledLabel,
          ]}
        >
          {label}
        </Text>
        {variant === 'link' && (
          <Text style={[styles.label, disabled && styles.disabledLabel]} aria-hidden>
            ›
          </Text>
        )}
      </PressableScale>
      {reason ? <Text style={styles.reason}>{reason}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  base: {
    minHeight: size.control,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  main: { backgroundColor: colors.primary },
  secondary: { borderWidth: border.strong, borderColor: colors.primary },
  link: { justifyContent: 'space-between', paddingHorizontal: 0, borderRadius: 0 },
  disabled: { backgroundColor: colors.disabled, borderColor: colors.disabled },
  linkDisabled: {},
  label: { ...type.button, color: colors.primary },
  mainLabel: { color: colors.onPrimary },
  disabledLabel: { color: colors.textMuted },
  reason: { ...type.small, color: colors.textMuted },
});

const pressedStyles = StyleSheet.create({
  main: { backgroundColor: colors.primaryPressed },
  secondary: { backgroundColor: colors.primarySoft },
  link: { backgroundColor: colors.primarySoft },
});
