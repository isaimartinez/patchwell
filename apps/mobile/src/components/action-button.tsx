import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-card';
import { border, colors, elevation, radius, size, space, type } from '@/theme/tokens';

type Variant = 'main' | 'secondary' | 'link' | 'inverse' | 'quiet';

/**
 * A button that says what it does. A blocked one stays in place, greyed out, with the API's reason
 * under it. `inverse` is the main one on a panel in `primary`, and `quiet` is only its label, under
 * something that matters more (#71).
 */
export function Button({
  label,
  onPress,
  variant = 'secondary',
  disabled = false,
  reason,
  testID,
  icon,
  expanded,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  reason?: string;
  testID?: string;
  /** Drawn before the label. Decorative: the label says what the button does. */
  icon?: ReactNode;
  /** For a button that shows or hides something: whether it shows now. */
  expanded?: boolean;
}) {
  // It leads to another screen, or opens and closes something right here.
  const way = expanded === undefined ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down';
  return (
    <View style={styles.wrap}>
      <PressableScale
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={reason}
        accessibilityState={{ disabled }}
        aria-expanded={expanded}
        disabled={disabled}
        onPress={onPress}
        style={(pressed) => [
          styles.base,
          styles[variant],
          pressed && pressedStyles[variant],
          disabled &&
            (variant === 'link' || variant === 'quiet' ? styles.linkDisabled : styles.disabled),
        ]}
      >
        {icon}
        <Text
          style={[
            styles.label,
            variant === 'main' && styles.mainLabel,
            disabled && styles.disabledLabel,
          ]}
        >
          {label}
        </Text>
        {(variant === 'link' || variant === 'inverse') && (
          <Icon name={way} color={disabled ? colors.textMuted : colors.primary} />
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
  // Glass buttons (screens.html, `.btn`): the main one is ink that casts a soft shadow; a secondary
  // one is a surface with the 1.5 px control edge. Never a full pill.
  main: { backgroundColor: colors.primary, boxShadow: elevation.main },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: border.control,
    borderColor: colors.border,
    boxShadow: elevation.control,
  },
  link: { justifyContent: 'space-between', paddingHorizontal: 0, borderRadius: 0 },
  inverse: { backgroundColor: colors.onPrimary, paddingHorizontal: space.xl },
  quiet: {},
  disabled: { backgroundColor: colors.disabled, borderColor: colors.disabled, boxShadow: 'none' },
  linkDisabled: {},
  label: { ...type.button, color: colors.primary, textAlign: 'center' },
  mainLabel: { color: colors.onPrimary },
  disabledLabel: { color: colors.textMuted },
  reason: { ...type.small, color: colors.textMuted },
});

const pressedStyles = StyleSheet.create({
  main: { backgroundColor: colors.primaryPressed },
  secondary: { backgroundColor: colors.primarySoft },
  link: { backgroundColor: colors.primarySoft },
  inverse: { backgroundColor: colors.primarySoft },
  quiet: { backgroundColor: colors.primarySoft },
});
