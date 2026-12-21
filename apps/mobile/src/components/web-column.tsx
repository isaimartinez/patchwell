import { usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { layout } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * On web, the app is one centered column, phone wide, over the brand's page wash. A window no wider
 * than the column looks as before. Native draws the app as it was, full width.
 */
export function WebColumn({ children }: { children: ReactNode }) {
  const { colors, wash, elevation } = useTheme();
  // /both holds two phones side by side, so it takes the whole window (#71).
  const whole = usePathname() === '/both';
  if (Platform.OS !== 'web') return children;

  // React Native Web passes the gradient to CSS; React Native's types do not list it.
  const page = { backgroundColor: colors.background, backgroundImage: wash };
  return (
    <View testID="web-page" style={[styles.page, page as ViewStyle]}>
      <View
        testID="web-column"
        style={[
          styles.column,
          whole
            ? styles.whole
            : { backgroundColor: colors.background, boxShadow: elevation.column },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: layout.column, overflow: 'hidden' },
  whole: { maxWidth: '100%' },
});
