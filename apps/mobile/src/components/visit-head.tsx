import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { DateLabel, Visit } from '@/api/types';
import { MovedStitch } from '@/components/moved-stitch';
import { headingDate, tileOf, VisitTag } from '@/components/visit-row';
import { layout, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { useWide } from '@/theme/use-wide';

/**
 * What a visit says first: its status, its date or what happened to it, and the sentences under
 * it. After a move, the old date is stitched to the new one.
 *
 * On a wide web window (#71) it is a panel in the brand's color with the date as large as it goes.
 * Everywhere else it is plain text on the page, with the status first or last as each case asks.
 */
export function VisitHead({
  visit,
  fadeTag,
  title,
  body = [],
  move,
  tagFirst = false,
}: {
  visit: Visit;
  /** The status changed on screen: its new label fades in. */
  fadeTag: boolean;
  /** Without one, the visit's date is the title. */
  title?: string;
  /** Each one is a paragraph. A nested text takes the panel's color. */
  body?: ReactNode[];
  /** The move to draw. With `play`, it just happened. */
  move?: { from: DateLabel; to: DateLabel; at: string; play: boolean };
  tagFirst?: boolean;
}) {
  const { colors, hero, elevation } = useTheme();
  const wide = useWide();
  const roomy = useWindowDimensions().width >= layout.roomy;
  const ink = { color: wide ? colors.onPrimary : colors.text };
  const tag = <VisitTag visit={visit} fade={fadeTag} />;
  // A new move plays it again.
  const stitch = move && (
    <MovedStitch key={move.at} from={move.from} to={move.to} play={move.play} onPrimary={wide} />
  );
  const heading = (
    <Text style={[wide || !title ? styles.date : styles.title, ink]} role="heading">
      {wide || !title ? headingDate(title ?? visit.scheduled_date.label) : title}
    </Text>
  );
  const paragraphs = body.map((text, index) => (
    <Text key={index} style={[styles.body, ink]}>
      {text}
    </Text>
  ));

  if (!wide) {
    return (
      <>
        {stitch}
        {tagFirst && tag}
        {heading}
        {paragraphs}
        {!tagFirst && tag}
      </>
    );
  }

  const { weekday, day, month } = tileOf(visit.scheduled_date.date);
  // React Native Web passes the gradient to CSS; React Native's types do not list it.
  const look = { backgroundColor: colors.primary, backgroundImage: hero };
  return (
    <View
      testID="visit-hero"
      style={[styles.hero, look as ViewStyle, { boxShadow: elevation.cardAsk }]}
    >
      {stitch}
      <View style={styles.sides}>
        <View style={styles.words}>
          {tag}
          {heading}
          {paragraphs}
        </View>
        {!move && (
          <View testID="hero-date" style={styles.number} aria-hidden>
            <Text style={[styles.mono, ink]}>{weekday}</Text>
            <Text style={[roomy ? styles.giant : styles.large, ink]}>{day}</Text>
            <Text style={[styles.mono, ink]}>{month}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  date: { ...type.display },
  title: { ...type.title },
  body: { ...type.body },
  hero: { padding: space['2xl'], gap: space.xl, borderRadius: radius.sheet, overflow: 'hidden' },
  sides: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  words: { flex: 1, gap: space.md },
  number: { alignItems: 'center', gap: space.xs },
  mono: { ...type.monoLabel },
  giant: { ...type.dateGiant },
  large: { ...type.dateHero },
});
