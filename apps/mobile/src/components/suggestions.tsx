import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/pressable-card';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * Things a customer often asks the assistant, written for them (#64). A chip shows a short label
 * so both fit on one line of a phone; a tap only writes its sentence into the composer, and the
 * customer sends it. They fit both the list, under the visit's date, and the chat, under "Which day
 * works better for you?".
 */
export const suggestions = [
  { label: 'Another day', text: 'Move it to another day' },
  { label: 'The weekend', text: 'The weekend works better' },
] as const;

/** The suggestions as chips in a row. */
export function Suggestions({
  onPick,
  disabled = false,
}: {
  onPick: (text: string) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {suggestions.map(({ label, text }) => (
        <PressableScale
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={`Writes “${text}” for you to send`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onPick(text)}
          style={(pressed) => [
            styles.chip,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && { backgroundColor: colors.primarySoft },
          ]}
        >
          <Text style={[styles.label, { color: disabled ? colors.textMuted : colors.primary }]}>
            {label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.input,
    borderWidth: border.control,
  },
  label: type.label,
});
