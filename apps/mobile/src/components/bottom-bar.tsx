import { type ReactNode, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { border, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';
import { paneColumn } from '@/theme/use-wide';

/**
 * For the scroll above a bar, on the web. A browser keeps a scroll that sits at its end pinned to
 * the end: when the bar under it grows, the days move up under the finger (#60). React Native has
 * no such anchoring, and its style type has no key for the CSS property.
 */
export const noAnchor = { overflowAnchor: 'none' } as ViewStyle;

/**
 * The bar under a scroll, with the screen's main button and why the last try did not go through. It
 * is always in view, however long the list above it is (#71).
 *
 * It only grows. A send, an unpick or a shorter sentence would take a line out of it, and at the end
 * of the scroll the browser would pull the days down under the next tap (#60).
 */
export function BottomBar({ testID, children }: { testID: string; children: ReactNode }) {
  const { colors } = useTheme();
  const [tallest, setTallest] = useState(0);
  return (
    <View
      testID={testID}
      onLayout={(event) => {
        const { height } = event.nativeEvent.layout;
        if (height > tallest) setTallest(height);
      }}
      style={[
        styles.bar,
        {
          minHeight: tallest,
          backgroundColor: colors.background,
          borderColor: colors.divider,
        },
      ]}
    >
      <View style={styles.column}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: space.md,
    paddingBottom: space.lg,
    borderTopWidth: border.hairline,
  },
  column: { ...paneColumn, gap: space.sm, paddingHorizontal: space.xl },
});
