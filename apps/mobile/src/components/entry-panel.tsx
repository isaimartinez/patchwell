import { StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { DateLabel } from '@/api/types';
import { Button } from '@/components/action-button';
import { MovedStitch } from '@/components/moved-stitch';
import { Wordmark } from '@/components/wordmark';
import { fluidType } from '@/theme/fluid';
import { layout, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const saturday = 6;

/**
 * The move the panel draws: from the next Saturday after today to the Monday after it. It is a
 * drawing, not anyone's visit.
 */
export function sampleMove(today: Date): { from: DateLabel; to: DateLabel } {
  const ahead = saturday - today.getDay() || 7;
  const dayIn = (days: number) =>
    new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days))
      .toISOString()
      .slice(0, 10);
  const from = dayIn(ahead);
  const to = dayIn(ahead + 2);
  return { from: { date: from, label: from }, to: { date: to, label: to } };
}

/**
 * What the demo is, on the entry of a wide web window (#71): the story in one line, the way to see
 * it from both sides, and a date moving. The stitch draws once, when the entry opens.
 */
export function EntryPanel({
  pro,
  customer,
  disabled,
  onBoth,
}: {
  pro: string;
  customer: string;
  disabled: boolean;
  onBoth: () => void;
}) {
  const { colors, hero, elevation } = useTheme();
  const window = useWindowDimensions();
  const { from, to } = sampleMove(new Date());
  const ink = { color: colors.onPrimary };
  const roomy = window.width >= layout.roomy && window.height >= layout.entry.low;
  // The space between letters is under zero, and the last one has it too. This puts the number back
  // in the middle of its tile.
  const day = (name: 'dateWas' | 'dateNow') => {
    const look = fluidType(name, window);
    return { ...look, paddingRight: -look.letterSpacing };
  };
  // React Native Web passes the gradient to CSS; React Native's types do not list it.
  const look = { backgroundColor: colors.primary, backgroundImage: hero };
  return (
    <View
      testID="entry-panel"
      style={[
        styles.panel,
        roomy && styles.roomy,
        look as ViewStyle,
        { boxShadow: elevation.cardAsk },
      ]}
    >
      <Wordmark onPrimary />
      <View style={styles.words}>
        <Text style={[fluidType('headline', window), ink]} role="heading">
          {'One visit,\ntwo people,\none date.'}
        </Text>
        <Text style={[fluidType('lead', window), ink]}>
          {/* No-break spaces: the last sentence wraps whole, never one word of it. */}
          {`${pro} can’t make Saturday. ${customer} picks Monday. Both\u00A0see\u00A0it\u00A0at\u00A0once.`}
        </Text>
        <View style={styles.action}>
          <Button
            label="See both sides at once"
            variant="inverse"
            disabled={disabled}
            onPress={onBoth}
          />
        </View>
      </View>
      {/* The line above says it in words. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <MovedStitch
          from={from}
          to={to}
          play
          onPrimary
          days={{ was: day('dateWas'), now: day('dateNow') }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexGrow: layout.entry.panel,
    flexShrink: 1,
    flexBasis: 0,
    justifyContent: 'space-between',
    gap: space.lg,
    padding: space['2xl'],
    borderRadius: radius.sheet,
    overflow: 'hidden',
  },
  roomy: { gap: space.xl, padding: space['3xl'] },
  words: { gap: space.lg },
  action: { alignSelf: 'flex-start', paddingTop: space.sm },
});
