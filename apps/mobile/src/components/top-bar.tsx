import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { brand } from '@/brand';
import { useGlass } from '@/components/glass';
import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-card';
import { colors, radius, size, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Link = { label: string; onPress: () => void; disabled?: boolean };

/** The plain wordmark, or a way back, and an optional action on the right. */
export function TopBar({ back, right }: { back?: Link; right?: Link }) {
  return (
    <View style={styles.bar}>
      {back ? (
        <BarLink {...back} text={back.label} capsule />
      ) : (
        <Text style={styles.word} accessibilityRole="header">
          {brand.config.wordmark.text}
        </Text>
      )}
      {right ? <BarLink {...right} text={right.label} /> : null}
    </View>
  );
}

/**
 * Holds the top bar still while content scrolls beneath it. On web a fade from `background` keeps
 * content from colliding with the capsule; natively the bar sits on solid `background`. Give it to a
 * ScrollView as its first child, with `stickyHeaderIndices={[0]}`, in a column padded by `xl`.
 */
export function FloatingBar({ children }: { children: ReactNode }) {
  const { colors, fade } = useTheme();
  // React Native Web passes the gradient to CSS; React Native's types do not list it.
  const web = { backgroundImage: fade };
  const look = Platform.OS === 'web' ? (web as ViewStyle) : { backgroundColor: colors.background };
  return (
    <View testID="floating-bar" style={[styles.floating, look]}>
      {children}
    </View>
  );
}

/** A link in the bar. The way back is the glass capsule (identity.md, "Glass layer"). */
function BarLink({
  label,
  text,
  onPress,
  disabled = false,
  capsule = false,
}: Link & { text: string; capsule?: boolean }) {
  const glass = useGlass();
  return (
    <PressableScale
      testID={capsule ? 'back-capsule' : undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={(pressed) => [
        styles.link,
        capsule && [glass, styles.capsule],
        pressed && styles.pressed,
      ]}
    >
      {capsule ? (
        <Icon name="chevron-left" color={disabled ? colors.textMuted : colors.primary} />
      ) : null}
      <Text style={[styles.linkText, disabled && styles.muted]}>{text}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: size.touch + space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // The links' padding sits outside the column, so their text lines up with the content.
    marginHorizontal: -space.sm,
  },
  // The brand's name as plain text at heading size, as before #14.
  word: { ...type.heading, color: colors.primary, paddingHorizontal: space.sm },
  link: {
    minHeight: size.touch,
    minWidth: size.touch,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  floating: { marginHorizontal: -space.xl, paddingHorizontal: space.xl, zIndex: 1 },
  // 48 tall, radius 18, a little more room after the label than before the chevron.
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: radius.input,
    paddingLeft: space.md,
    paddingRight: space.lg,
    marginLeft: space.sm,
  },
  pressed: { backgroundColor: colors.primarySoft },
  linkText: { ...type.label, color: colors.primary },
  muted: { color: colors.textMuted },
});
