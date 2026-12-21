import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { DateLabel, ProposalOption, Visit } from '@/api/types';
import { DateChip, isPicked, ProposalOptions } from '@/components/proposal-options';
import { radioKeys } from '@/components/radio-keys';
import { tileOf } from '@/components/visit-row';
import { radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useWide } from '@/theme/use-wide';

const perWeek = 7;
/** More weeks than this and the strip would be mostly empty days. */
const mostWeeks = 5;

/**
 * Every day from the booked date or the first option, whichever comes first, to the last of them,
 * in whole weeks. Only for drawing: which days are open comes from the API.
 */
export function stripDays(options: readonly DateLabel[], booked: string) {
  // ISO dates sort as text.
  const dates = [booked, ...options.map((option) => option.date)].sort();
  const first = new Date(`${dates[0]}T00:00:00Z`);
  const last = new Date(`${dates[dates.length - 1]}T00:00:00Z`);
  const span = Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1;
  return Array.from({ length: Math.ceil(span / perWeek) * perWeek }, (_, index) => {
    const day = new Date(first);
    day.setUTCDate(day.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
}

/** "Dec", as the API writes a window. The long name does not fit over a day at 1024 px. */
const shortMonth = (day: string) => tileOf(day).month?.slice(0, 3);

type Props = ComponentProps<typeof ProposalOptions> & {
  booked: DateLabel;
  /** The customer's window and whose it is, "Your window". Marked when it is longer than a day. */
  window?: Visit['window'] & { name: string };
  /** Days that can be picked in another strip on the same screen, and the word that says where. */
  elsewhere?: { options: readonly ProposalOption[]; word: string };
};

/**
 * The same days as `ProposalOptions`, with the same picks. On a wide web window they sit in a strip
 * of weeks (#71), between the booked date and the days the API did not list, so "how far is it"
 * shows. A day that is not listed is drawn with no word and no reason: the app does not know why.
 */
export function DayStrip({ booked, window, elsewhere, ...props }: Props) {
  const wide = useWide();
  const { colors } = useTheme();
  const { options, picked, disabled, onPick, label, taken = [], multiple = false, full } = props;
  const days = stripDays(options, booked.date);
  if (!wide || days.length > mostWeeks * perWeek) return <ProposalOptions {...props} />;

  const marks = window !== undefined && window.start !== window.end;
  const inWindow = (day: string) => marks && day >= window.start && day <= window.end;
  const weeks = Array.from({ length: days.length / perWeek }, (_, week) =>
    days.slice(week * perWeek, (week + 1) * perWeek),
  );

  // The month goes over the first day drawn and over the first of each month.
  const startsMonth = (day: string) => day === days[0] || day.endsWith('-01');

  const draw = (day: string) => {
    const option = options.find((entry) => entry.date === day);
    // An option on the booked day can still be picked.
    if (!option && day === booked.date) {
      return <StillDay day={day} said={booked} word="Booked" now />;
    }
    if (option && !onPick) return <StillDay day={day} said={option} word="Offered" offered />;
    const other = elsewhere?.options.find((entry) => entry.date === day);
    if (other) {
      const word = taken.includes(other.id) ? 'Taken' : elsewhere?.word;
      return <StillDay day={day} said={other} word={word} />;
    }
    if (!option || !onPick) return <StillDay day={day} />;
    const chosen = isPicked(picked, option.id);
    return (
      <DateChip
        strip
        option={option}
        picked={chosen}
        taken={taken.includes(option.id)}
        disabled={disabled || (full === true && !chosen)}
        toggle={multiple}
        onPress={() => onPick(option.id)}
      />
    );
  };

  return (
    <View style={styles.strip}>
      <View
        style={styles.strip}
        role={onPick ? (multiple ? 'group' : 'radiogroup') : undefined}
        aria-label={onPick ? label : undefined}
        {...(onPick && !multiple ? radioKeys() : {})}
      >
        {weeks.map((week) => (
          <View key={week[0]} style={styles.week}>
            {week.map((day) => (
              <View key={day} testID={`day-${day}`} style={styles.cell}>
                {week.some(startsMonth) && (
                  <Text style={[styles.weekday, { color: colors.textMuted }]} aria-hidden>
                    {startsMonth(day) ? shortMonth(day) : ' '}
                  </Text>
                )}
                {draw(day)}
                <View
                  testID={inWindow(day) ? 'in-window' : undefined}
                  style={[
                    styles.band,
                    inWindow(day) && { backgroundColor: colors.stitchOnPrimary },
                  ]}
                />
              </View>
            ))}
          </View>
        ))}
      </View>
      {marks && (
        <View style={styles.legend}>
          <View style={[styles.key, { backgroundColor: colors.stitchOnPrimary }]} />
          <Text style={[styles.small, { color: colors.textMuted }]}>
            {`${window.name}: ${window.label}`}
          </Text>
        </View>
      )}
    </View>
  );
}

/** A day with nothing to tap: the booked one, one with a word of its own, or one not listed. */
function StillDay({
  day,
  said,
  word = '',
  now = false,
  offered = false,
}: {
  day: string;
  said?: DateLabel;
  word?: string;
  /** The visit is booked on it. */
  now?: boolean;
  /** It is one of the days this person offered. */
  offered?: boolean;
}) {
  const { colors } = useTheme();
  const { weekday, day: number } = tileOf(day);
  const muted = { color: colors.textMuted };
  const strong = { color: now ? colors.primary : offered ? colors.text : colors.textMuted };
  return (
    <View
      role={said && 'img'} // so that its name is read
      accessible={said !== undefined}
      accessibilityLabel={said && `${said.label}, ${word.toLowerCase()}`}
      aria-hidden={said === undefined}
      style={[
        styles.day,
        now && { backgroundColor: colors.primarySoft },
        offered && { backgroundColor: colors.surface },
      ]}
    >
      <Text style={[styles.weekday, muted]}>{weekday}</Text>
      <Text style={[now || offered ? styles.number : styles.quietNumber, strong]}>{number}</Text>
      <Text style={[styles.small, strong]}>{word}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: space.sm },
  week: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1, gap: space.xs },
  day: {
    minHeight: size.dayCell,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
  },
  weekday: { ...type.monoLabel },
  number: { ...type.dateStrip },
  quietNumber: { ...type.dateStripQuiet },
  small: { ...type.small },
  band: { height: space.xs, borderRadius: space.xs / 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  key: { width: space.xl, height: space.xs, borderRadius: space.xs / 2 },
});
