import { type DimensionValue, StyleSheet, View } from 'react-native';

import { chatWidth, colors, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** A still placeholder. Loading never pulses and never spins. */
export function Block({
  width = '100%',
  height = space.lg,
}: {
  width?: DimensionValue;
  height?: number;
}) {
  return <View style={[styles.block, { width, height }]} />;
}

/** Where visit rows will be. */
export function VisitRowBlocks({ label }: { label: string }) {
  return (
    <View accessible accessibilityLabel={label} role="progressbar" style={styles.rows}>
      {[0, 1].map((key) => (
        <View key={key} style={styles.row}>
          <Block width={size.touch + space.lg} height={size.control + space.xl} />
          <View style={styles.lines}>
            <Block />
            <Block width="60%" />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Where a visit's date, status and facts will be. */
export function VisitBlocks({ label }: { label: string }) {
  return (
    <View accessible accessibilityLabel={label} role="progressbar" style={styles.rows}>
      <Block width="80%" height={type.display.lineHeight} />
      <Block width="50%" height={type.display.lineHeight} />
      <Block width="35%" height={type.label.lineHeight + space.sm} />
      <Block height={size.dateChip} />
    </View>
  );
}

/** Where the open days will be: two rows of date chips, then the main button. */
export function DayBlocks({ label }: { label: string }) {
  const { colors: theme } = useTheme();
  const fill = { backgroundColor: theme.divider };
  return (
    <View accessible accessibilityLabel={label} role="progressbar" style={styles.rows}>
      <View style={[styles.block, fill, { height: type.body.lineHeight, width: '90%' }]} />
      {[0, 1].map((key) => (
        <View key={key} style={styles.days}>
          <View style={[styles.day, fill]} />
          <View style={[styles.day, fill]} />
        </View>
      ))}
      <View style={[styles.block, fill, { height: size.control }]} />
    </View>
  );
}

/** Where the chat will be: a question, an answer, and the composer's place. */
export function ChatBlocks({ label }: { label: string }) {
  return (
    <View accessible accessibilityLabel={label} role="progressbar" style={styles.rows}>
      <Block width={chatWidth.loadingQuestion} height={type.body.lineHeight + space.xl} />
      <View style={styles.end}>
        <Block width={chatWidth.loadingMine} height={type.body.lineHeight + space.xl} />
      </View>
      <Block width={chatWidth.loadingAnswer} height={type.body.lineHeight * 2 + space.xl} />
    </View>
  );
}

const styles = StyleSheet.create({
  end: { alignItems: 'flex-end' },
  days: { flexDirection: 'row', gap: space.md },
  day: { flex: 1, height: size.dateChip, borderRadius: radius.chip },
  block: { backgroundColor: colors.divider, borderRadius: radius.sm },
  rows: { gap: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  lines: { flex: 1, gap: space.md },
});
