import { type DimensionValue, StyleSheet, View } from 'react-native';

import { colors, radius, size, space, type } from '@/theme/tokens';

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

const styles = StyleSheet.create({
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
