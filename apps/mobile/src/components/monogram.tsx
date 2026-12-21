import { StyleSheet, Text, View } from 'react-native';

import { brand } from '@/brand';
import { border, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The assistant's mark: the brand's patch made small, with the wordmark's first letter. A brand whose
 * wordmark is a patch gets the stitch; a plain one gets the filled square. Decorative: the button or
 * the message beside it says what it is, so screen readers skip it.
 */
export function AssistantMark() {
  const { colors } = useTheme();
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
  letter: type.mark,
});
