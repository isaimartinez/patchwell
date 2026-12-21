import { Children, Fragment, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { border, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/**
 * The floating layer, for controls and navigation only (identity.md, "Glass layer"). Content is
 * never glass. On web it is frosted with `backdrop-filter`. Natively it is a solid surface with a
 * divider edge, as identity.md says for Android and Reduce Transparency, until `expo-blur` comes.
 */
export function useGlass(): ViewStyle {
  const { colors, glass, elevation } = useTheme();
  if (Platform.OS !== 'web') {
    return {
      backgroundColor: colors.surface,
      borderColor: colors.divider,
      borderWidth: border.hairline,
      boxShadow: elevation.card,
    };
  }
  // React Native Web passes these to CSS; React Native's types do not list the backdrop filter.
  const web = {
    backgroundColor: glass.fill,
    borderColor: glass.edge,
    borderWidth: border.hairline,
    boxShadow: glass.shadow,
    backdropFilter: glass.backdrop,
    WebkitBackdropFilter: glass.backdrop,
  };
  return web as ViewStyle;
}

/** The links group: rows on one pane of glass, with a divider between them. */
export function LinksGroup({ children }: { children: ReactNode }) {
  const look = useGlass();
  const { colors } = useTheme();
  const items = Children.toArray(children);
  if (items.length === 0) return null;

  return (
    <View testID="links-group" style={[styles.group, look]}>
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={[styles.divider, { backgroundColor: colors.divider }]} />}
          {item}
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, paddingHorizontal: space.lg },
  divider: { height: border.hairline },
});
