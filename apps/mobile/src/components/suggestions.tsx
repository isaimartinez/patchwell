import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/pressable-card';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * Things a customer often asks the assistant, written for them (#64). A tap only writes one into the
 * composer: the customer sends it. They fit both the list, under the visit's date, and the chat,
 * under "Which day works better for you?".
 */
export const suggestions = ['Move it to another day', 'The weekend works better'] as const;

/** The suggestions as chips that wrap. */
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
      {suggestions.map((text) => (
        <PressableScale
          key={text}
          accessibilityRole="button"
          accessibilityLabel={text}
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
            {text}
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
