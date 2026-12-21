import { StyleSheet, Text, View } from 'react-native';

import { brand as buildBrand, type Brand } from '@/brand';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The assistant's mark: the brand's patch made small, with the wordmark's first letter. A brand whose
 * wordmark is a patch gets the stitch; a plain one gets the filled square. Decorative: the button or
 * the message beside it says what it is, so screen readers skip it. `brand` is the build's; tests
 * pass another one.
 */
export function AssistantMark({ brand = buildBrand }: { brand?: Brand }) {
  const { scheme } = useTheme();
  const colors = brand.config.colors[scheme];
  const stitched = brand.config.wordmark.style === 'patch';
  const letter = (
    <Text style={[styles.letter, { color: colors.onPrimary }]} maxFontSizeMultiplier={1.2}>
      {brand.config.wordmark.text.charAt(0)}
    </Text>
  );
  return (
    <View
      testID="assistant-mark"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.patch, { backgroundColor: colors.primary }]}
    >
      {stitched ? (
        <View
          testID="assistant-mark-stitch"
          style={[styles.stitch, { borderColor: colors.stitchOnPrimary }]}
        >
          {letter}
        </View>
      ) : (
        letter
      )}
    </View>
  );
}

/** One or two initials from a name, as the API writes it: "Dana R." is DR, "Morgan" is M. */
export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}]/gu, '').charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

/**
 * A person, as their initials on the brand's soft color (#64). Decorative: their name is always
 * written next to it. A small one, the size of the assistant's mark, sits in a line of text.
 */
export function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      testID="avatar"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, small && styles.small, { backgroundColor: colors.primarySoft }]}
    >
      <Text style={[styles.letter, { color: colors.primary }]} maxFontSizeMultiplier={1.2}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  patch: {
    width: size.mark,
    height: size.mark,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Inside the patch by `xs`, with corners that follow the patch's.
  stitch: {
    position: 'absolute',
    top: space.xs - border.hairline,
    right: space.xs - border.hairline,
    bottom: space.xs - border.hairline,
    left: space.xs - border.hairline,
    borderRadius: radius.sm - space.xs,
    borderStyle: 'dashed',
    borderWidth: border.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { width: size.mark, height: size.mark, borderRadius: radius.sm },
  letter: type.mark,
});
