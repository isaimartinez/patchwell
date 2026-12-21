import { StyleSheet, Text, View } from 'react-native';

import { border, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The facts card of a visit: a term and its value on each line, as the API wrote them. */
export function VisitFacts({ facts }: { facts: [string, string][] }) {
  const { colors, elevation } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, boxShadow: elevation.card }]}>
      {facts.map(([term, value], index) => (
        <View
          key={term}
          // A divider between facts (screens.html, `.facts`), never around the card.
          style={[styles.fact, index > 0 && [styles.next, { borderTopColor: colors.divider }]]}
        >
          <Text style={[styles.term, { color: colors.textMuted }]}>{term}</Text>
          <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg },
  next: { borderTopWidth: border.hairline, paddingTop: space.md },
  term: { ...type.body },
  value: { ...type.bodyStrong, flexShrink: 1, textAlign: 'right' },
});
