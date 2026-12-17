import { StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, space, type } from '@/theme/tokens';

/** The name patch. At most once per screen, and never under 120 px wide. It is a logo, so it grows less than text. */
export function Wordmark() {
  return (
    <View style={styles.patch}>
      <View style={styles.stitch}>
        <Text style={styles.name} maxFontSizeMultiplier={1.5}>
          Patchwell
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  patch: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: radius.patch,
    padding: space.sm,
  },
  stitch: {
    borderColor: colors.stitchOnPrimary,
    borderRadius: radius.md,
    borderStyle: 'dashed',
    borderWidth: border.strong,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  name: { ...type.display, color: colors.onPrimary },
});
