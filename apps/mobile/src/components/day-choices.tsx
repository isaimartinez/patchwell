import { StyleSheet, View } from 'react-native';

import type { ProposalOption } from '@/api/types';
import { DateChip } from '@/components/proposal-options';
import { space } from '@/theme/tokens';

/** Two chips to a row, or three once two would make a long column. */
const perRow = (count: number) => (count > 4 ? 3 : 2);

/**
 * The days the assistant's reply offers (#71). They look like the pickers' chips, but each one is a
 * button: a tap sends that day as the customer's message. `picked` is the one being sent.
 */
export function DayChoices({
  days,
  picked,
  disabled,
  onPick,
}: {
  days: ProposalOption[];
  picked: string | null;
  disabled: boolean;
  onPick: (day: ProposalOption) => void;
}) {
  const across = perRow(days.length);
  const rows = Array.from({ length: Math.ceil(days.length / across) }, (_, row) =>
    days.slice(row * across, (row + 1) * across),
  );
  return (
    <View role="group" aria-label="Days you can pick" style={styles.rows}>
      {rows.map((row) => (
        <View key={row[0]?.id} style={styles.row}>
          {row.map((day) => (
            <View key={day.id} style={styles.cell}>
              <DateChip
                option={day}
                picked={day.id === picked}
                taken={false}
                disabled={disabled}
                toggle={false}
                acts
                onPress={() => onPick(day)}
              />
            </View>
          ))}
          {Array.from({ length: across - row.length }, (_, empty) => (
            <View key={`empty-${empty}`} style={styles.cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1 },
});
