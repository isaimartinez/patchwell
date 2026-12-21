import { StyleSheet, Text, View } from 'react-native';

import { brand as buildBrand, type Brand } from '@/brand';
import { border, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The brand's wordmark: its text, font and letter spacing, in the patch or the plain style its
 * brand.json sets. The patch is at most once per screen and never under 120 px wide. It is a logo,
 * so it grows less than text. `brand` is the build's; tests pass another one.
 *
 * `onPrimary` is for a panel in `primary` (#71): the panel is the patch, so only the stitch is left.
 */
export function Wordmark({
  brand = buildBrand,
  onPrimary = false,
}: {
  brand?: Brand;
  onPrimary?: boolean;
}) {
  const { scheme } = useTheme();
  const colors = brand.config.colors[scheme];
  const { text, font, letterSpacing, style } = brand.config.wordmark;
  const family = brand.config.fonts[font].family;
  // On a panel it is smaller, and its letters keep the same share of space between them.
  const name = onPrimary
    ? {
        ...type.title,
        fontFamily: family,
        letterSpacing: (letterSpacing * type.title.fontSize) / type.display.fontSize,
      }
    : { fontFamily: family, letterSpacing };

  if (style === 'plain') {
    return (
      <Text
        testID="wordmark"
        accessibilityRole="header"
        style={[styles.name, name, { color: onPrimary ? colors.onPrimary : colors.primary }]}
        maxFontSizeMultiplier={1.5}
      >
        {text}
      </Text>
    );
  }
  return (
    <View
      testID="wordmark"
      style={onPrimary ? styles.onPanel : [styles.patch, { backgroundColor: colors.primary }]}
    >
      <View
        testID="wordmark-stitch"
        style={[styles.stitch, { borderColor: colors.stitchOnPrimary }]}
      >
        <Text
          accessibilityRole="header"
          style={[styles.name, name, { color: colors.onPrimary }]}
          maxFontSizeMultiplier={1.5}
        >
          {text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // As wide as its name, centered in whatever holds it.
  patch: { alignSelf: 'center', borderRadius: radius.patch, padding: space.sm },
  onPanel: { alignSelf: 'flex-start' },
  stitch: {
    borderRadius: radius.md,
    borderStyle: 'dashed',
    borderWidth: border.strong,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  name: type.display,
});
