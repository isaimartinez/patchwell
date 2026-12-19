import { StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The facts card of a visit: a term and its value on each line, as the API wrote them. */
export function VisitFacts({ facts }: { facts: [string, string][] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {facts.map(([term, value]) => (
        <View key={term} style={styles.fact}>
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
  term: { ...type.body },
  value: { ...type.bodyStrong, flexShrink: 1, textAlign: 'right' },
});
