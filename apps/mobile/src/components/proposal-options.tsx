import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { ProposalOption } from '@/api/types';
import { Enter } from '@/components/enter';
import { PressableScale } from '@/components/pressable-card';
import { radioKeys } from '@/components/radio-keys';
import { duration, easing, pickCheckFrom, reducedFade, spring } from '@/theme/motion';
import { useReducedMotion } from '@/theme/reduced-motion';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** One id picked, or one of several. */
export const isPicked = (picked: string | readonly string[] | null, id: string) =>
  typeof picked === 'string' ? id === picked : (picked?.includes(id) ?? false);

/** Two chips to a row, as the screens draw them. */
const perRow = 2;

/**
 * The days a proposal offers, or a visit can move to, each drawn from the API's parts: the weekday,
 * the day, then the month, or "Picked" once picked. With `onPick` they are a radio group named
 * `label`; without it the customer cannot answer now, so they are only shown. A day in `taken`
 * filled up: it says "Taken" and cannot be picked.
 *
 * With `multiple`, several days can be picked: each one is a toggle with `aria-pressed` in a group
 * named `label`, and `onPick` turns it on or off. With `full`, no more can be turned on.
 */
export function ProposalOptions({
  options,
  picked,
  disabled,
  onPick,
  label = 'Dates offered',
  taken = [],
  multiple = false,
  full = false,
}: {
  options: ProposalOption[];
  picked: string | readonly string[] | null;
  disabled: boolean;
  onPick?: (id: string) => void;
  label?: string;
  taken?: readonly string[];
  multiple?: boolean;
  full?: boolean;
}) {
  const rows: ProposalOption[][] = [];
  options.forEach((option, index) => {
    if (index % perRow === 0) rows.push([]);
    rows[rows.length - 1]?.push(option);
  });

  return (
    <View
      style={styles.rows}
      role={onPick ? (multiple ? 'group' : 'radiogroup') : undefined}
      aria-label={onPick ? label : undefined}
      {...(onPick && !multiple ? radioKeys() : {})}
    >
      {rows.map((row) => (
        <View key={row[0]?.id} style={styles.row}>
          {row.map((option) => (
            <View key={option.id} style={styles.cell}>
              {onPick ? (
                <DateChip
                  option={option}
                  picked={isPicked(picked, option.id)}
                  taken={taken.includes(option.id)}
                  disabled={disabled || (full && !isPicked(picked, option.id))}
                  toggle={multiple}
                  onPress={() => onPick(option.id)}
                />
              ) : (
                <StillChip option={option} />
              )}
            </View>
          ))}
          {row.length < perRow && <View style={styles.cell} />}
        </View>
      ))}
    </View>
  );
}

function StillChip({ option }: { option: ProposalOption }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={option.label}
      style={[styles.chip, { borderColor: colors.divider, backgroundColor: colors.surface }]}
    >
      <Text style={[styles.weekday, { color: colors.textMuted }]}>{option.parts.weekday}</Text>
      <Text style={[styles.day, { color: colors.text }]}>{option.parts.day}</Text>
      <Text style={[styles.small, { color: colors.textMuted }]}>{option.parts.month}</Text>
    </View>
  );
}

/** A day that can be picked. In a `strip` it is smaller, centered, and says "Open" (#71). */
export function DateChip({
  option,
  picked,
  taken,
  disabled: off,
  toggle,
  strip = false,
  acts = false,
  onPress,
}: {
  option: ProposalOption;
  picked: boolean;
  taken: boolean;
  disabled: boolean;
  /** One of several days that can be picked: a toggle, not a radio. */
  toggle: boolean;
  strip?: boolean;
  /** In the chat (#71): a button that sends the day at once, and a lower chip. */
  acts?: boolean;
  onPress: () => void;
}) {
  const disabled = off || taken;
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const fill = useSharedValue(picked ? 1 : 0);
  useEffect(() => {
    fill.set(
      withTiming(
        picked ? 1 : 0,
        reduced ? reducedFade : { duration: duration.state, easing: easing.standard },
      ),
    );
  }, [picked, reduced, fill]);

  // An unavailable date that is not picked takes the disabled fill. The picked one keeps its look,
  // so the date being saved stays clear.
  const greyed = disabled && !picked;
  const { textMuted, text, onPrimary } = colors;
  // Greyed, the day is muted like the rest.
  const strong = greyed ? textMuted : text;
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));
  const mutedText = useAnimatedStyle(() => ({
    color: interpolateColor(fill.get(), [0, 1], [textMuted, onPrimary]),
  }));
  const strongText = useAnimatedStyle(() => ({
    color: interpolateColor(fill.get(), [0, 1], [strong, onPrimary]),
  }));

  return (
    <PressableScale
      {...(acts
        ? {
            role: 'button' as const,
            accessibilityHint: 'Sends this day to the assistant',
            accessibilityState: { selected: picked, disabled },
          }
        : toggle
          ? {
              role: 'button' as const,
              'aria-pressed': picked,
              accessibilityState: { selected: picked, disabled },
            }
          : {
              role: 'radio' as const,
              'aria-checked': picked,
              accessibilityState: { checked: picked, disabled },
            })}
      accessibilityLabel={taken ? `${option.label}, taken` : option.label}
      disabled={disabled}
      onPress={onPress}
      style={() => [
        styles.chip,
        strip && styles.strip,
        acts && styles.acts,
        greyed
          ? { backgroundColor: colors.disabled, borderColor: colors.disabled }
          : { backgroundColor: colors.surface, borderColor: colors.border },
        picked && { borderColor: colors.primary, borderRadius: radius.picked },
      ]}
    >
      <Animated.View
        testID={`pick-fill-${option.id}`}
        style={[styles.fill, { backgroundColor: colors.primary }, fillStyle]}
      />
      <Animated.Text style={[styles.weekday, mutedText]}>{option.parts.weekday}</Animated.Text>
      <Animated.Text style={[strip ? styles.stripDay : styles.day, strongText]}>
        {option.parts.day}
      </Animated.Text>
      {taken ? (
        <Enter kind="status" testID={`taken-${option.id}`}>
          <Animated.Text style={[styles.small, mutedText]}>Taken</Animated.Text>
        </Enter>
      ) : picked ? (
        <PickedMark textStyle={mutedText} />
      ) : (
        <Animated.Text style={[styles.small, mutedText]}>
          {strip ? 'Open' : option.parts.month}
        </Animated.Text>
      )}
    </PressableScale>
  );
}

/** "Picked", with a check that grows into place. With reduced motion the fill's fade is enough. */
function PickedMark({ textStyle }: { textStyle: ReturnType<typeof useAnimatedStyle> }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : pickCheckFrom);
  useEffect(() => {
    if (!reduced) scale.set(withSpring(1, spring.settle));
  }, [reduced, scale]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <View style={styles.mark}>
      <Animated.Text testID="pick-check" style={[styles.small, textStyle, grow]} aria-hidden>
        ✓
      </Animated.Text>
      <Animated.Text style={[styles.small, textStyle]}>Picked</Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  cell: { flex: 1 },
  chip: {
    minHeight: size.dateChip,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    justifyContent: 'space-between',
    borderRadius: radius.chip,
    borderWidth: border.control,
    overflow: 'hidden',
  },
  strip: {
    minHeight: size.dayCell,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Three to a row in the chat: with the full padding "30" broke into two lines (#71).
  acts: {
    minHeight: size.chatDay,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    paddingBottom: space.sm,
  },
  fill: { ...StyleSheet.absoluteFill },
  weekday: { ...type.monoLabel },
  day: { ...type.dateNumber },
  stripDay: { ...type.dateStrip },
  small: { ...type.small },
  mark: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
