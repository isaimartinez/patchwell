import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, type } from '@/theme/tokens';

/** The name patch. At most once per screen, and never under 120 px wide. */
export function Wordmark() {
  return (
    <View style={styles.patch}>
      <View style={styles.stitch}>
        <Text style={styles.name}>Patchwell</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  patch: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: radius.patch,
    padding: 6,
  },
  stitch: {
    borderColor: colors.stitchOnPrimary,
    borderRadius: radius.patch - 6,
    borderStyle: 'dashed',
    borderWidth: 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  name: { ...type.display, color: colors.onPrimary },
});
