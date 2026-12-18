import { StyleSheet, Text, View } from 'react-native';

import { border, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** The name patch. At most once per screen, and never under 120 px wide. It is a logo, so it grows less than text. */
export function Wordmark() {
  const { colors } = useTheme();
  return (
    <View style={[styles.patch, { backgroundColor: colors.primary }]}>
      <View style={[styles.stitch, { borderColor: colors.stitchOnPrimary }]}>
        <Text style={[styles.name, { color: colors.onPrimary }]} maxFontSizeMultiplier={1.5}>
          Patchwell
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  patch: { alignSelf: 'flex-start', borderRadius: radius.patch, padding: space.sm },
  stitch: {
    borderRadius: radius.md,
    borderStyle: 'dashed',
    borderWidth: border.strong,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  name: type.display,
});
