import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/monogram';
import { border, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** A term, its value, and whether the value is a person, drawn with their initials (#64). */
export type Fact = [term: string, value: string, person?: boolean];

/** The facts card of a visit: a term and its value on each line, as the API wrote them. */
export function VisitFacts({ facts }: { facts: Fact[] }) {
  const { colors, elevation } = useTheme();
  return (
    <View
      testID="visit-facts"
      style={[styles.card, { backgroundColor: colors.surface, boxShadow: elevation.card }]}
    >
      {facts.map(([term, value, person], index) => (
        <View
          key={term}
          // A divider between facts (screens.html, `.facts`), never around the card.
          style={[styles.fact, index > 0 && [styles.next, { borderTopColor: colors.divider }]]}
        >
          <Text style={[styles.term, { color: colors.textMuted }]}>{term}</Text>
          <View style={styles.value}>
            {person ? <Avatar name={value} small /> : null}
            <Text style={[styles.valueText, { color: colors.text }]}>{value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  fact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.lg,
  },
  next: { borderTopWidth: border.hairline, paddingTop: space.md },
  term: { ...type.body },
  value: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space.sm,
    flexShrink: 1,
  },
  valueText: { ...type.bodyStrong, flexShrink: 1, textAlign: 'right' },
});
