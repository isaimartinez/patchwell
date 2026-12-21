import { StyleSheet, Text, View } from 'react-native';

import type { Role } from '@/api/types';
import { Icon } from '@/components/icon';
import { Avatar } from '@/components/monogram';
import { PressableScale } from '@/components/pressable-card';
import { radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const roleWord = { customer: 'Customer', pro: 'Pro' } as const;

/** What each sample person does in the demo, so a visitor knows whom to pick (#64). */
const does = {
  customer: 'Books visits and changes their dates',
  pro: 'Does the visits, and offers new dates when needed',
} as const;

/**
 * One sample person on sign-in: their initials, name, role and what the role does, as a solid card
 * (identity.md: no outline, set apart by tone and the card shadow).
 */
export function PersonCard({
  name,
  role,
  disabled,
  onPress,
}: {
  name: string;
  role: Role;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors, elevation } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Continue as ${name}, ${role}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={(pressed) => [
        styles.card,
        { backgroundColor: colors.surface, boxShadow: elevation.card },
        pressed && { backgroundColor: colors.primarySoft },
        disabled && { backgroundColor: colors.disabled, boxShadow: 'none' },
      ]}
    >
      <Avatar name={name} />
      <View style={styles.text}>
        <View style={styles.line}>
          <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
          <Text style={[styles.role, { color: colors.primary }]}>{roleWord[role]}</Text>
        </View>
        <Text style={[styles.does, { color: colors.textMuted }]}>{does[role]}</Text>
      </View>
      <Icon name="chevron-right" color={disabled ? colors.textMuted : colors.primary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: size.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    paddingRight: space.lg,
    borderRadius: radius.lg,
  },
  text: { flex: 1, gap: space.xs },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  name: type.bodyStrong,
  role: type.label,
  does: type.small,
});
